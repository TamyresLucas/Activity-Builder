import { RESEARCH_METHOD_LABELS, type Activity, type QuestionKind, type ResearchMethod } from './types'

/** What a research method supports and how its questions look. The only place that knows about methods. */
export interface MethodConfig {
  /** Question types offered for this method (in menu order). */
  kinds: QuestionKind[]
  /** Method-specific names for question types. */
  labels: Partial<Record<QuestionKind, string>>
  /** Whether the answer field (text box) is shown in the editor for open-ended types. */
  responseField: boolean
  /** Types whose answers the AI moderator can follow up on. Empty when no AI moderates. */
  followUpKinds: QuestionKind[]
  /** AI moderator settings (context for AI, follow-ups) apply. */
  aiModerator: boolean
  /** Every question has its own time allowance (a moderator's script). */
  perQuestionTime: boolean
}

export const METHODS: Record<ResearchMethod, MethodConfig> = {
  'ai-interview': {
    kinds: ['open-end', 'screen-recording', 'rating', 'select-multiple', 'select-one'],
    labels: { 'open-end': 'Open ended response', 'screen-recording': 'Screen recorded activity', rating: 'Rate', 'select-multiple': 'Select all that apply', 'select-one': 'Select one' },
    responseField: false,
    followUpKinds: ['open-end', 'screen-recording'],
    aiModerator: true,
    perQuestionTime: false,
  },
  'live-interview': {
    kinds: ['open-end'],
    labels: { 'open-end': 'Question' },
    responseField: false,
    followUpKinds: [],
    aiModerator: false,
    perQuestionTime: true,
  },
  'self-paced': {
    kinds: ['open-end', 'upload-video', 'upload-photo', 'upload-document', 'select-multiple', 'select-one', 'rating', 'ranking'],
    labels: { 'open-end': 'Text', rating: 'Rate', 'select-multiple': 'Select all that apply', 'select-one': 'Select one', ranking: 'Rank' },
    responseField: true,
    followUpKinds: [],
    aiModerator: false,
    perQuestionTime: false,
  },
}

export const DEFAULT_QUESTION_MINUTES = 2

export const isKindAvailable = (method: ResearchMethod, kind: QuestionKind) => METHODS[method].kinds.includes(kind)
/** Shortest possible message when the question's type isn't offered by the method; undefined when it is fine. */
export const questionError = (method: ResearchMethod, kind: QuestionKind): string | undefined =>
  isKindAvailable(method, kind) ? undefined : `Not available in ${RESEARCH_METHOD_LABELS[method]}`

export const hasFollowUps = (method: ResearchMethod, kind: QuestionKind) => METHODS[method].followUpKinds.includes(kind)

/** Rough completion estimate in minutes. Live interviews add up the time allotted to the welcome, each question and the goodbye. */
export function estimateMinutes(activity: Pick<Activity, 'questions' | 'method' | 'welcomeMinutes' | 'goodbyeMinutes'>): number {
  const { questions, method } = activity
  const config = METHODS[method]
  const own = config.perQuestionTime ? activity.welcomeMinutes + activity.goodbyeMinutes : 0
  const total = questions.reduce((sum, q) => {
    if (config.perQuestionTime) return sum + q.minutes
    return sum + (q.kind === 'open-end' || q.kind === 'screen-recording' ? 2 : 0.5) + (hasFollowUps(method, q.kind) ? q.followUps * 1.25 : 0)
  }, own)
  return Math.max(1, Math.round(total))
}
