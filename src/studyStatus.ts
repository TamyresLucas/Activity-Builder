import { contentKey } from './builtContent'
import { isDeadVideo } from './youtube'
import { estimateMinutes, hasFollowUps, METHODS } from './methods'
import { missingWelcomeInstructions } from './quality/welcome'
import { type Activity, type Question } from './types'

/** A study's status (Tamy, 2026-12-14: only Draft, Published and Complete; "Ready for launch" is gone). */
export type StudyStatus = 'draft' | 'published' | 'complete'

export const STUDY_STATUS_LABELS: Record<StudyStatus, string> = { draft: 'Draft', published: 'Published', complete: 'Complete' }

/** The shortest study that can be published, in minutes of the Summary's expected completion time (`estimateMinutes`). */
export const READY_MIN_MINUTES = 5

const isChoice = (q: Pick<Question, 'kind'>) => q.kind === 'select-one' || q.kind === 'select-multiple'

/**
 * What still keeps a study from being published, in the researcher's words; empty when it can be. It needs: the mandatory fields filled (the study name and research goal, the two
 * Create from scratch requires), at least one question, no empty question, no choice question with an empty choice or fewer than 2 choices, Guidance for AI moderator on every
 * question that shows it, at least 5 minutes, and a welcome
 * that gives the instructions respondents must follow (ERR-20: a quiet place, not while driving, microphone and camera, connection; design review, 2026-12-18).
 */
export function draftReasons(a: Pick<Activity, 'name' | 'goal' | 'questions' | 'method' | 'welcomeMinutes' | 'goodbyeMinutes' | 'welcome' | 'welcomeTitle' | 'options'>): string[] {
  const out: string[] = []
  if (!a.name.trim()) out.push('Add a study name')
  if (!a.goal.trim()) out.push('Add a research goal')
  const { questions } = a
  if (!questions.length) out.push('Add a question')
  // One line per field, naming the question and option (Tamy, 2026-12-18: "Fill in or remove question 2", "Fill in or remove option 1 from question 3").
  questions.forEach((q, i) => {
    const n = i + 1
    if (!q.text.trim()) out.push(`Fill in or remove question ${n}`)
    if (isChoice(q)) {
      q.options.forEach((o, j) => {
        if (!o.trim()) out.push(`Fill in or remove option ${j + 1} from question ${n}`)
      })
      if (q.options.length < 2) out.push(`Add at least 2 options to question ${n}`)
    }
    // A stimulus respondents can't see blocks Publish (Tamy, 2026-12-18): an uploaded video whose file didn't outlive the session, or a YouTube video
    // removed or made private since it was added.
    const st = q.stimulus
    if (st?.youtube && isDeadVideo(st.youtube.id)) out.push(`Replace or remove the video in question ${n}: it no longer plays on YouTube`)
    else if (st && !st.youtube && !st.url) out.push(`Add the ${st.kind} to question ${n} again, or remove it`)
    // Guidance for AI moderator is mandatory wherever the question panel shows it (Tamy, 2026-12-18).
    if (METHODS[a.method].aiModerator && hasFollowUps(a.method, q.kind) && !q.aiContext.trim()) out.push(`Add guidance for the AI moderator to question ${n}`)
  })
  if (estimateMinutes(a) < READY_MIN_MINUTES) out.push(`Make the study at least ${READY_MIN_MINUTES} minutes long`)
  if (missingWelcomeInstructions(a as Activity).length) out.push('Add the “Before you start” instructions to the welcome')
  return out
}

/**
 * Complete once the researcher set it so (Set as Complete; Set as Draft undoes it); Published while the study is exactly the version last published; a Draft otherwise, including a
 * published study that was edited since (Tamy, 2026-12-14): its draft version is what Publish publishes.
 */
export function studyStatus(a: Activity): StudyStatus {
  if (a.completedAt) return 'complete'
  return a.published && draftVersion(a) === null ? 'published' : 'draft'
}

/**
 * The version a published study's edits make (Tamy, 2026-12-14): a published study that changes keeps its published version for respondents and gets a new draft version inside it,
 * which the researcher can publish. Its number, or null while the study is exactly what was published (or was never published, or is completed).
 */
export function draftVersion(a: Activity): number | null {
  if (!a.published || a.completedAt) return null
  return contentKey(a) === a.published.content ? null : a.published.version + 1
}

/** Publish is offered for a Draft study and for a published one with a draft version, once nothing keeps it from being published. */
export const canPublish = (a: Activity): boolean => !a.completedAt && (!a.published || draftVersion(a) !== null) && draftReasons(a).length === 0

/**
 * Why Publish can't publish a study, for the error notification Publish shows instead of being disabled (Tamy, 2026-12-18); null when it can. `title` says what happened, `reasons` what
 * still keeps it from being published (`draftReasons`), when that is the cause.
 */
export function publishBlocked(a: Activity): { title: string; description?: string; reasons: string[] } | null {
  if (canPublish(a)) return null
  if (a.completedAt) return { title: 'This study is complete, so it can’t be published', description: 'Set it as Draft from the Overview to change it.', reasons: [] }
  if (a.published && draftVersion(a) === null) return { title: 'Nothing new to publish', description: `Version ${a.published.version} is already published. Edit the study to start a draft version you can publish.`, reasons: [] }
  return { title: 'We couldn’t publish your study', description: 'To publish it:', reasons: draftReasons(a) }
}

/** What publishing a study records: the content respondents now get and its version number (1, then one more each time). */
export const publishRecord = (a: Activity, at = new Date().toISOString()): NonNullable<Activity['published']> => ({
  at,
  version: (a.published?.version ?? 0) + 1,
  content: contentKey(a),
})

/**
 * Set as Draft moves a Complete study back to a Draft (Tamy, 2026-12-14): it is no longer complete or published, so it must be published again for respondents.
 */
export const canSetDraft = (status: StudyStatus) => status === 'complete'

/** A study can be set as complete once at least one respondent finished it (the Overview's Complete count), and not again (Tamy, 2026-12-04). */
export const canSetComplete = (status: StudyStatus, completes: number) => status !== 'complete' && completes >= 1
