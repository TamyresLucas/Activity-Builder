import type { BriefField } from '../types'

/**
 * What the AI wrote itself. When the model says which fields it worked out (its `inferred` list: a goal put together from the focus and purpose the researcher gave is theirs, not inferred), the list decides
 * the learning objectives; without one, everything it was asked to write counts as written by it. `missing` is what the researcher left open, and an objective counts only when the AI really wrote them.
 * The goal and the audience the AI wrote are always tagged, whatever the list says (decided 2026-11-02): the researcher left them open, and for the audience there are no project settings yet for it to come from.
 */
export function writtenBy(listed: BriefField[] | undefined, missing: BriefField[], wroteObjectives: boolean, audienceOpen: boolean, audienceRead: boolean) {
  const written = missing.filter((k) => k !== 'objectives' || wroteObjectives)
  const audienceWritten = audienceOpen && audienceRead
  if (!listed) return { wrote: written, audienceWritten, any: true }
  const wrote = written.filter((k) => k === 'goal' || listed.includes(k))
  return { wrote, audienceWritten, any: wrote.length > 0 }
}

/** The fields of a model's `inferred` list that are parts of the brief; undefined when it gave no list (an empty list is a list: nothing was inferred). */
export function readInferredList(raw: unknown): BriefField[] | undefined {
  return Array.isArray(raw) ? raw.filter((f): f is BriefField => f === 'goal' || f === 'audience' || f === 'objectives') : undefined
}
