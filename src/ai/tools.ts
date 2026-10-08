import { Type, type FunctionDeclaration } from '@google/genai'
import { blankQuestion } from '../data/seed'
import { activityReducer, type ActivityAction } from '../state/activityReducer'
import type { Activity, Question, QuestionKind } from '../types'

const KINDS: QuestionKind[] = ['open-end', 'select-one', 'select-multiple', 'ranking', 'rating', 'screen-recording']

const kindProp = {
  type: Type.STRING,
  enum: KINDS,
  description: 'Question type.',
}
const numberProp = { type: Type.INTEGER, description: '1-based question number as shown on the canvas.' }

export const toolDeclarations: FunctionDeclaration[] = [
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

type Args = Record<string, unknown>

/**
 * Applies a tool call through the same reducer the UI uses. `working` is the
 * latest activity (so later calls in one turn see earlier ones); each action is
 * also dispatched to React state.
 */
export function createToolRunner(getActivity: () => Activity, dispatch: (a: ActivityAction) => void) {
  let working = getActivity()
  const apply = (action: ActivityAction) => {
    working = activityReducer({ activity: working, past: [] }, action).activity
    dispatch(action)
  }
  const byNumber = (n: unknown): Question | undefined =>
    typeof n === 'number' ? working.questions[n - 1] : undefined
  const clampFollowUps = (v: unknown) => (typeof v === 'number' ? Math.max(0, Math.min(5, Math.round(v))) : undefined)
  const strs = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : undefined)

  return (name: string, args: Args): Record<string, unknown> => {
    switch (name) {
      case 'add_question': {
        const kind = KINDS.includes(args.kind as QuestionKind) ? (args.kind as QuestionKind) : 'open-end'
        const base = blankQuestion(kind)
        const question: Question = {
          ...base,
          text: String(args.text ?? ''),
          label: typeof args.label === 'string' ? args.label : '',
          options: strs(args.options) ?? base.options,
          followUps: clampFollowUps(args.follow_ups) ?? base.followUps,
          aiContext: typeof args.ai_context === 'string' ? args.ai_context : '',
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
        if (typeof args.text === 'string') updates.text = args.text
        if (typeof args.label === 'string') updates.label = args.label
        if (strs(args.options)) updates.options = strs(args.options)
        if (clampFollowUps(args.follow_ups) !== undefined) updates.followUps = clampFollowUps(args.follow_ups)
        if (typeof args.ai_context === 'string') updates.aiContext = args.ai_context
        if (typeof args.url === 'string') updates.url = args.url || undefined
        apply({ type: 'UPDATE_QUESTION', id: target.id, updates })
        return { ok: true }
      }
      case 'change_question_type': {
        const target = byNumber(args.number)
        if (!target || !KINDS.includes(args.kind as QuestionKind)) return { ok: false, error: 'Invalid question or type' }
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
      parts.push(`   follow-ups: ${q.followUps}`)
      return parts.join('\n')
    })
    .join('\n')
  return [
    `Name: ${a.name}`,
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

export const systemInstruction = `You are the AI assistant inside Activity Builder, a tool where researchers design AI-moderated research activities (a welcome message, a sequence of questions and a goodbye message, each of which the AI moderator can follow up on).
Help the user create and improve the activity. Use the provided tools to make changes — don't just describe them. Refer to questions by their number.
Question types: open-end, select-one, select-multiple, ranking, rating, screen-recording (answered like an open end; may carry an optional link). Follow-ups apply to every type (0-5).
Keep replies short and plain, and say what you changed. Ask a clarifying question only when you cannot proceed sensibly.
The activity has no logic, blocks or pages — decline requests for those and suggest a simpler alternative.`
