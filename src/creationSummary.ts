import { LANGUAGES } from './options'
import { FEATURES } from './features'
import { METHODS } from './methods'
import type { Activity, BriefField, InferredField } from './types'
import { researchTypeInfo } from './researchTypes'

/** The last thing the AI says on landing in the builder, when the activity has questions: no AI read runs before the researcher asks for one. */
// With the quality check off (`FEATURES.qualityCheck`, 2026-11-13), the review is asked for in the chat.
export const FIRST_CHECK = FEATURES.qualityCheck
  ? 'Click Run quality check whenever you want me to review it against your research goal and audience profile.'
  : FEATURES.reviewStepper
    ? 'Ask me to review your questions whenever you want: I’ll check them against how an AI interview works and go through what I find one at a time.'
    : 'Reply “review” whenever you want me to check your questions against how an AI interview works: I’ll list what I find, and you tell me which to apply.'

/**
 * What the AI says once the researcher lands in the builder: what it created from the first input. In Auto mode it also says what it filled in (the goal and audience it wrote,
 * and the settings it took from the project because nothing said otherwise), since nothing was asked. Kept with the conversation that led to the activity.
 */
const BRIEF_PARTS: Record<BriefField, string> = { goal: 'the research goal', audience: 'the audience profile', objectives: 'the learning objectives' }

/** One sentence naming what the AI assumed (the parts of the brief tagged Inferred), so the researcher is told in the chat and not only by a tag in the Summary. */
export function assumedSentence(inferred: InferredField[] | undefined): string | null {
  // Only the parts of the brief are named: the two messages are in the list too, but the researcher sees them in the builder.
  const assumed = (inferred ?? []).filter((f): f is BriefField => f in BRIEF_PARTS)
  if (!assumed.length) return null
  const names = assumed.map((f) => BRIEF_PARTS[f])
  const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0]
  return `I assumed ${list} from what you gave me and marked ${assumed.length === 1 ? 'it' : 'them'} Inferred in the Summary. Tell me if ${assumed.length === 1 ? 'it’s' : 'any is'} wrong and I’ll change ${assumed.length === 1 ? 'it' : 'them'}.`
}

/** Said on landing when the AI has suggestions for what the researcher wrote: they wait for the researcher's answer in the chat (the card above the message box lists them). */
export function suggestionsSentence(count: number): string | null {
  return count ? `I have ${count === 1 ? 'a suggestion' : `${count} suggestions`} for what you wrote, listed below. Tell me which to apply, or to keep it exactly as you wrote it: nothing changes until you say so.` : null
}

export function creationSummary(a: Pick<Activity, 'name' | 'method' | 'options' | 'questions' | 'researchType' | 'inferredResearchType'>, source: string, auto: { wroteBrief: boolean; fromProject: ('language' | 'recordVideo')[] } | null, assumed?: InferredField[]): string {
  const count = a.questions.length
  // A name that already ends in "study" ("Subscriber Study") is not followed by it again (Tamy, 2026-12-01).
  const made = `I’ve created your ${a.name}${/\bstudy$/i.test(a.name.trim()) ? '' : ' study'} from ${source}${count ? `, with ${count} ${count === 1 ? 'question' : 'questions'}.` : '. It has no questions yet.'}`
  // The kind of study the AI read this as (AI interviews), said in both modes: the researcher can correct it in the Summary.
  // Only when the AI chose it: a type the researcher picked from the list needs no comment.
  const type = a.researchType && a.inferredResearchType
    ? a.researchType === 'unknown'
      ? 'No research method in the list fits, so I set it to Custom and started with open-ended questions. You can pick one in Settings.'
      : `I read this as ${researchTypeInfo(a.researchType).label}. You can change the research method in Settings.`
    : null
  const assumption = assumedSentence(assumed)
  if (!auto) return [made, ...(type ? [type] : []), ...(assumption ? [assumption] : [])].join('\n\n')
  const language = LANGUAGES.find((l) => l.value === a.options.language)?.label ?? a.options.language
  const filled = [
    ...(auto.wroteBrief && !assumption ? ['The research goal and the audience profile, written from what you gave me (they are in the Summary).'] : []),
    ...(count ? ['A short label, the moderator’s context and the follow-ups for each question.'] : []),
    ...(FEATURES.otherLanguages && auto.fromProject.includes('language') ? [`Translate from: ${language}, from your project’s settings.`] : []),
    ...(auto.fromProject.includes('recordVideo') && METHODS[a.method].options.recordVideo ? [`Recording: ${a.options.recordVideo ? 'audio and video' : 'audio only'}, from your project’s settings.`] : []),
  ]
  return [made, ...(type ? [type] : []), ...(assumption ? [assumption] : []), ...(filled.length ? [`Here’s what I filled in, since you didn’t specify it:\n${filled.map((f) => `* ${f}`).join('\n')}`] : [])].join('\n\n')
}
