import { topicOf } from '../messages'

/** What the system writes by rules when the researcher or the AI hasn't: standard answer options, a short label, and the briefing for the AI moderator. */

const STANDARD_LISTS: { when: RegExp; options: string[] }[] = [
  // Who they are: the standard lists researchers use for the usual screening and demographic questions.
  { when: /\b(?:your age|age group|age range|how old are you|which age)\b/, options: ['Under 18', '18–24', '25–34', '35–44', '45–54', '55–64', '65 or older'] },
  { when: /\b(?:gender|your sex)\b/, options: ['Woman', 'Man', 'Non-binary', 'Prefer to self-describe', 'Prefer not to say'] },
  { when: /\b(?:household income|annual income|yearly income|your income|income bracket)\b/, options: ['Under $25,000', '$25,000–$49,999', '$50,000–$74,999', '$75,000–$99,999', '$100,000–$149,999', '$150,000 or more', 'Prefer not to say'] },
  { when: /\b(?:household size|how many (?:people|adults|children|kids|members)[^?]*\b(?:household|home|live with you|in your family)|people (?:live|living) in your (?:home|household))\b/, options: ['1', '2', '3', '4', '5 or more'] },
  { when: /\b(?:employment status|work status|are you employed|current(?:ly)? employ(?:ed|ment)|your occupation status)\b/, options: ['Employed full-time', 'Employed part-time', 'Self-employed', 'Not employed', 'Student', 'Retired', 'Other'] },
  { when: /\b(?:highest level of (?:school|education)|education level|level of education|highest (?:degree|education))\b/, options: ['Less than high school', 'High school diploma or equivalent', 'Some college', 'Bachelor’s degree', 'Graduate degree', 'Prefer not to say'] },
  { when: /\b(?:marital status|relationship status)\b/, options: ['Single', 'Married or partnered', 'Separated or divorced', 'Widowed', 'Prefer not to say'] },
  // How long, how many, which device.
  { when: /\bhow long (?:have you|has it been|did you|since you)\b|\bhow many (?:years|months)\b/, options: ['Less than 1 month', '1–3 months', '4–6 months', '7–12 months', 'More than 1 year'] },
  { when: /\bhow many (?:times|orders|meals|boxes|deliveries|purchases|trips|visits)\b/, options: ['None', '1', '2', '3–4', '5 or more'] },
  { when: /\b(?:which|what) devices?\b|\bdevices? do you (?:use|own)\b/, options: ['Smartphone', 'Tablet', 'Laptop or desktop computer', 'Smart TV', 'Other'] },
  // The usual scales, by the usual wording.
  { when: /\bhow\s+often\b/, options: ['Never', 'Rarely', 'Sometimes', 'Often', 'Always'] },
  { when: /\bhow\s+(?:satisfied|happy|pleased)\b/, options: ['Very dissatisfied', 'Dissatisfied', 'Neutral', 'Satisfied', 'Very satisfied'] },
  { when: /\bhow\s+(?:likely|probable)\b/, options: ['Very unlikely', 'Unlikely', 'Neutral', 'Likely', 'Very likely'] },
  { when: /\bhow\s+(?:important|valuable)\b/, options: ['Not important', 'Slightly important', 'Moderately important', 'Very important'] },
  { when: /^(?:do|does|did|is|are|was|were|have|has|would|will|can|could|should)\b/, options: ['Yes', 'No', 'Not sure'] },
]

/**
 * The standard answer options for a question whose answers are the same in every study (age, gender, income, how long, how often, yes or no …), or null when the
 * options depend on the study: those take the AI (or, with none, `placeholderOptions`).
 */
export function standardOptions(text: string): string[] | null {
  const t = text.trim().toLowerCase()
  return STANDARD_LISTS.find((l) => l.when.test(t))?.options ?? null
}

const FILLER = new Set('a an the and or but if then than so of for with about to in on at by from as into over under between through during before after is are was were be been being am do does did done have has had having will would shall should can could may might must you your yours i me my we our us they them their it its he she his her this that these those there here what which who whom whose when where why how tell walk describe explain share list name please just also very really any some more most much many such own same other another each every'.split(' '))

/** A short internal label from the question's key words ("Cancel subscription meal kit"), for a question that came without one. */
export function labelFrom(text: string): string {
  const words = (text.match(/\p{L}[\p{L}'’-]*/gu) ?? []).filter((w) => !FILLER.has(w.toLowerCase()) && w.length > 1).slice(0, 4)
  if (!words.length) return ''
  const label = words.join(' ').toLowerCase()
  return `${label.charAt(0).toUpperCase()}${label.slice(1)}`.slice(0, 60)
}

/** What the AI moderator should listen for, by how the question is asked. */
function listenFor(text: string, kind: string): string {
  const t = text.trim().toLowerCase()
  if (kind !== 'open-end' && kind !== 'screen-recording') return 'the reason behind their choice and a concrete example of it'
  if (/\bwhy\b/.test(t)) return 'the main reasons behind the answer and a concrete example'
  if (/\bhow\s+(?:often|many|much|long)\b/.test(t)) return 'a concrete number or time and what it depends on'
  if (/^(?:tell me about|describe|walk me through|share|talk about|think back)\b/.test(t)) return 'a specific recent example: what happened, when, and how they felt about it'
  if (/^how\b/.test(t)) return 'how it happened, step by step, with a concrete example'
  if (/^(?:what|which)\b/.test(t)) return 'the specifics they name and why those matter to them'
  if (/^(?:do|does|did|have|has|would|could|can|will|are|is|was|were)\b/.test(t)) return 'the reason behind their yes or no and a concrete example'
  return 'the main point of the answer and a concrete example'
}

/** The briefing for the AI moderator, written from the question and the research goal: what to listen for given how it is asked, and to probe when the answer lacks it. Generic enough for any follow-up. */
export function contextFor(text: string, kind: string, goal: string): string {
  const topic = topicOf(goal)
  return `Listen for ${listenFor(text, kind)}${topic ? `, as it relates to ${topic}` : ''}. If the answer is vague or lacks a concrete example, probe for it.`
}

