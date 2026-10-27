import { MAX_OBJECTIVES, MIN_OBJECTIVE_LENGTH, objectivesOf, type Activity, type LearningObjective } from './types'

/**
 * Learning objectives typed together on one line (without being broken into lines) read as one very long objective. The rules below find the obvious cases (several sentences, semicolons, a second
 * objective that starts with its own verb) so a note can recommend splitting it even when no model answers; the AI's reading, when there is one, decides instead.
 */
const VERBS = 'understand|identify|learn|compare|assess|evaluate|explore|measure|determine|discover|find out|examine|uncover|map|test|validate|gauge|capture|document|prioritize|quantify'
const AT_VERB = new RegExp(`^(?:${VERBS})\\b`, 'i')

/** The parts a line holds when it bundles several objectives, each one sentence of at least MIN_OBJECTIVE_LENGTH characters; empty when it is one objective. */
export function splitObjective(text: string): string[] {
  const parts = text
    .trim()
    // Sentences, semicolons, and ", and <verb>" / " and <verb>" where the second half begins with an objective verb of its own.
    .split(new RegExp(`(?<=[.!?])\\s+(?=[A-Z])|\\s*;\\s*|,?\\s+(?:and|then|plus)\\s+(?=(?:${VERBS})\\b)`, 'i'))
    .map((p) => p.trim().replace(/^(?:and|then)\s+/i, '').replace(/[.;,]+$/, '').trim())
    .filter(Boolean)
  if (parts.length < 2 || parts.some((p) => p.length < MIN_OBJECTIVE_LENGTH)) return []
  // Each part is an objective on its own: it starts with a verb (a leading capital is added when the split left it lower case).
  if (!parts.every((p) => AT_VERB.test(p))) return []
  return parts.map((p) => `${p.charAt(0).toUpperCase()}${p.slice(1)}.`)
}

export interface Split {
  objectiveId: string
  parts: string[]
  /** Why the AI recommends it, when the AI found it. */
  note?: string
}

/** The objective whose line should be split, with its parts: the AI's reading when it stands, otherwise the rules'. */
export function splitFor(activity: Pick<Activity, 'learningObjectives' | 'coverageReview'>, o: LearningObjective, aiStands: boolean): Split | null {
  const ai = aiStands ? activity.coverageReview?.split?.find((s) => s.objectiveId === o.id) : undefined
  if (ai) return { objectiveId: o.id, parts: ai.parts, note: ai.note }
  // The AI has read the study and found nothing to split: that stands over the rules.
  if (aiStands) return null
  const parts = splitObjective(o.text)
  // A split that would pass the limit is not offered.
  return parts.length && objectivesOf(activity).length - 1 + parts.length <= MAX_OBJECTIVES ? { objectiveId: o.id, parts } : null
}

/** The objectives after one is reworded in place, and for each question (in order) the number of the objective it serves: every link stays where it was. */
export function rewordWritten(activity: Pick<Activity, 'learningObjectives' | 'questions'>, objectiveId: string, text: string): { objectives: string[]; links: (number | null)[] } | null {
  const had = objectivesOf(activity)
  if (!had.some((o) => o.id === objectiveId)) return null
  const number = (id: string | undefined) => {
    const i = had.findIndex((o) => o.id === id)
    return i < 0 ? null : i + 1
  }
  return { objectives: had.map((o) => (o.id === objectiveId ? text : o.text)), links: activity.questions.map((q) => number(q.objectiveId)) }
}

/** The objectives after splitting one, and for each question (in order) the number of the objective it serves in the new list: a question that served the split objective serves its first part. */
export function splitWritten(activity: Pick<Activity, 'learningObjectives' | 'questions'>, objectiveId: string, parts: string[]): { objectives: string[]; links: (number | null)[] } | null {
  const had = objectivesOf(activity)
  const at = had.findIndex((o) => o.id === objectiveId)
  if (at < 0 || parts.length < 2) return null
  const objectives = [...had.slice(0, at).map((o) => o.text), ...parts, ...had.slice(at + 1).map((o) => o.text)]
  if (objectives.length > MAX_OBJECTIVES) return null
  const numberOf = (id: string | undefined) => {
    const i = had.findIndex((o) => o.id === id)
    return i < 0 ? null : i < at ? i + 1 : i === at ? at + 1 : i + parts.length
  }
  return { objectives, links: activity.questions.map((q) => numberOf(q.objectiveId)) }
}
