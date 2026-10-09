import { blankQuestion, newId } from '../data/seed'
import type { Activity, Question, QuestionKind, QuestionTranslation, Translation } from '../types'

export type ActivityAction =
  | { type: 'UPDATE_META'; updates: Partial<Pick<Activity, 'name' | 'projectName' | 'welcomeTitle' | 'welcome' | 'goodbyeTitle' | 'goodbye' | 'goal' | 'audienceDescription' | 'consentForm' | 'options' | 'inferredOptions' | 'welcomeMinutes' | 'goodbyeMinutes' | 'redirectUrl' | 'collectInterest'>> }
  | { type: 'ADD_TAG'; tag: string }
  | { type: 'REMOVE_TAG'; tag: string }
  | { type: 'ADD_QUESTION'; question?: Question; index?: number }
  | { type: 'UPDATE_QUESTION'; id: string; updates: Partial<Question> }
  | { type: 'CHANGE_KIND'; id: string; kind: QuestionKind }
  | { type: 'DELETE_QUESTION'; id: string }
  | { type: 'DUPLICATE_QUESTION'; id: string }
  | { type: 'MOVE_QUESTION'; id: string; toIndex: number }
  | { type: 'SET_STATUS'; status: Activity['status'] }
  /** Merges edits into the translation as it is now: top-level text, parts of questions, and which parts the researcher edited by hand. */
  | { type: 'PATCH_TRANSLATION'; language: string; patch: TranslationPatch }
  /** Stores the text of the activity in another language (replacing that language's earlier text). */
  | { type: 'SET_TRANSLATION'; language: string; translation: Translation }
  | { type: 'UNDO' }
  /** Replaces the whole activity (switching activities); clears undo history. */
  | { type: 'LOAD_ACTIVITY'; activity: Activity }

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
const DESTRUCTIVE: ActivityAction['type'][] = ['DELETE_QUESTION', 'MOVE_QUESTION', 'CHANGE_KIND']

const touch = (a: Activity): Activity => ({ ...a, updatedAt: new Date().toISOString() })

function applyAction(a: Activity, action: ActivityAction): Activity {
  switch (action.type) {
    case 'UPDATE_META':
      return { ...a, ...action.updates }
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
          const touched = Object.keys(action.updates)
          const inferred = x.inferred?.filter((f) => !touched.includes(f))
          return {
            ...x,
            ...action.updates,
            ...(action.updates.inferred === undefined ? { inferred: inferred?.length ? inferred : undefined } : {}),
            ...(action.updates.text !== undefined && !('qualityNote' in action.updates) ? { qualityNote: undefined, qualitySuggestion: undefined } : {}),
          }
        }),
      }
    case 'CHANGE_KIND':
      return {
        ...a,
        questions: a.questions.map((x) => {
          if (x.id !== action.id) return x
          const needsOptions = action.kind === 'select-one' || action.kind === 'select-multiple' || action.kind === 'ranking'
          return {
            ...x,
            kind: action.kind,
            options: needsOptions && x.options.length < 2 ? ['Option 1', 'Option 2'] : x.options,
            // Choosing a type is the researcher's own decision.
            inferred: x.inferred?.filter((f) => f !== 'kind').length ? x.inferred.filter((f) => f !== 'kind') : undefined,
          }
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
    case 'SET_STATUS':
      return { ...a, status: action.status }
    default:
      return a
  }
}

export function activityReducer(state: ActivityState, action: ActivityAction): ActivityState {
  if (action.type === 'UNDO') {
    const previous = state.past[state.past.length - 1]
    return previous ? { activity: previous, past: state.past.slice(0, -1) } : state
  }
  if (action.type === 'LOAD_ACTIVITY') return { activity: action.activity, past: [] }
  const applied = applyAction(state.activity, action)
  if (applied === state.activity) return state
  const next = touch(applied)
  const past = DESTRUCTIVE.includes(action.type)
    ? [...state.past, state.activity].slice(-MAX_HISTORY)
    : state.past
  return { activity: next, past }
}
