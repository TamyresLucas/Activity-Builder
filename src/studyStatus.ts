import { estimateMinutes } from './methods'
import { asked, type Activity, type Question } from './types'

/** A study's status on the project Overview (Tamy, 2026-12-04). */
export type StudyStatus = 'draft' | 'ready' | 'complete'

export const STUDY_STATUS_LABELS: Record<StudyStatus, string> = { draft: 'Draft', ready: 'Ready', complete: 'Complete' }

/** The shortest study that can be Ready, in minutes of the Summary's expected completion time (`estimateMinutes`). */
export const READY_MIN_MINUTES = 5

const isChoice = (q: Pick<Question, 'kind'>) => q.kind === 'select-one' || q.kind === 'select-multiple' || q.kind === 'ranking'

/**
 * What still keeps a study a Draft, in the researcher's words; empty when it is Ready. Ready means: the mandatory fields are filled (the study name and research goal, the two Create from
 * scratch requires), it has at least one question, no question is empty, no choice question has an empty choice or fewer than 2 choices, and it lasts at least 5 minutes.
 */
export function draftReasons(a: Pick<Activity, 'name' | 'goal' | 'questions' | 'method' | 'welcomeMinutes' | 'goodbyeMinutes'>): string[] {
  const out: string[] = []
  if (!a.name.trim()) out.push('Add a study name')
  if (!a.goal.trim()) out.push('Add a research goal')
  const questions = asked(a.questions)
  if (!questions.length) out.push('Add a question')
  if (a.questions.some((q) => !q.text.trim())) out.push('Fill in every question')
  if (questions.some((q) => isChoice(q) && (q.options.some((o) => !o.trim()) || q.options.length < 2))) out.push('Fill in every choice (at least 2 per question)')
  if (estimateMinutes(a) < READY_MIN_MINUTES) out.push(`Make the study at least ${READY_MIN_MINUTES} minutes long`)
  return out
}

/** Complete once the researcher set it so; otherwise Ready while every requirement is met, and back to Draft as soon as an edit breaks one. */
export function studyStatus(a: Parameters<typeof draftReasons>[0] & Pick<Activity, 'completedAt'>): StudyStatus {
  if (a.completedAt) return 'complete'
  return draftReasons(a).length ? 'draft' : 'ready'
}

/** A study can be set as complete once at least one respondent finished it (the Overview's Complete count), and not again (Tamy, 2026-12-04). */
export const canSetComplete = (status: StudyStatus, completes: number) => status !== 'complete' && completes >= 1
