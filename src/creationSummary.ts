import { LANGUAGES } from './options'
import { METHODS } from './methods'
import type { Activity } from './types'
import { researchTypeInfo } from './researchTypes'

/** The last thing the AI says on landing in the builder, when the activity has questions: no AI read runs before the researcher asks for one. */
export const FIRST_CHECK = 'Click Run quality check whenever you want me to review it against your research goal and audience profile.'

/**
 * What the AI says once the researcher lands in the builder: what it created from the first input. In Auto mode it also says what it filled in (the goal and audience it wrote,
 * and the settings it took from the project because nothing said otherwise), since nothing was asked. Kept with the conversation that led to the activity.
 */
export function creationSummary(a: Pick<Activity, 'name' | 'method' | 'options' | 'questions' | 'researchType' | 'inferredResearchType'>, source: string, auto: { wroteBrief: boolean; fromProject: ('language' | 'recordVideo')[] } | null): string {
  const count = a.questions.length
  const made = `I have created your ${a.name} study from ${source}${count ? `, with ${count} ${count === 1 ? 'question' : 'questions'}.` : '. It has no questions yet.'}`
  // The kind of study the AI read this as (AI interviews), said in both modes: the researcher can correct it in the Summary.
  // Only when the AI chose it: a type the researcher picked from the list needs no comment.
  const type = a.researchType && a.inferredResearchType
    ? a.researchType === 'unknown'
      ? 'No research method in the list fits, so I set it to Custom and started with open-ended questions. You can pick one in Settings.'
      : `I read this as ${researchTypeInfo(a.researchType).label}. You can change the research method in Settings.`
    : null
  if (!auto) return type ? `${made}\n\n${type}` : made
  const language = LANGUAGES.find((l) => l.value === a.options.language)?.label ?? a.options.language
  const filled = [
    ...(auto.wroteBrief ? ['The research goal and the audience profile, written from what you gave me (they are in the Summary).'] : []),
    ...(count ? ['A short label, the moderator’s context and the follow-ups for each question.'] : []),
    ...(auto.fromProject.includes('language') ? [`Default language: ${language}, from your project’s settings.`] : []),
    ...(auto.fromProject.includes('recordVideo') && METHODS[a.method].options.recordVideo ? [`Recording: ${a.options.recordVideo ? 'audio and video' : 'audio only'}, from your project’s settings.`] : []),
  ]
  return [made, ...(type ? [type] : []), ...(filled.length ? [`Here’s what I filled in, since you didn’t specify it:\n${filled.map((f) => `* ${f}`).join('\n')}`] : [])].join('\n\n')
}
