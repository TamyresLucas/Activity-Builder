import { RESEARCH_METHOD_LABELS, type Activity, type Question, type QuestionKind, type ResearchMethod } from './types'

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
  /** Which activity-level options the Activity Settings sidebar offers beyond language and end settings. */
  options: {
    interviewer: boolean
    recordVideo: boolean
    devices: boolean
    /** Self-paced: show one question at a time. */
    oneAtATime: boolean
    randomizeOrder: boolean
    activityLabel: boolean
  }
}

export const METHODS: Record<ResearchMethod, MethodConfig> = {
  'ai-interview': {
    kinds: ['open-end', 'screen-recording', 'rating', 'select-multiple', 'select-one'],
    labels: { 'open-end': 'Open end', 'screen-recording': 'Screen recording', rating: 'Rate', 'select-multiple': 'Select multiple', 'select-one': 'Select one' },
    responseField: false,
    followUpKinds: ['open-end', 'screen-recording'],
    aiModerator: true,
    perQuestionTime: false,
    options: { interviewer: true, recordVideo: true, devices: true, oneAtATime: false, randomizeOrder: true, activityLabel: false },
  },
  'live-interview': {
    kinds: ['open-end'],
    labels: { 'open-end': 'Question' },
    responseField: false,
    followUpKinds: [],
    aiModerator: false,
    perQuestionTime: true,
    options: { interviewer: false, recordVideo: false, devices: false, oneAtATime: false, randomizeOrder: false, activityLabel: false },
  },
  'self-paced': {
    kinds: ['open-end', 'upload-video', 'upload-photo', 'upload-document', 'select-multiple', 'select-one', 'rating'],
    labels: { 'open-end': 'Text', rating: 'Rate', 'select-multiple': 'Select multiple', 'select-one': 'Select one' },
    responseField: true,
    followUpKinds: [],
    aiModerator: false,
    perQuestionTime: false,
    options: { interviewer: false, recordVideo: false, devices: false, // The activity label setting is off: it was never shown anywhere, and the research type (every method has one) is what describes the activity. Turn it back on here to show the old control.
    oneAtATime: true, randomizeOrder: true, activityLabel: false },
  },
}

export const DEFAULT_QUESTION_MINUTES = 2

/** The types the builder's question type menu offers: Description is hidden there (Tamy, 2026-12-14), though the AI and existing studies can still use it. */
export const builderKinds = (method: ResearchMethod): QuestionKind[] => METHODS[method].kinds

export const isKindAvailable = (method: ResearchMethod, kind: QuestionKind) => METHODS[method].kinds.includes(kind)
/** Shortest possible message when the question's type isn't offered by the method; undefined when it is fine. */
export const questionError = (method: ResearchMethod, kind: QuestionKind): string | undefined =>
  isKindAvailable(method, kind) ? undefined : `Not available in ${RESEARCH_METHOD_LABELS[method]}`

export const hasFollowUps = (method: ResearchMethod, kind: QuestionKind) => METHODS[method].followUpKinds.includes(kind)

/**
 * Where the Summary starts to warn: the PRD recommends up to 30 minutes and 15 open-ended questions, and sets no recommended total of questions.
 * Completion drops as interviews grow, so past this respondents drop out and answers get less careful.
 */
export const RECOMMENDED_MAX_MINUTES = 30
/** Open-ended questions beyond this are flagged (QLT-11). */
export const RECOMMENDED_MAX_OPEN_ENDED = 15
/** An activity can never have more questions than this. */
export const MAX_QUESTIONS = 40

/** Seconds per open-ended answer, per probe and per closed question, and minutes for the intro and outro together. */
export const SECONDS_PER_OPEN_ANSWER = 45
export const SECONDS_PER_PROBE = 25
export const SECONDS_PER_CLOSED = 25
export const INTRO_OUTRO_MINUTES = 2
/** Minutes an AI Interview takes per open-ended question, probes included (about two): used to size a study from the length the researcher states. One value, so it can change without editing a prompt. */
export const MINUTES_PER_QUESTION = 1.5
/** The most questions asked for a stated length: no more than the recommended open-ended questions. */
export const MAX_TARGET_QUESTIONS = RECOMMENDED_MAX_OPEN_ENDED

/** How many questions fit a length the researcher states: what is left after the intro and outro, at the minutes per question, rounded down and capped. At least one. */
export const targetCount = (minutes: number) => Math.max(1, Math.min(MAX_TARGET_QUESTIONS, Math.floor((minutes - INTRO_OUTRO_MINUTES) / MINUTES_PER_QUESTION)))

/**
 * The fewest minutes an AI Interview takes whatever the probes: 1.5 minutes per open-ended question (the probes of a typical answer included), a closed question at its own allowance, and the
 * intro and outro. Unrounded.
 */
export function minimumMinutes(activity: Pick<Activity, 'questions' | 'method'>): number {
  const { questions } = activity
  const open = questions.filter((q) => q.kind === 'open-end' || q.kind === 'screen-recording').length
  return open * MINUTES_PER_QUESTION + ((questions.length - open) * SECONDS_PER_CLOSED) / 60 + INTRO_OUTRO_MINUTES
}

/**
 * The expected completion time in minutes, the larger of two estimates so it errs on the long side: every probe asked at the full allowance for each answer, and 1.5 minutes per open-ended
 * question (decided 2026-11-02). Live interviews instead add up the time allotted to the welcome, each question and the goodbye.
 */
/** How many questions respondents are asked after a screen task: "Were you able to finish?" and the ease question, each on unless switched off. */
export const afterTaskQuestions = (q: Pick<Question, 'kind' | 'askSuccess' | 'askEase'>) => (q.kind === 'screen-recording' ? Number(q.askSuccess !== false) + Number(q.askEase !== false) : 0)

export function estimateMinutes(activity: Pick<Activity, 'questions' | 'method' | 'welcomeMinutes' | 'goodbyeMinutes'>): number {
  const { questions, method } = activity
  const config = METHODS[method]
  if (config.perQuestionTime) return Math.max(1, Math.round(questions.reduce((sum, q) => sum + q.minutes, activity.welcomeMinutes + activity.goodbyeMinutes)))
  const seconds = questions.reduce((sum, q) => {
    // Only an answer given live takes the open allowance. An upload (video, photo, document) is a file the respondent already has, not a recording made in the moment, so it counts as a closed question, like a single choice.
    const open = q.kind === 'open-end' || q.kind === 'screen-recording'
    // A screen task takes its time limit when that is longer than an answer, plus the questions asked after it (Tamy, 2026-12-17), each like a closed question.
    const task = q.kind === 'screen-recording' ? Math.max(0, (q.taskMinutes ?? 0) * 60 - SECONDS_PER_OPEN_ANSWER) + afterTaskQuestions(q) * SECONDS_PER_CLOSED : 0
    return sum + (open ? SECONDS_PER_OPEN_ANSWER : SECONDS_PER_CLOSED) + task + (hasFollowUps(method, q.kind) ? q.followUps * SECONDS_PER_PROBE : 0)
  }, 0)
  const probed = seconds / 60 + INTRO_OUTRO_MINUTES
  // The 1.5 minutes per open-ended question is an AI Interview figure: a self-paced study has no moderator to talk with.
  return Math.max(1, Math.round(config.aiModerator ? Math.max(probed, minimumMinutes(activity)) : probed))
}
