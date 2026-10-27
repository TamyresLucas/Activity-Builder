import type { Content } from '@google/genai'
import { askJson } from './askJson'
import { MECHANICAL_RULE, isMechanical } from './notes'
import { PROJECT_MARKET } from '../options'
import { AUDIENCE_LENGTH, AUDIENCE_PRACTICES, GOAL_LENGTH, GOAL_PRACTICES, briefKey, checklistText, reviewMethodLine, type BriefNote } from '../quality/brief'
import type { Activity, BriefReview } from '../types'

const SYSTEM = `You review the research goal and the audience profile of a market research study against the checklist below, and only against it: do not use outside sources, do not search, do not apply other standards.
${checklistText()}

For the goal and for the audience, report only the single most important unmet item of its checklist, or null when every item is met (do not praise; do not report more than one). Reply with JSON only: {"goal": {"practice": "G3", "note": string, "suggestion": string | null} | null, "audience": {"practice": "A1", "note": string, "suggestion": string | null} | null}.
- "practice": the id of the unmet item.
- "note": one sentence that LEADS WITH A VERB (Name, State, Narrow, Reword …), says what is missing or wrong and why it matters for the study, quoting the exact words where there are some.
- "suggestion": the whole text rewritten so the item is met, in the researcher's language, keeping every fact they gave and inventing none (no numbers, brands, places or names). A goal is ${GOAL_LENGTH.min} to ${GOAL_LENGTH.max} characters, an audience ${AUDIENCE_LENGTH.min} to ${AUDIENCE_LENGTH.max}. Use null when a rewrite would need facts you do not have.
Only review a text that is given; use null for one that is empty.
${MECHANICAL_RULE}`

const practiceIds = (list: { id: string }[]) => new Set(list.map((p) => p.id))

function clean(raw: unknown, ids: Set<string>, length: { min: number; max: number }): BriefNote | undefined {
  if (typeof raw !== 'object' || raw === null) return undefined
  const r = raw as { practice?: unknown; note?: unknown; suggestion?: unknown }
  const note = typeof r.note === 'string' ? r.note.trim() : ''
  // Spelling and grammar are the spellcheck's.
  if (!note || isMechanical(note)) return undefined
  const suggestion = typeof r.suggestion === 'string' ? r.suggestion.trim() : ''
  return {
    practice: typeof r.practice === 'string' && ids.has(r.practice) ? r.practice : '',
    note,
    // A rewrite the editor would refuse is not offered.
    suggestion: suggestion.length >= length.min && suggestion.length <= length.max ? suggestion : undefined,
  }
}

/**
 * Asks the AI to check the goal and the audience against the built-in checklist (`src/quality/brief.ts`): one small call, and none when both texts are empty.
 * Returns what the AI found, with the key the review stands for. Throws when the service can't answer.
 */
export async function reviewBrief(activity: Pick<Activity, 'method' | 'goal' | 'audienceDescription' | 'audienceSelection'>): Promise<BriefReview | null> {
  if (!activity.goal.trim() && !activity.audienceDescription.trim()) return null
  const prompt = [reviewMethodLine(activity), `Project market: ${PROJECT_MARKET} (it applies when the audience names no country).`, `Research goal: ${activity.goal.trim() || '(empty)'}`, `Audience profile: ${activity.audienceDescription.trim() || '(empty)'}`].join('\n')
  const raw = await askJson<{ goal?: unknown; audience?: unknown }>(SYSTEM, [{ role: 'user', parts: [{ text: prompt }] }] as Content[])
  return {
    key: briefKey(activity),
    goal: activity.goal.trim() ? clean(raw.goal, practiceIds(GOAL_PRACTICES), GOAL_LENGTH) : undefined,
    // A profile chosen from the project's is not reviewed here.
    audience: activity.audienceDescription.trim() && !activity.audienceSelection ? clean(raw.audience, practiceIds(AUDIENCE_PRACTICES), AUDIENCE_LENGTH) : undefined,
  }
}
