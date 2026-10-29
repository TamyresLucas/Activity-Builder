import type { Content } from '@google/genai'
import { askJson } from './askJson'
import { MECHANICAL_RULE, isMechanical } from './notes'
import { PROJECT_MARKET } from '../options'
import { tidy } from '../suggestionText'
import { AUDIENCE_LENGTH, AUDIENCE_PRACTICES, GOAL_LENGTH, GOAL_PRACTICES, briefKey, checklistText, localBriefNotes, reviewMethodLine, type BriefNote } from '../quality/brief'
import type { Activity, BriefReview } from '../types'

const SYSTEM = `You review the research goal and the audience profile of a market research study against the checklist below, and only against it: do not use outside sources, do not search, do not apply other standards.
${checklistText()}

For the goal and for the audience, report only the single most important unmet item of its checklist, or null when every item is met (do not praise; do not report more than one). Reply with JSON only: {"goal": {"practice": "G3", "note": string, "suggestion": string | null} | null, "audience": {"practice": "A1", "note": string, "suggestion": string | null} | null}.
- "practice": the id of the unmet item.
- "note": one sentence that LEADS WITH A VERB (Name, State, Narrow, Reword …), says what is missing or wrong and why it matters for the study, quoting the exact words where there are some.
- "suggestion": the whole text rewritten so the item is met, in the researcher's language, keeping every fact they gave and inventing none (no numbers, brands, places or names). A goal is ${GOAL_LENGTH.min} to ${GOAL_LENGTH.max} characters, an audience ${AUDIENCE_LENGTH.min} to ${AUDIENCE_LENGTH.max}. The rewrite is applied as written, so it must meet EVERY item of its checklist (not only the one you report: do not fix one item and break another), be grammatically correct, free of typos and stray spaces, stay inside the character range (count the characters), and a goal starts with a verb that says what to learn. Use null when a rewrite would need facts you do not have.
Only review a text that is given; use null for one that is empty.
${MECHANICAL_RULE}`

const practiceIds = (list: { id: string }[]) => new Set(list.map((p) => p.id))

/** Why a rewrite of the goal is not offered, or null when it holds up: out of the editor's range, or one the built-in pattern checks (verb, neutral, no method talk …) would flag again. */
export function rejectGoalRewrite(text: string): string | null {
  if (text.length < GOAL_LENGTH.min || text.length > GOAL_LENGTH.max) return `it has ${text.length} characters and a goal is ${GOAL_LENGTH.min} to ${GOAL_LENGTH.max}`
  const again = localBriefNotes({ goal: text, audienceDescription: 'x' }).goal
  return again ? `it still fails ${again.practice}: ${again.note}` : null
}

function clean(raw: unknown, ids: Set<string>, length: { min: number; max: number }, check?: (text: string) => string | null): BriefNote | undefined {
  if (typeof raw !== 'object' || raw === null) return undefined
  const r = raw as { practice?: unknown; note?: unknown; suggestion?: unknown }
  const note = typeof r.note === 'string' ? r.note.trim() : ''
  // Spelling and grammar are the spellcheck's.
  if (!note || isMechanical(note)) return undefined
  const suggestion = typeof r.suggestion === 'string' ? tidy(r.suggestion) : ''
  return {
    practice: typeof r.practice === 'string' && ids.has(r.practice) ? r.practice : '',
    note,
    // A rewrite the editor would refuse is not offered.
    suggestion: suggestion.length >= length.min && suggestion.length <= length.max && !check?.(suggestion) ? suggestion : undefined,
  }
}

/**
 * Asks the AI to check the goal and the audience against the built-in checklist (`src/quality/brief.ts`): one small call, and none when both texts are empty.
 * Returns what the AI found, with the key the review stands for. Throws when the service can't answer.
 */
export async function reviewBrief(activity: Pick<Activity, 'method' | 'goal' | 'audienceDescription' | 'audienceSelection'>): Promise<BriefReview | null> {
  if (!activity.goal.trim() && !activity.audienceDescription.trim()) return null
  const prompt = [reviewMethodLine(activity), `Project market: ${PROJECT_MARKET} (it applies when the audience names no country).`, `Research goal: ${activity.goal.trim() || '(empty)'}`, `Audience profile: ${activity.audienceDescription.trim() || '(empty)'}`].join('\n')
  let raw = await askJson<{ goal?: unknown; audience?: unknown }>(SYSTEM, [{ role: 'user', parts: [{ text: prompt }] }] as Content[], false, 'light', { slug: 'brief-review' })
  // A goal rewrite that would not hold up (out of range, or flagged again by the checklist's own patterns) is asked for once more, told why.
  const proposed = (raw.goal as { suggestion?: unknown } | null)?.suggestion
  const why = typeof proposed === 'string' && activity.goal.trim() ? rejectGoalRewrite(tidy(proposed)) : null
  if (why) raw = await askJson<{ goal?: unknown; audience?: unknown }>(SYSTEM, [{ role: 'user', parts: [{ text: `${prompt}\nYour rewrite of the goal was not accepted because ${why}. Rewrite it so it is accepted and meets every item, and answer again in full.` }] }] as Content[], false, 'light', { slug: 'brief-review' })
  return {
    key: briefKey(activity),
    goal: activity.goal.trim() ? clean(raw.goal, practiceIds(GOAL_PRACTICES), GOAL_LENGTH, rejectGoalRewrite) : undefined,
    // A profile chosen from the project's is not reviewed here.
    audience: activity.audienceDescription.trim() && !activity.audienceSelection ? clean(raw.audience, practiceIds(AUDIENCE_PRACTICES), AUDIENCE_LENGTH) : undefined,
  }
}

/** The prompt text, for the prompt registry (src/ai/promptRegistry.ts). */
export { SYSTEM as BRIEF_SYSTEM }
