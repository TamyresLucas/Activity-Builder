import { Type, type FunctionDeclaration } from '@google/genai'
import { blankQuestion } from '../data/seed'
import { activityReducer, type ActivityAction } from '../state/activityReducer'
import { DEFAULT_QUESTION_MINUTES, METHODS, hasFollowUps, isKindAvailable } from '../methods'
import { RESEARCH_METHOD_LABELS, type Activity, type Question, type QuestionKind, type ResearchMethod } from '../types'

const numberProp = { type: Type.INTEGER, description: '1-based question number as shown on the canvas.' }

/** Tools that change the structure of the activity: not available while a translation is being viewed (they are locked there, as in the editor). */
export const STRUCTURE_TOOLS = ['add_question', 'delete_question', 'move_question', 'change_question_type']

/** Tool declarations for a method: question types are limited to what the method supports. In a translation the structure tools are left out. */
export const toolDeclarationsFor = (method: ResearchMethod, translation?: string | null): FunctionDeclaration[] =>
  allToolDeclarations(method).filter((t) => !translation || !STRUCTURE_TOOLS.includes(t.name ?? ''))

const allToolDeclarations = (method: ResearchMethod): FunctionDeclaration[] => {
  const kindProp = { type: Type.STRING, enum: METHODS[method].kinds, description: 'Question type.' }
  return [
  {
    name: 'add_question',
    description: 'Add a new question to the activity.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        kind: kindProp,
        text: { type: Type.STRING, description: 'The question text shown to respondents.' },
        label: { type: Type.STRING, description: 'Short internal label.' },
        options: { type: Type.ARRAY, items: { type: Type.STRING }, description: 'Choices (choice/ranking types).' },
        follow_ups: { type: Type.INTEGER, description: 'Max AI follow-up questions (0-5).' },
        ai_context: { type: Type.STRING, description: 'Briefing for the AI moderator.' },
        url: { type: Type.STRING, description: 'Screen recording type only: optional link shown to respondents via a Copy link button.' },
        minutes: { type: Type.INTEGER, description: 'Live interview only: minutes allotted to this question.' },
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
    description: 'Delete a question.',
    parameters: { type: Type.OBJECT, properties: { number: numberProp }, required: ['number'] },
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
    name: 'update_summary',
    description: 'Update the activity summary: research goal, target audience, welcome message, goodbye message or name.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        name: { type: Type.STRING },
        goal: { type: Type.STRING, description: 'Research goal.' },
        audience_description: { type: Type.STRING, description: 'Target audience sentence.' },
        welcome_title: { type: Type.STRING, description: 'Header of the welcome card.' },
        welcome: { type: Type.STRING, description: 'Welcome message (the paragraph under the header).' },
        goodbye_title: { type: Type.STRING, description: 'Header of the goodbye card.' },
        goodbye: { type: Type.STRING, description: 'Goodbye message shown after the last question (the paragraph under the header).' },
        add_tags: { type: Type.ARRAY, items: { type: Type.STRING } },
        remove_tags: { type: Type.ARRAY, items: { type: Type.STRING } },
      },
    },
  },
  ]
}

type Args = Record<string, unknown>

/**
 * Applies a tool call through the same reducer the UI uses. `working` is the
 * latest activity (so later calls in one turn see earlier ones); each action is
 * also dispatched to React state.
 */
export function createToolRunner(getActivity: () => Activity, dispatch: (a: ActivityAction) => void, translation?: string | null) {
  let working = getActivity()
  const method = () => working.method
  const apply = (action: ActivityAction) => {
    working = activityReducer({ activity: working, past: [] }, action).activity
    dispatch(action)
  }
  const byNumber = (n: unknown): Question | undefined =>
    typeof n === 'number' ? working.questions[n - 1] : undefined
  const clampFollowUps = (v: unknown) => (typeof v === 'number' ? Math.max(0, Math.min(5, Math.round(v))) : undefined)
  const strs = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : undefined)

  /** In a translation only wording can change: the same limits as the editor. */
  const locked = `This activity is being viewed in its ${translation} translation. Only wording can be changed here (question text, the text of an existing choice, rating labels, the welcome and goodbye messages). Adding, deleting, moving or retyping questions, adding, removing or reordering choices, and question settings are locked: ask the user to switch to the written language to do that.`

  return (name: string, args: Args): Record<string, unknown> => {
    if (translation && STRUCTURE_TOOLS.includes(name)) return { ok: false, error: locked }
    switch (name) {
      case 'add_question': {
        const kind = isKindAvailable(method(), args.kind as QuestionKind) ? (args.kind as QuestionKind) : METHODS[method()].kinds[0]
        const base = blankQuestion(kind)
        const question: Question = {
          ...base,
          text: String(args.text ?? ''),
          label: typeof args.label === 'string' ? args.label : '',
          options: strs(args.options) ?? base.options,
          followUps: clampFollowUps(args.follow_ups) ?? base.followUps,
          aiContext: typeof args.ai_context === 'string' ? args.ai_context : '',
          minutes: typeof args.minutes === 'number' ? Math.max(1, Math.min(120, Math.round(args.minutes))) : DEFAULT_QUESTION_MINUTES,
          url: kind === 'screen-recording' && typeof args.url === 'string' && args.url ? args.url : undefined,
        }
        const index = typeof args.position === 'number' ? Math.max(0, args.position - 1) : undefined
        apply({ type: 'ADD_QUESTION', question, index })
        return { ok: true, number: (index ?? working.questions.length - 1) + 1, total: working.questions.length }
      }
      case 'update_question': {
        const target = byNumber(args.number)
        if (!target) return { ok: false, error: `No question ${String(args.number)}` }
        const updates: Partial<Question> = {}
        const ignored: string[] = []
        if (typeof args.text === 'string') updates.text = args.text
        const options = strs(args.options)
        if (options) {
          // In a translation one choice's wording at a time can change; the choices themselves can't.
          if (translation && (options.length !== target.options.length || options.filter((o, i) => o !== target.options[i]).length > 1)) ignored.push('options')
          else updates.options = options
        }
        const settings: [string, Partial<Question> | undefined][] = [
          ['label', typeof args.label === 'string' ? { label: args.label } : undefined],
          ['follow_ups', clampFollowUps(args.follow_ups) !== undefined ? { followUps: clampFollowUps(args.follow_ups) } : undefined],
          ['ai_context', typeof args.ai_context === 'string' ? { aiContext: args.ai_context } : undefined],
          ['url', typeof args.url === 'string' ? { url: args.url || undefined } : undefined],
          ['minutes', typeof args.minutes === 'number' ? { minutes: Math.max(1, Math.min(120, Math.round(args.minutes))) } : undefined],
        ]
        for (const [key, change] of settings) {
          if (!change) continue
          if (translation) ignored.push(key)
          else Object.assign(updates, change)
        }
        if (translation && !Object.keys(updates).length) return { ok: false, error: locked, ignored }
        apply({ type: 'UPDATE_QUESTION', id: target.id, updates })
        return { ok: true, ...(ignored.length ? { ignored, note: 'These were not changed: they are locked in a translation.' } : {}) }
      }
      case 'change_question_type': {
        const target = byNumber(args.number)
        if (!target || !isKindAvailable(method(), args.kind as QuestionKind)) return { ok: false, error: 'Invalid question or type' }
        apply({ type: 'CHANGE_KIND', id: target.id, kind: args.kind as QuestionKind })
        return { ok: true }
      }
      case 'delete_question': {
        const target = byNumber(args.number)
        if (!target) return { ok: false, error: `No question ${String(args.number)}` }
        apply({ type: 'DELETE_QUESTION', id: target.id })
        return { ok: true, total: working.questions.length }
      }
      case 'move_question': {
        const target = byNumber(args.number)
        if (!target || typeof args.to !== 'number') return { ok: false, error: 'Invalid move' }
        apply({ type: 'MOVE_QUESTION', id: target.id, toIndex: args.to - 1 })
        return { ok: true }
      }
      case 'update_summary': {
        const updates: Record<string, string> = {}
        if (typeof args.name === 'string') updates.name = args.name
        if (typeof args.goal === 'string') updates.goal = args.goal
        if (typeof args.audience_description === 'string') updates.audienceDescription = args.audience_description
        if (typeof args.welcome_title === 'string') updates.welcomeTitle = args.welcome_title
        if (typeof args.welcome === 'string') updates.welcome = args.welcome
        if (typeof args.goodbye_title === 'string') updates.goodbyeTitle = args.goodbye_title
        if (typeof args.goodbye === 'string') updates.goodbye = args.goodbye
        if (Object.keys(updates).length) apply({ type: 'UPDATE_META', updates })
        strs(args.add_tags)?.forEach((tag) => apply({ type: 'ADD_TAG', tag }))
        strs(args.remove_tags)?.forEach((tag) => apply({ type: 'REMOVE_TAG', tag }))
        return { ok: true }
      }
      default:
        return { ok: false, error: `Unknown tool ${name}` }
    }
  }
}

export function serializeActivity(a: Activity): string {
  const qs = a.questions
    .map((q, i) => {
      const parts = [`${i + 1}. [${q.kind}] ${q.text || '(empty)'}`]
      if (q.options.length && q.kind !== 'open-end' && q.kind !== 'rating' && q.kind !== 'screen-recording') parts.push(`   options: ${q.options.join(' | ')}`)
      if (hasFollowUps(a.method, q.kind)) parts.push(`   follow-ups: ${q.followUps}`)
      if (METHODS[a.method].perQuestionTime) parts.push(`   minutes: ${q.minutes}`)
      return parts.join('\n')
    })
    .join('\n')
  return [
    `Name: ${a.name}`,
    `Research method: ${RESEARCH_METHOD_LABELS[a.method]}`,
    `Research goal: ${a.goal}`,
    `Target audience: ${a.audienceDescription} [tags: ${a.audience.join(', ')}]`,
    `Welcome header: ${a.welcomeTitle}`,
    `Welcome message: ${a.welcome}`,
    `Goodbye header: ${a.goodbyeTitle}`,
    `Goodbye message: ${a.goodbye}`,
    `Questions (${a.questions.length}):`,
    qs || '(none)',
  ].join('\n')
}

export const systemInstructionFor = (method: ResearchMethod, translation?: string | null): string => {
  const { kinds, aiModerator, perQuestionTime, followUpKinds } = METHODS[method]
  const lines = [
    `You are the AI assistant inside Activity Builder, a tool where researchers design research activities (a welcome message, a sequence of questions and a goodbye message). This activity's research method is ${RESEARCH_METHOD_LABELS[method]}.`,
    'Help the user create and improve the activity. Use the provided tools to make changes — don\'t just describe them. Refer to questions by their number.',
    `Question types available for this method: ${kinds.join(', ')}. Do not use other types.`,
  ]
  if (kinds.includes('screen-recording')) lines.push('screen-recording is answered like an open end and may carry an optional link (url).')
  if (followUpKinds.length) lines.push(`The AI moderator can ask follow-ups (0-5) on: ${followUpKinds.join(', ')}. Other types get none.`)
  else if (!aiModerator) lines.push('No AI moderator follows up in this method; do not set follow-ups or AI context.')
  if (perQuestionTime) lines.push('Each question has its own time in minutes; the activity time is their sum.')
  lines.push('Keep replies short and plain, and say what you changed. Ask a clarifying question only when you cannot proceed sensibly.')
  lines.push('The activity has no logic, blocks, sections or pages — decline requests for those and suggest a simpler alternative.')
  if (translation)
    lines.push(
      `IMPORTANT: the activity is being viewed in its ${translation} translation, and what you see is the ${translation} text. You may only reword text in ${translation}: question text, the wording of an existing choice, rating labels, and the welcome and goodbye messages. You must NOT add, delete, move or retype questions, add, remove or reorder choices, or change question settings (label, follow-ups, AI context, link, minutes). Those are locked here; if asked, say they are locked in a translation and ask the user to switch to the written language first. Never change anything else.`,
    )
  return lines.join('\n')
}
