import { inferBackground } from '../background'
import { contentKey } from '../builtContent'
import { blankQuestion, newId } from '../data/seed'
import { hasFollowUps, METHODS } from '../methods'
import { allFindings } from '../quality/evaluate'
import { cohortsOf } from '../projectAudiences'
import { applySuggestions } from '../suggestions'
import { answersFor } from '../kindSwitch'
import { matchesMethodSettings } from '../researchTypes'
import { DEFAULT_FOLLOW_UPS, fitName, type Activity, type Question, type QuestionField, type QuestionKind, type QuestionTranslation, type Translation } from '../types'

export type ActivityAction =
  | { type: 'UPDATE_META'; updates: Partial<Pick<Activity, 'name' | 'projectName' | 'welcomeTitle' | 'welcome' | 'goodbyeTitle' | 'goodbye' | 'goal' | 'audienceDescription' | 'audienceSelection' | 'backgroundContext' | 'backgroundFiles' | 'attachedFiles' | 'learningObjectives' | 'consentForm' | 'options' | 'inferredOptions' | 'welcomeMinutes' | 'goodbyeMinutes' | 'redirectUrl' | 'collectInterest' | 'messageReview' | 'briefReview' | 'coverageReview' | 'chatReview' | 'coverageFailedKey' | 'aiWritten' | 'inferred' | 'improvements' | 'suggestedChanges' | 'researchType' | 'inferredResearchType' | 'studyDetails' | 'completedAt' | 'published'>> }
  | { type: 'ADD_TAG'; tag: string }
  | { type: 'REMOVE_TAG'; tag: string }
  | { type: 'ADD_QUESTION'; question?: Question; index?: number }
  | { type: 'UPDATE_QUESTION'; id: string; updates: Partial<Question> }
  | { type: 'CHANGE_KIND'; id: string; kind: QuestionKind }
  /** The researcher answered what the AI inferred for a question: a thumbs up confirms it, a thumbs down comes with what they want instead. Either way it is no longer Inferred. */
  /** The AI's lead-in for a video replaces the stimulus's caption only while it is still `from` (the template): an edit made meanwhile is kept. */
  | { type: 'SET_LEAD_IN'; id: string; from: string; to: string }
  /** A video kept in this browser got its object URL back (src/videoStore.ts): set only while the stimulus is still that video. */
  | { type: 'SET_STIMULUS_URL'; id: string; local: string; url: string }
  | { type: 'RESOLVE_INFERRED'; id: string; field: QuestionField }
  | { type: 'DELETE_QUESTION'; id: string }
  | { type: 'DUPLICATE_QUESTION'; id: string }
  | { type: 'MOVE_QUESTION'; id: string; toIndex: number }
  | { type: 'SET_STATUS'; status: Activity['status'] }
  /** Dismisses a content mistake or quality issue until the text it is about changes (Blocking findings can't be dismissed). */
  | { type: 'DISMISS_FINDING'; key: string }
  | { type: 'RESTORE_FINDING'; key: string }
  /** Merges edits into the translation as it is now: top-level text, parts of questions, and which parts the researcher edited by hand. */
  | { type: 'PATCH_TRANSLATION'; language: string; patch: TranslationPatch }
  /** Stores the text of the activity in another language (replacing that language's earlier text). */
  | { type: 'SET_TRANSLATION'; language: string; translation: Translation }
  | { type: 'UNDO' }
  /** The researcher answered the suggested improvements: the ones named (`ids`; all when not given) are applied, the rest are dropped. */
  | { type: 'APPLY_SUGGESTIONS'; ids?: string[]; keepRest?: boolean }
  /** The researcher keeps what they wrote: the suggested improvements are dropped. */
  /** Drops the suggested improvements named (all of them when `ids` is not given), leaving the study as it is. */
  | { type: 'DISMISS_SUGGESTIONS'; ids?: string[] }
  /** Replaces the whole activity (switching activities); clears undo history. */
  | { type: 'LOAD_ACTIVITY'; activity: Activity }
  /** Puts an earlier version of this activity back (the chat's restore on a request the researcher sent); the version it replaces is kept for Undo. */
  | { type: 'RESTORE_ACTIVITY'; activity: Activity }

export interface TranslationPatch {
  fields?: Partial<Pick<Translation, 'welcomeTitle' | 'welcome' | 'goodbyeTitle' | 'goodbye' | 'consentForm'>>
  questions?: Record<string, QuestionTranslation>
  edited?: string[]
}

export interface ActivityState {
  activity: Activity
  /** Snapshots taken before destructive actions (max 10). */
  past: Activity[]
}

const MAX_HISTORY = 10
/** The actions that keep a snapshot to go back to (see `UNDO`). */
export const DESTRUCTIVE: ActivityAction['type'][] = ['DELETE_QUESTION', 'MOVE_QUESTION', 'CHANGE_KIND']

const touch = (a: Activity): Activity => ({ ...a, updatedAt: new Date().toISOString() })

function applyAction(a: Activity, action: ActivityAction): Activity {
  switch (action.type) {
    case 'UPDATE_META': {
      // The name is 3 to 50 characters whoever changes it (the field, the chat, the creation flow); a name that can't be made to fit leaves the old one.
      const { name: asked, ...others } = action.updates
      const fitted = asked === undefined ? undefined : fitName(asked)
      const updates = asked === undefined ? others : { ...others, ...(fitted ? { name: fitted } : {}) }
      // Rewriting the goal, the audience profile or the objectives makes them the researcher's own: the Inferred tag goes.
      const changed = (['goal', 'learningObjectives', 'audienceDescription', 'audienceSelection', 'welcome', 'goodbye', 'backgroundContext'] as const).filter((k) => updates[k] !== undefined && JSON.stringify(updates[k]) !== JSON.stringify(a[k]))
      const briefOf = (k: (typeof changed)[number]) => (k === 'goal' ? 'goal' : k === 'learningObjectives' ? 'objectives' : k === 'welcome' || k === 'goodbye' ? k : k === 'backgroundContext' ? 'background' : 'audience')
      const left = a.inferred?.filter((f) => !changed.some((k) => briefOf(k) === f))
      // Choosing a research type makes it the researcher's own too, unless the same update says otherwise.
      const typeChosen = updates.researchType !== undefined && !('inferredResearchType' in updates)
      // Changing the settings so they no longer suit the research method makes the study Custom (the settings are the researcher's now; a change that arrives with a new method is that method's own).
      const touched = !!updates.options && (['limitRespondents', 'respondentLimit', 'endDate', 'recordVideo', 'randomizeOrder', 'computer', 'mobile'] as const).some((k) => updates.options![k] !== a.options[k])
      const leftTheMethod = touched && !('researchType' in updates) && !!a.researchType && a.researchType !== 'unknown' && !matchesMethodSettings(updates.options!, a.researchType, a.method, cohortsOf(updates.audienceSelection ?? a.audienceSelection))
      // An edit makes the field the researcher's own words: the AI review reads it again from then on.
      const stillAi = a.aiWritten?.filter((f) => !changed.some((k) => briefOf(k) === f))
      const next: Activity = { ...a, ...(changed.length && !('inferred' in updates) ? { inferred: left?.length ? left : undefined } : {}), ...(changed.length && a.aiWritten && !('aiWritten' in updates) ? { aiWritten: stillAi?.length ? stillAi : undefined } : {}), ...(typeChosen ? { inferredResearchType: undefined } : {}), ...(leftTheMethod ? { researchType: 'unknown', inferredResearchType: undefined } : {}), ...updates,
        // A question points only at a learning objective that still exists.
        ...(updates.learningObjectives ? { questions: a.questions.map((q) => (q.objectiveId && !updates.learningObjectives!.some((o) => o.id === q.objectiveId) ? { ...q, objectiveId: undefined } : q)) } : {}),
      }
      // A background context that is still Inferred follows the brief: when the goal, the audience or the objectives change, it is written again from them (once the researcher edits it, it is theirs).
      const briefChanged = changed.some((k) => k === 'goal' || k === 'learningObjectives' || k === 'audienceDescription' || k === 'audienceSelection')
      if (briefChanged && !changed.includes('backgroundContext') && next.method === 'ai-interview' && next.inferred?.includes('background')) {
        const text = inferBackground(next)
        if (text) return { ...next, backgroundContext: text }
      }
      return next
    }
    case 'ADD_TAG':
      return a.audience.includes(action.tag) || !action.tag.trim()
        ? a
        : { ...a, audience: [...a.audience, action.tag.trim()] }
    case 'REMOVE_TAG':
      return { ...a, audience: a.audience.filter((t) => t !== action.tag) }
    case 'ADD_QUESTION': {
      const question = action.question ?? blankQuestion()
      const questions = [...a.questions]
      questions.splice(action.index ?? questions.length, 0, question)
      return { ...a, questions }
    }
    case 'UPDATE_QUESTION':
      return {
        ...a,
        // Editing a setting makes it the researcher's own: its Inferred tag goes, and rewording a question answers the AI's quality note.
        questions: a.questions.map((x) => {
          if (x.id !== action.id) return x
          // Only a setting whose value really differs from the last save becomes the researcher's own; saving the same value keeps its tag.
          const touched = Object.keys(action.updates).filter((k) => JSON.stringify((action.updates as Record<string, unknown>)[k]) !== JSON.stringify((x as unknown as Record<string, unknown>)[k]))
          const inferred = x.inferred?.filter((f) => !touched.includes(f))
          const next = { ...x, ...action.updates }
          // The AI's "repeats an earlier question" finding was about the old wording.
          const reworded = (action.updates.text !== undefined || action.updates.options !== undefined) && !('repeatOf' in action.updates)
          return {
            ...next,
            ...(reworded ? { repeatOf: undefined } : {}),
            ...((action.updates.text !== undefined || action.updates.options !== undefined) && !('topicOverlap' in action.updates) ? { topicOverlap: undefined } : {}),
            // An AI note about an option stands only while that option's text is unchanged.
            ...(action.updates.options && !('optionNotes' in action.updates) && x.optionNotes
              ? { optionNotes: x.optionNotes.filter((n) => next.options[n.index] === n.option).length ? x.optionNotes.filter((n) => next.options[n.index] === n.option) : undefined }
              : {}),
            ...(action.updates.inferred === undefined ? { inferred: inferred?.length ? inferred : undefined } : {}),
            ...(action.updates.text !== undefined && !('qualityNote' in action.updates) ? { qualityNote: undefined, qualitySuggestion: undefined, qualityTitle: undefined, qualityQuote: undefined, qualityReplacement: undefined } : {}),
            ...(action.updates.text !== undefined && !('reviewNote' in action.updates) ? { reviewNote: undefined, reviewSuggestion: undefined, reviewTitle: undefined, reviewQuote: undefined, reviewReplacement: undefined } : {}),
            ...(action.updates.text !== undefined && !('scopeNote' in action.updates) ? { scopeNote: undefined } : {}),
            ...(action.updates.text !== undefined && !('focusNote' in action.updates) ? { focusNote: undefined, focusSuggestion: undefined } : {}),
            ...(action.updates.aiContext !== undefined && !('contextNote' in action.updates) ? { contextNote: undefined, contextSuggestion: undefined } : {}),
          }
        }),
      }
    case 'CHANGE_KIND':
      return {
        ...a,
        questions: a.questions.map((x) => {
          if (x.id !== action.id) return x
          return {
            ...x,
            kind: action.kind,
            // The answers carry over between the closed-ended types (a rating's scale becomes options and back): see `answersFor`.
            ...(action.kind === x.kind ? {} : answersFor(x, action.kind)),
            // Where an AI moderator probes, a closed question can't be probed: the probe setting goes with the type.
            // A type that can be probed, coming from one that couldn't (so at 0), starts with the default 2 follow-ups (Tamy, 2026-11-25: a screen recording showed No follow-ups).
            followUps: METHODS[a.method].aiModerator && !hasFollowUps(a.method, action.kind) ? 0 : METHODS[a.method].aiModerator && !hasFollowUps(a.method, x.kind) ? DEFAULT_FOLLOW_UPS : x.followUps,
            // Choosing a different type is the researcher's own decision (choosing the same one changes nothing).
            inferred: x.inferred?.filter((f) => f !== 'kind' || action.kind === x.kind).length ? x.inferred.filter((f) => f !== 'kind' || action.kind === x.kind) : undefined,
          }
        }),
      }
    case 'SET_LEAD_IN':
      return { ...a, questions: a.questions.map((x) => (x.id === action.id && x.stimulus?.caption === action.from ? { ...x, stimulus: { ...x.stimulus, caption: action.to } } : x)) }
    case 'RESOLVE_INFERRED':
      return {
        ...a,
        questions: a.questions.map((x) => {
          if (x.id !== action.id) return x
          const inferred = x.inferred?.filter((f) => f !== action.field)
          return { ...x, inferred: inferred?.length ? inferred : undefined }
        }),
      }
    case 'DELETE_QUESTION':
      return { ...a, questions: a.questions.filter((x) => x.id !== action.id) }
    case 'DUPLICATE_QUESTION': {
      const i = a.questions.findIndex((x) => x.id === action.id)
      if (i < 0) return a
      const copy = { ...a.questions[i], id: newId() }
      const questions = [...a.questions]
      questions.splice(i + 1, 0, copy)
      return { ...a, questions }
    }
    case 'MOVE_QUESTION': {
      const from = a.questions.findIndex((x) => x.id === action.id)
      if (from < 0) return a
      const questions = [...a.questions]
      const [item] = questions.splice(from, 1)
      questions.splice(Math.max(0, Math.min(action.toIndex, questions.length)), 0, item)
      return { ...a, questions }
    }
    case 'SET_TRANSLATION':
      return { ...a, translations: { ...a.translations, [action.language]: action.translation } }
    case 'PATCH_TRANSLATION': {
      const t: Translation = a.translations?.[action.language] ?? { questions: {} }
      const { fields, questions, edited } = action.patch
      const merged: Translation = {
        ...t,
        ...fields,
        questions: { ...t.questions, ...Object.fromEntries(Object.entries(questions ?? {}).map(([id, part]) => [id, { ...t.questions[id], ...part }])) },
        edited: edited?.length ? [...new Set([...(t.edited ?? []), ...edited])] : t.edited,
      }
      return { ...a, translations: { ...a.translations, [action.language]: merged } }
    }
    case 'DISMISS_FINDING': {
      // Only a finding that exists and isn't Blocking can be dismissed; keys of findings that no longer exist are dropped, so the list stays short.
      const all = allFindings(a)
      const target = all.find((f) => f.key === action.key)
      if (!target || target.severity === 'blocking') return a
      const live = new Set(all.map((f) => f.key))
      const dismissed = [...new Set([...(a.dismissed ?? []), action.key])].filter((k) => live.has(k))
      return { ...a, dismissed }
    }
    case 'RESTORE_FINDING':
      return (a.dismissed ?? []).includes(action.key) ? { ...a, dismissed: (a.dismissed ?? []).filter((k) => k !== action.key) } : a
    case 'SET_STATUS':
      return { ...a, status: action.status }
    default:
      return a
  }
}

/**
 * Editing a Complete study moves it back to a Draft (Tamy, 2026-12-15), as Set as Draft does: no longer complete or published, so it must be published again. Only a change to what
 * the researcher can edit (`contentKey`) counts, not notes or reviews the app writes; undoing the edit brings back the Complete study as it was.
 */
const reopenIfEdited = (before: Activity, after: Activity): Activity =>
  before.completedAt && contentKey(after) !== contentKey(before) ? { ...after, completedAt: undefined, published: undefined } : after

export function activityReducer(state: ActivityState, action: ActivityAction): ActivityState {
  const result = reduce(state, action)
  if (result === state || action.type === 'UNDO' || action.type === 'LOAD_ACTIVITY' || action.type === 'SET_STIMULUS_URL') return result
  const activity = reopenIfEdited(state.activity, result.activity)
  return activity === result.activity ? result : { ...result, activity }
}

function reduce(state: ActivityState, action: ActivityAction): ActivityState {
  if (action.type === 'UNDO') {
    const previous = state.past[state.past.length - 1]
    return previous ? { activity: previous, past: state.past.slice(0, -1) } : state
  }
  if (action.type === 'APPLY_SUGGESTIONS') {
    const { activity, applied } = applySuggestions(state.activity, action.ids, action.keepRest)
    // Combining removes a question: that can be undone.
    // Nothing could be applied (the text changed since): the ones asked for go, the others keep waiting.
    return applied.length ? { activity: touch(activity), past: [...state.past, state.activity].slice(-MAX_HISTORY) } : { ...state, activity: { ...state.activity, suggestedChanges: activity.suggestedChanges } }
  }
  if (action.type === 'DISMISS_SUGGESTIONS') {
    const all = state.activity.suggestedChanges
    if (!all) return state
    // One suggestion dismissed from the Optimize tab leaves the others waiting (2026-11-05).
    const left = action.ids ? all.filter((c) => !action.ids!.includes(c.id)) : []
    return { ...state, activity: { ...state.activity, suggestedChanges: left.length ? left : undefined } }
  }
  if (action.type === 'LOAD_ACTIVITY') return { activity: action.activity, past: [] }
  // Not an edit: the study's own video got back the URL it plays from this session, so it isn't marked edited or reopened.
  if (action.type === 'SET_STIMULUS_URL') {
    const q = state.activity.questions.find((x) => x.id === action.id)
    if (q?.stimulus?.local !== action.local || q.stimulus.url === action.url) return state
    return { ...state, activity: { ...state.activity, questions: state.activity.questions.map((x) => (x === q ? { ...x, stimulus: { ...q.stimulus!, url: action.url } } : x)) } }
  }
  if (action.type === 'RESTORE_ACTIVITY') return action.activity.id === state.activity.id ? { activity: touch(action.activity), past: [...state.past, state.activity].slice(-MAX_HISTORY) } : state
  const applied = applyAction(state.activity, action)
  if (applied === state.activity) return state
  const next = touch(applied)
  const past = DESTRUCTIVE.includes(action.type)
    ? [...state.past, state.activity].slice(-MAX_HISTORY)
    : state.past
  return { activity: next, past }
}
