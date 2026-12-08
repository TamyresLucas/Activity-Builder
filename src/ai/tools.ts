import { CHECK_PLATFORM_TOOL } from './platformFacts'
import { backgroundLine } from '../background'
import { Type, type FunctionDeclaration } from '@google/genai'
import { render } from '../../server/template'
import { blankQuestion, newId } from '../data/seed'
import { readObjectives } from './intake'
import { ALL_PROFILES_LABEL, PROJECT_AUDIENCE_PROFILES, audienceTextFor, cohortsOf, selectionFrom } from '../projectAudiences'
import { activityReducer, DESTRUCTIVE, type ActivityAction } from '../state/activityReducer'
import { applySuggestions } from '../suggestions'
import { DEFAULT_QUESTION_MINUTES, METHODS, hasFollowUps, isKindAvailable } from '../methods'
import { allResearchTypes, applyMethodSettings, fitsMode, isResearchTypeId, researchTypeLine } from '../researchTypes'
import { QUESTION_KIND_LABELS, MAX_FOLLOW_UPS, MAX_OBJECTIVE_LENGTH, MAX_OBJECTIVES, MIN_OBJECTIVES, MIN_OBJECTIVE_LENGTH, NAME_LENGTH, OBJECTIVE_COUNT_RULE, VIDEO_LENGTHS, fitName, objectivesOf, RESEARCH_METHOD_LABELS, type Activity, type Question, type QuestionKind, type ResearchMethod } from '../types'
import { FEATURES } from '../features'
import { contextFor } from '../intake/templates'
import { MIN_CONTEXT_LENGTH } from '../quality/rules/errors'


const numberProp = { type: Type.INTEGER, description: '1-based question number as shown on the canvas.' }

/** Tool declarations for a method: question types are limited to what the method supports. */
export const toolDeclarationsFor = (method: ResearchMethod): FunctionDeclaration[] => {
  const kindProp = { type: Type.STRING, enum: METHODS[method].kinds, description: 'Question type.' }
  return [
  {
    name: 'add_question',
    description: 'Add a new question to the study.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        kind: kindProp,
        text: { type: Type.STRING, description: 'The question text shown to respondents.' },
        label: { type: Type.STRING, description: 'Short internal label.' },
        options: { type: Type.ARRAY, items: { type: Type.STRING }, description: 'Choices (choice/ranking types).' },
        follow_ups: { type: Type.INTEGER, description: `Max AI follow-up questions (0-${MAX_FOLLOW_UPS}).` },
        ai_context: { type: Type.STRING, description: 'Briefing for the AI moderator: a narrow, specific goal for this question’s own focus: what to listen for in the answer; the moderator probes when the answer lacks it.' },
        url: { type: Type.STRING, description: 'Screen recording type only: optional link shown to respondents via a Copy link button.' },
        minutes: { type: Type.INTEGER, description: 'Live interview only: minutes allotted to this question.' },
        objective: { type: Type.INTEGER, description: 'The number of the learning objective this question serves (its position in the study’s learning objectives).' },
        position: { ...numberProp, description: 'Insert at this question number. Omit to append.' },
      },
      required: ['kind', 'text'],
    },
  },
  {
    name: 'update_question',
    description: 'Edit fields of an existing question.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        number: numberProp,
        text: { type: Type.STRING },
        label: { type: Type.STRING },
        options: { type: Type.ARRAY, items: { type: Type.STRING } },
        follow_ups: { type: Type.INTEGER },
        ai_context: { type: Type.STRING },
        url: { type: Type.STRING, description: 'Screen recording type only: link for the Copy link button. Empty string clears it.' },
        minutes: { type: Type.INTEGER, description: 'Live interview only: minutes allotted to this question.' },
        objective: { type: Type.INTEGER, description: 'The number of the learning objective this question serves (its position in the study’s learning objectives); 0 unlinks it.' },
        video_minutes: { type: Type.INTEGER, description: `Video upload type only: the longest video respondents may send, in minutes (one of ${VIDEO_LENGTHS.join(', ')}).` },
        randomize_choices: { type: Type.BOOLEAN, description: 'Single or multiple choice only: show the answer options to each respondent in a random order (true) or as listed (false).' },
      },
      required: ['number'],
    },
  },
  {
    name: 'change_question_type',
    description: 'Change the type of an existing question.',
    parameters: { type: Type.OBJECT, properties: { number: numberProp, kind: kindProp }, required: ['number', 'kind'] },
  },
  {
    name: 'delete_question',
    // A list, so deleting several questions is one call (Zolin's log review, 2026-11-19: deleting five took five calls, about 11s).
    description: 'Delete one or more questions in one call: give every number to delete, as they are numbered now.',
    parameters: { type: Type.OBJECT, properties: { number: numberProp, numbers: { type: Type.ARRAY, items: { type: Type.INTEGER }, description: '1-based question numbers to delete, as shown on the canvas now.' } } },
  },
  {
    name: 'move_question',
    description: 'Move a question to a new position.',
    parameters: {
      type: Type.OBJECT,
      properties: { number: numberProp, to: { ...numberProp, description: 'New 1-based position.' } },
      required: ['number', 'to'],
    },
  },
  {
    name: 'duplicate_question',
    description: 'Duplicate a question: the copy goes right after it.',
    parameters: { type: Type.OBJECT, properties: { number: numberProp }, required: ['number'] },
  },
  {
    name: 'apply_improvements',
    description: 'Apply the improvements the AI suggested for what the researcher wrote (listed in the study under "Suggested improvements") that the researcher accepted: give their numbers, or all when they accept everything. The ones not named are dropped. Never call it unless the researcher said to.',
    parameters: { type: Type.OBJECT, properties: { numbers: { type: Type.ARRAY, items: { type: Type.NUMBER }, description: 'The numbers of the improvements to apply.' }, all: { type: Type.BOOLEAN, description: 'Apply every suggested improvement.' } } },
  },
  {
    name: 'dismiss_improvements',
    description: 'The researcher wants to keep what they wrote exactly as it is: drop the suggested improvements without applying any.',
    parameters: { type: Type.OBJECT, properties: {} },
  },
  {
    name: 'undo_last_change',
    description: 'Undo the last change that can be undone: deleting, moving or retyping a question, or applying suggested improvements. Any other change cannot be undone: say so.',
    parameters: { type: Type.OBJECT, properties: {} },
  },
  {
    name: 'update_settings',
    description: 'Change a study setting: whether the questions are shown in random order.',
    parameters: { type: Type.OBJECT, properties: { randomize_questions: { type: Type.BOOLEAN, description: 'Show the questions in random order.' } } },
  },
  {
    name: 'update_summary',
    description: `Update the study summary: research goal, audience profile, learning objectives, ${FEATURES.researchMethod ? 'research method (AI interviews), ' : ''}welcome message, goodbye message or name.`,
    parameters: {
      type: Type.OBJECT,
      properties: {
        name: { type: Type.STRING, description: `Study name, ${NAME_LENGTH.min} to ${NAME_LENGTH.max} characters.` },
        goal: { type: Type.STRING, description: 'Research goal.' },
        learning_objectives: { type: Type.ARRAY, items: { type: Type.STRING }, description: `The complete list of learning objectives of the study (replaces the current one): ${OBJECTIVE_COUNT_RULE}, each one sentence of ${MIN_OBJECTIVE_LENGTH} to ${MAX_OBJECTIVE_LENGTH} characters that starts with a verb, in the order the interview covers them. A study has one research goal and one or more learning objectives.` },
        audience_profile: { type: Type.STRING, description: `Who the study addresses, chosen from the project's audience profiles (they cannot be written freely): "${ALL_PROFILES_LABEL}" or the name of one of ${PROJECT_AUDIENCE_PROFILES.map((p) => `"${p.name}"`).join(', ')}.` },
        // Only while the Research method selector is shown: the chat set it behind the researcher's back, and churn turned video off (Kirsten's walkthrough, Tamy 2026-12-02).
        ...(FEATURES.researchMethod ? { research_type: { type: Type.STRING, description: `The kind of study, for any method (${allResearchTypes().map((t) => `${t.id} = ${t.label}${t.description ? ` (${t.description})` : ''}`).join('; ')}). It gives you context about the study and sets the devices and which question types suit it.` } } : {}),
        welcome_title: { type: Type.STRING, description: 'Header of the welcome card.' },
        welcome: { type: Type.STRING, description: 'Welcome message (the paragraph under the header).' },
        goodbye_title: { type: Type.STRING, description: 'Header of the goodbye card.' },
        goodbye: { type: Type.STRING, description: 'Goodbye message shown after the last question (the paragraph under the header).' },
        add_tags: { type: Type.ARRAY, items: { type: Type.STRING } },
        remove_tags: { type: Type.ARRAY, items: { type: Type.STRING } },
      },
    },
  },
  // A platform question is looked up, never answered from memory (2026-11-05): run by the chat loop, which awaits the lookup.
  CHECK_PLATFORM_TOOL,
  ]
}

type Args = Record<string, unknown>

/**
 * The translation the researcher is looking at while they use the chat. Wording edits made then go to the translation, as they would
 * in the editor; everything the editor locks in a translation is made in the default language version instead.
 */
export interface TranslatedView {
  /** The activity as shown (translated). */
  getView: () => Activity
  /** Applies an action to what is shown (edits to wording land in the translation). */
  dispatch: (a: ActivityAction) => void
  /** The translation's language name, e.g. "Spanish". */
  name: string
}

/**
 * Applies a tool call through the same reducer the UI uses. `working` is the
 * latest activity (so later calls in one turn see earlier ones); each action is
 * also dispatched to React state. `activity` is always the default language version.
 * While a translation is shown (`translated`), wording changes (question text, one choice's wording, the welcome and goodbye
 * messages) are made in the translation, and anything the editor locks there (adding, deleting, moving or retyping questions,
 * choices added, removed or reordered, question settings) is made in the default language version only. `defaultLanguage` is
 * set when the activity exists in more than one language: every result then says which version it was made in.
 */
export function createToolRunner(getActivity: () => Activity, dispatch: (a: ActivityAction) => void, translated?: TranslatedView | null, defaultLanguage?: string | null, undoTarget?: () => Activity | undefined) {
  let working = getActivity()
  /** The study before each change this run made that can be undone, newest last (the app's own history holds the ones from before). */
  const made: Activity[] = []
  let shown = translated?.getView()
  const method = () => working.method
  const apply = (action: ActivityAction) => {
    if (DESTRUCTIVE.includes(action.type)) made.push(working)
    working = activityReducer({ activity: working, past: [] }, action).activity
    dispatch(action)
  }
  // Wording edits while a translation is shown.
  const applyShown = (action: ActivityAction) => {
    if (!translated || !shown) return apply(action)
    shown = activityReducer({ activity: shown, past: [] }, action).activity
    translated.dispatch(action)
  }
  const byNumber = (n: unknown): Question | undefined =>
    typeof n === 'number' ? working.questions[n - 1] : undefined
  const clampFollowUps = (v: unknown) => (typeof v === 'number' ? Math.max(0, Math.min(MAX_FOLLOW_UPS, Math.round(v))) : undefined)
  const strs = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : undefined)
  const where = (version: 'default' | 'translation') => (version === 'translation' ? `the ${translated?.name} translation` : defaultLanguage ? `the ${defaultLanguage} (default language) version` : undefined)

  return (name: string, args: Args): Record<string, unknown> => {
    const note = (done: ('default' | 'translation')[]) => {
      const places = [...new Set(done.map(where).filter(Boolean))]
      return places.length ? { appliedTo: places.join(' and ') } : {}
    }
    switch (name) {
      case 'add_question': {
        const kind = isKindAvailable(method(), args.kind as QuestionKind) ? (args.kind as QuestionKind) : METHODS[method()].kinds[0]
        const base = blankQuestion(kind)
        const question: Question = {
          ...base,
          text: String(args.text ?? ''),
          label: typeof args.label === 'string' ? args.label : '',
          options: strs(args.options) ?? base.options,
          // Where an AI moderator probes, only open questions can be probed.
          followUps: METHODS[method()].aiModerator && !hasFollowUps(method(), kind) ? 0 : (clampFollowUps(args.follow_ups) ?? base.followUps),
          // Without guidance from the model, a question the moderator probes gets the same rule-written guidance the build gives (`contextFor`), so it never lands with Guidance missing.
          aiContext: typeof args.ai_context === 'string' && args.ai_context.trim().length >= MIN_CONTEXT_LENGTH ? args.ai_context : hasFollowUps(method(), kind) && String(args.text ?? '').trim() ? contextFor(String(args.text), kind, working.goal) : typeof args.ai_context === 'string' ? args.ai_context : '',
          minutes: typeof args.minutes === 'number' ? Math.max(1, Math.min(120, Math.round(args.minutes))) : DEFAULT_QUESTION_MINUTES,
          url: kind === 'screen-recording' && typeof args.url === 'string' && args.url ? args.url : undefined,
          objectiveId: typeof args.objective === 'number' ? objectivesOf(working)[Math.round(args.objective) - 1]?.id : undefined,
        }
        const index = typeof args.position === 'number' ? Math.max(0, args.position - 1) : undefined
        apply({ type: 'ADD_QUESTION', question, index })
        return { ok: true, number: (index ?? working.questions.length - 1) + 1, total: working.questions.length, ...note(['default']) }
      }
      case 'update_question': {
        const target = byNumber(args.number)
        if (!target) return { ok: false, error: `No question ${String(args.number)}` }
        const shownQuestion = shown?.questions[(args.number as number) - 1]
        const wording: Partial<Question> = {}
        const defaults: Partial<Question> = {}
        const options = strs(args.options)
        if (typeof args.text === 'string') (translated ? wording : defaults).text = args.text
        if (options) {
          // While a translation is shown, one choice's wording is the translation's; any other change to the choices is the default version's.
          const isWording = !!translated && !!shownQuestion && options.length === shownQuestion.options.length && options.filter((o, i) => o !== shownQuestion.options[i]).length <= 1
          ;(isWording ? wording : defaults).options = options
        }
        if (typeof args.label === 'string') defaults.label = args.label
        if (clampFollowUps(args.follow_ups) !== undefined && (!METHODS[method()].aiModerator || hasFollowUps(method(), target.kind))) defaults.followUps = clampFollowUps(args.follow_ups)
        // An empty Context for AI is another placeholder: a question with probes on can't have a blank one, so it never clears it.
        if (typeof args.ai_context === 'string' && args.ai_context.trim()) defaults.aiContext = args.ai_context
        if (typeof args.url === 'string') defaults.url = args.url || undefined
        // The model sends every field; a 0 for the time or the video length means it has nothing to change there.
        if (typeof args.minutes === 'number' && args.minutes > 0) defaults.minutes = Math.max(1, Math.min(120, Math.round(args.minutes)))
        if (typeof args.objective === 'number') {
          const objective = objectivesOf(working)[Math.round(args.objective) - 1]
          if (args.objective !== 0 && !objective) return { ok: false, error: `No learning objective ${String(args.objective)}` }
          defaults.objectiveId = objective?.id
        }
        if (args.video_minutes !== undefined && args.video_minutes !== 0) {
          if (target.kind !== 'upload-video') return { ok: false, error: 'Only a video upload question has a maximum video length.' }
          if (typeof args.video_minutes !== 'number' || !VIDEO_LENGTHS.includes(args.video_minutes)) return { ok: false, error: `The maximum video length must be one of ${VIDEO_LENGTHS.join(', ')} minutes.` }
          defaults.videoMinutes = args.video_minutes
        }
        // The model sends every field: false on a question that is not a choice question changes nothing; only turning it on there is refused (2026-11-20, a live test looped on it).
        if (typeof args.randomize_choices === 'boolean') {
          const choice = target.kind === 'select-one' || target.kind === 'select-multiple'
          if (args.randomize_choices && !choice) return { ok: false, error: 'Only a single or multiple choice question can show its options in a random order.' }
          if (choice && args.randomize_choices !== !!target.randomizeChoices) defaults.randomizeChoices = args.randomize_choices || undefined
        }
        const done: ('default' | 'translation')[] = []
        if (Object.keys(defaults).length) {
          apply({ type: 'UPDATE_QUESTION', id: target.id, updates: defaults })
          done.push('default')
        }
        if (Object.keys(wording).length) {
          applyShown({ type: 'UPDATE_QUESTION', id: target.id, updates: wording })
          done.push('translation')
        }
        return { ok: true, ...note(done) }
      }
      case 'change_question_type': {
        const target = byNumber(args.number)
        if (!target || !isKindAvailable(method(), args.kind as QuestionKind)) return { ok: false, error: 'Invalid question or type' }
        apply({ type: 'CHANGE_KIND', id: target.id, kind: args.kind as QuestionKind })
        return { ok: true, ...note(['default']) }
      }
      case 'delete_question': {
        // Every number is read against the questions as they are before any is deleted.
        // The model may send both fields, one of them empty or 0: only real question numbers count.
        const numbers = [...new Set([...(Array.isArray(args.numbers) ? args.numbers : []), args.number].filter((n): n is number => typeof n === 'number' && n > 0))]
        const targets = numbers.map(byNumber)
        if (!numbers.length || targets.some((t) => !t)) return { ok: false, error: `No question ${numbers.filter((_, i) => !targets[i]).map(String).join(', ') || '(none given)'}` }
        for (const target of targets) apply({ type: 'DELETE_QUESTION', id: target!.id })
        return { ok: true, deleted: numbers.length, total: working.questions.length, ...note(['default']) }
      }
      case 'move_question': {
        const target = byNumber(args.number)
        if (!target || typeof args.to !== 'number') return { ok: false, error: 'Invalid move' }
        apply({ type: 'MOVE_QUESTION', id: target.id, toIndex: args.to - 1 })
        return { ok: true, ...note(['default']) }
      }
      case 'duplicate_question': {
        const target = byNumber(args.number)
        if (!target) return { ok: false, error: `No question ${String(args.number)}` }
        apply({ type: 'DUPLICATE_QUESTION', id: target.id })
        return { ok: true, number: (args.number as number) + 1, total: working.questions.length, ...note(['default']) }
      }
      case 'apply_improvements': {
        const list = working.suggestedChanges ?? []
        if (!list.length) return { ok: false, error: 'There are no suggested improvements waiting for an answer.' }
        const numbers = Array.isArray(args.numbers) ? args.numbers.filter((n): n is number => typeof n === 'number' && !!list[Math.round(n) - 1]).map((n) => Math.round(n)) : []
        if (args.all !== true && !numbers.length) return { ok: false, error: `Say which improvements to apply (numbers 1 to ${list.length}), or all of them.` }
        const ids = args.all === true ? undefined : [...new Set(numbers)].map((n) => list[n - 1].id)
        const applied = applySuggestions(working, ids).applied
        apply({ type: 'APPLY_SUGGESTIONS', ids })
        return { ok: true, applied: applied.map((c) => `${c.label}: ${c.improved.replace(/\n/g, ' / ')}`), notApplied: (ids ?? list.map((c) => c.id)).length - applied.length }
      }
      case 'dismiss_improvements': {
        if (!working.suggestedChanges?.length) return { ok: false, error: 'There are no suggested improvements waiting for an answer.' }
        apply({ type: 'DISMISS_SUGGESTIONS' })
        return { ok: true }
      }
      case 'undo_last_change': {
        if (!FEATURES.chatUndo) return { ok: false, error: 'Undo is not available yet: a change can’t be taken back automatically. Say so, and offer to make the change back by hand (for example, add the deleted question again with its wording).' }
        const previous = made.pop() ?? undoTarget?.()
        if (!previous) return { ok: false, error: 'There is nothing to undo: only deleting, moving or retyping a question can be undone.' }
        const undone = describeUndo(working, previous)
        working = previous
        dispatch({ type: 'UNDO' })
        return { ok: true, undone }
      }
      case 'update_settings': {
        if (typeof args.randomize_questions !== 'boolean') return { ok: false, error: 'Nothing to change' }
        if (!METHODS[method()].options.randomizeOrder) return { ok: false, error: `Randomizing the questions isn’t available for this data collection mode.` }
        apply({ type: 'UPDATE_META', updates: { options: { ...working.options, randomizeOrder: args.randomize_questions } } })
        return { ok: true, ...note(['default']) }
      }
      case 'update_summary': {
        const messages: Record<string, string> = {}
        const summary: Record<string, string> = {}
        // The welcome and goodbye wording is what a translation holds; the name, goal and audience are shared.
        const into = translated ? messages : summary
        if (typeof args.name === 'string') {
          const name = fitName(args.name)
          if (!name) return { ok: false, error: `The name must be ${NAME_LENGTH.min} to ${NAME_LENGTH.max} characters.` }
          summary.name = name
        }
        if (typeof args.goal === 'string') summary.goal = args.goal
        if (typeof args.welcome_title === 'string') into.welcomeTitle = args.welcome_title
        if (typeof args.welcome === 'string') into.welcome = args.welcome
        if (typeof args.goodbye_title === 'string') into.goodbyeTitle = args.goodbye_title
        if (typeof args.goodbye === 'string') into.goodbye = args.goodbye
        const done: ('default' | 'translation')[] = []
        if (FEATURES.researchMethod && args.research_type !== undefined) {
          if (!isResearchTypeId(args.research_type) || !fitsMode(args.research_type, working.method)) return { ok: false, error: `Unknown research method for this data collection mode. Use one of: ${allResearchTypes(working.method).map((t) => t.id).join(', ')}.` }
          apply({ type: 'UPDATE_META', updates: { researchType: args.research_type, options: applyMethodSettings(working.options, working.researchType, args.research_type, working.method, [], cohortsOf(working.audienceSelection)) } })
          done.push('default')
        }
        if (typeof args.audience_profile === 'string') {
          const selection = selectionFrom(args.audience_profile)
          if (!selection) return { ok: false, error: `Choose one of the project's audience profiles: ${[ALL_PROFILES_LABEL, ...PROJECT_AUDIENCE_PROFILES.map((p) => p.name)].join(', ')}.` }
          apply({ type: 'UPDATE_META', updates: { audienceSelection: selection, audienceDescription: audienceTextFor(selection) } })
          done.push('default')
        }
        if (Array.isArray(args.learning_objectives)) {
          const written = readObjectives(args.learning_objectives).objectives
          if (written.length < MIN_OBJECTIVES) return { ok: false, error: `A study has at least ${MIN_OBJECTIVES} learning objectives and at most ${MAX_OBJECTIVES}, each ${MIN_OBJECTIVE_LENGTH} to ${MAX_OBJECTIVE_LENGTH} characters.` }
          // An objective whose words are kept keeps its id, so the questions linked to it stay linked.
          const had = objectivesOf(working)
          apply({ type: 'UPDATE_META', updates: { learningObjectives: written.map((text) => ({ id: had.find((o) => o.text === text)?.id ?? newId(), text })) } })
          done.push('default')
        }
        if (Object.keys(summary).length) {
          apply({ type: 'UPDATE_META', updates: summary })
          done.push('default')
        }
        if (Object.keys(messages).length) {
          applyShown({ type: 'UPDATE_META', updates: messages })
          done.push('translation')
        }
        const tags = [...(strs(args.add_tags) ?? []), ...(strs(args.remove_tags) ?? [])]
        strs(args.add_tags)?.forEach((tag) => apply({ type: 'ADD_TAG', tag }))
        strs(args.remove_tags)?.forEach((tag) => apply({ type: 'REMOVE_TAG', tag }))
        if (tags.length && !done.includes('default')) done.push('default')
        return { ok: true, ...note(done) }
      }
      default:
        return { ok: false, error: `Unknown tool ${name}` }
    }
  }
}

export function serializeActivity(a: Activity): string {
  const qs = a.questions
    .map((q, i) => {
      const serves = objectivesOf(a).findIndex((o) => o.id === q.objectiveId) + 1
      const parts = [`${i + 1}. [${q.kind}] ${q.text || '(empty)'}${serves ? ` [serves learning objective ${serves}]` : ''}`]
      if (q.options.length && q.kind !== 'open-end' && q.kind !== 'rating' && q.kind !== 'screen-recording') parts.push(`   options: ${q.options.join(' | ')}`)
      if (hasFollowUps(a.method, q.kind)) parts.push(`   follow-ups: ${q.followUps}`)
      if (METHODS[a.method].perQuestionTime) parts.push(`   minutes: ${q.minutes}`)
      return parts.join('\n')
    })
    .join('\n')
  return [
    `Name: ${a.name}`,
    `Data collection mode: ${RESEARCH_METHOD_LABELS[a.method]}`,
    `Research goal: ${a.goal}`,
    ...(researchTypeLine(a.researchType) ? [researchTypeLine(a.researchType)] : []),
    ...(objectivesOf(a).length ? ['Learning objectives:', ...objectivesOf(a).map((o, i) => `${i + 1}. ${o.text}`)] : []),
    `Audience profile: ${a.audienceDescription} [tags: ${a.audience.join(', ')}]`,
    ...backgroundLine(a),
    `Welcome header: ${a.welcomeTitle}`,
    `Welcome message: ${a.welcome}`,
    `Goodbye header: ${a.goodbyeTitle}`,
    `Goodbye message: ${a.goodbye}`,
    `Questions (${a.questions.length}):`,
    qs || '(none)',
  ].join('\n')
}

/**
 * What the model is shown. Always the default language version (the one structure and settings changes are made in); while a
 * translation is shown, its wording follows so the model can answer about what the researcher sees.
 */
export function serializeForChat(source: Activity, shown?: Activity | null, translationName?: string | null): string {
  const base = `${serializeActivity(source)}${serializeSuggestions(source)}`
  if (!shown || shown === source || !translationName) return base
  return `${base}\n\nThe ${translationName} translation the researcher is looking at right now (wording only; same questions in the same order):\n${serializeActivity(shown)}`
}

/** The improvements waiting for the researcher's answer, numbered, so the assistant can apply the ones they accept (nothing is changed until they say so). */
export function serializeSuggestions(activity: Activity): string {
  const list = activity.suggestedChanges ?? []
  if (!list.length) return ''
  return `\n\nSuggested improvements waiting for the researcher's answer (nothing is changed until they say so: apply the ones they accept with apply_improvements, or drop them with dismiss_improvements):\n${list
    .map((c, i) => `${i + 1}. ${c.label} (${c.size}): "${c.original.replace(/\n/g, ' / ')}" -> "${c.improved.replace(/\n/g, ' / ')}" (${c.reason})`)
    .join('\n')}`
}

export interface LanguageInfo {
  /** The default (written) language, e.g. "English". */
  defaultName: string
  /** The languages the activity is also available in. */
  others: string[]
  /** The translation shown right now, if any. */
  shown: string | null
}

/**
 * The chat assistant's system instruction as a template that the Braintrust prompt shares: what depends on the method and on the languages is a value or a section, shown
 * only when it applies. `systemInstructionFor` fills it in.
 */
export const CHAT_TEMPLATE = `You are the AI assistant inside Study Builder, a tool where researchers design research studies (a welcome message, a sequence of questions and a goodbye message). This study's data collection mode is {{{method_label}}}.
Help the user create and improve the study. Use the provided tools to make changes — don't just describe them. Refer to questions by their number.
Question types available for this method: {{{kinds}}}. Do not use other types.
{{#screen_recording}}
screen-recording is answered like an open end and may carry an optional link (url).
{{/screen_recording}}
{{#follow_up_kinds}}
The AI moderator can ask follow-ups (0-{{{max_follow_ups}}}) on: {{{follow_up_kinds}}}. Other types get none.
{{/follow_up_kinds}}
{{#no_moderator}}
No AI moderator follows up in this method; do not set follow-ups or AI context.
{{/no_moderator}}
{{#per_question_time}}
Each question has its own time in minutes; the study time is their sum.
{{/per_question_time}}
Keep replies short and plain, and say what you changed. Ask a clarifying question only when you cannot proceed sensibly.
The study has no logic, blocks, sections or pages — decline requests for those and suggest a simpler alternative.
{{#languages}}
This study is available in more than one language: {{{default_name}}} (the default language) and {{{others}}}. Always tell the user which language version each change was made in. Changes to structure and settings (adding, deleting, moving or retyping questions, adding, removing or reordering choices, follow-ups, AI context, label, link, minutes) are ALWAYS made in the {{{default_name}}} version only, so write any new question or choice text in {{{default_name}}}; say so in your reply, and that the other language{{{others_get}}} the new text when the user switches to {{{others_them}}}.
{{#shown}}
The user is looking at the {{{shown}}} translation right now. Rewording text they can see (question text, the wording of an existing choice, the welcome and goodbye messages) is made in {{{shown}}}: say so. The tool results tell you where each change was applied (appliedTo): repeat that in your reply.
{{/shown}}
{{^shown}}
The user is looking at the {{{default_name}}} version, so wording changes are made there: say so. The tool results tell you where each change was applied (appliedTo).
{{/shown}}
{{/languages}}`

/** The values the template takes for a method and for the languages the activity is in. */
export const chatVars = (method: ResearchMethod, languages?: LanguageInfo | null) => {
  const { kinds, aiModerator, perQuestionTime, followUpKinds } = METHODS[method]
  const many = !!languages?.others.length
  return {
    method_label: RESEARCH_METHOD_LABELS[method],
    kinds: kinds.join(', '),
    screen_recording: kinds.includes('screen-recording'),
    follow_up_kinds: followUpKinds.join(', '),
    max_follow_ups: MAX_FOLLOW_UPS,
    no_moderator: !followUpKinds.length && !aiModerator,
    per_question_time: !!perQuestionTime,
    languages: many,
    default_name: languages?.defaultName ?? '',
    others: languages?.others.join(', ') ?? '',
    others_get: languages && languages.others.length > 1 ? 's get' : ' gets',
    others_them: languages && languages.others.length > 1 ? 'them' : 'it',
    shown: languages?.shown ?? '',
  }
}

export const systemInstructionFor = (method: ResearchMethod, languages?: LanguageInfo | null): string => render(CHAT_TEMPLATE, chatVars(method, languages)).trimEnd()

/** What undoing took back, for the assistant to say: a question restored, the order put back, or a type changed back. */
export function describeUndo(from: Activity, to: Activity): string {
  const restored = to.questions.findIndex((q) => !from.questions.some((x) => x.id === q.id))
  if (restored >= 0) return `Restored the deleted question ${restored + 1}: “${to.questions[restored].text.slice(0, 80)}”.`
  const retyped = to.questions.findIndex((q) => from.questions.find((x) => x.id === q.id)?.kind !== q.kind)
  if (retyped >= 0) return `Changed question ${retyped + 1} back to ${QUESTION_KIND_LABELS[to.questions[retyped].kind] ?? to.questions[retyped].kind}.`
  if (to.questions.some((q, i) => from.questions[i]?.id !== q.id)) return 'Put the questions back in their earlier order.'
  return 'Undid the last change.'
}

/**
 * What the chat's status line says while a tool call runs (Tamy, 2026-12-01: as specific as possible but short, a few words; "Thinking" only while the model works out its answer). Several calls at once are
 * counted; one is named with its question number.
 */
export function describeToolCalls(calls: { name?: string; args?: Record<string, unknown> }[]): string {
  if (calls.length > 1) return calls.every((c) => c.name === calls[0].name && c.name === 'add_question') ? `Adding ${calls.length} questions…` : `Making ${calls.length} changes…`
  const [c] = calls
  const n = typeof c?.args?.number === 'number' ? c.args.number : undefined
  const q = n ? `question ${n}` : 'the question'
  switch (c?.name) {
    case 'add_question': return 'Adding a question…'
    case 'update_question': return `Updating ${q}…`
    case 'change_question_type': return `Changing ${q}’s type…`
    case 'delete_question': return Array.isArray(c.args?.numbers) && c.args.numbers.length > 1 ? `Deleting ${c.args.numbers.length} questions…` : `Deleting ${q}…`
    case 'move_question': return `Moving ${q}…`
    case 'duplicate_question': return `Duplicating ${q}…`
    case 'apply_improvements': return 'Applying improvements…'
    case 'dismiss_improvements': return 'Keeping what you wrote…'
    case 'undo_last_change': return 'Undoing the last change…'
    case 'update_settings': return 'Updating settings…'
    case 'update_summary': return 'Updating the summary…'
    case 'check_platform': return 'Checking the platform…'
    default: return 'Updating your study…'
  }
}
