import type { Content } from '@google/genai'
import { inferBackground } from '../background'
import type { Activity } from '../types'
import { askJson } from './askJson'
import { backgroundWriteMessage } from './writeBackground'

/**
 * Review study checks the background context the AI moderator reads (Tamy, 2026-12-04: "review the background context description to ensure it's following the best practices and is
 * up to date with the information available currently. If not, recommending improvements and updates. However if it was AI who wrote it, I expect it to already follow best practices").
 * The prompt `background-review` reads it against the same practices `background-context-write` writes by (the decision, what to listen and probe for, what a useful answer is, terms,
 * known facts, tone and care, what to avoid) and against the study as it is now, and reports the one most important thing to change with the whole text rewritten. The text below is the
 * code's fallback copy; the prompt is managed in Braintrust.
 */
export const BACKGROUND_REVIEW_TEMPLATE = `You review the background context a market researcher wrote for the AI moderator of their one-to-one research interviews. The moderator reads it before every interview, alongside the research goal, the audience profile, the learning objectives and the questions, which it already has.
Good background context gives the moderator what it doesn't have, in short specific lines: the business decision the findings feed; what to listen for and probe on; what a useful answer contains and when to ask for an example; brand, product, competitor and category terms; what the documents already establish, so it is not asked again; the tone and care this audience needs; and what to avoid (leading or suggesting answers, assuming a problem, pitching the product, several questions at once).
Check the background context against that, and against the study as it is now. Report the single most important problem, or null when it is fine (do not praise; report one at most). Problems, most important first:
1. Out of date: it contradicts the current goal, audience, objectives, questions or documents (another product, market, audience or topic), or misses something they now add that the moderator needs.
2. It would make the moderator lead, pitch, assume a problem or ask several questions at once.
3. It only restates the goal, audience or objectives, so it adds nothing.
4. A key element is missing for this study (most often the decision, what to probe on, or the terms).
5. It is vague, or too long for a moderator to keep in mind (over about 1,500 characters).
Reply with JSON only: {"note": string | null, "suggestion": string | null}.
- "note": one sentence that LEADS WITH A VERB (Update, Add, Remove, Replace …), says what is wrong and why it matters for the interviews, quoting the exact words where there are some.
- "suggestion": the whole background context rewritten so the problem is fixed and every practice above is met, in short labelled lines, plain sentences, no markdown, at most 1,200 characters. Keep every fact the researcher gave that is still true and invent none (no numbers, brands or names that are not in the study); write a decision you can't know as an assumption ending with "(assumed, confirm)". Write in the study's language. Use null when a rewrite would need facts you don't have.`

/** The background the AI wrote (`writeBackground`) and nobody edited: it follows the practices already, so it is not reviewed (the rules' stand-in, written when no model answered, is). */
export const aiWroteBackground = (a: Pick<Activity, 'inferred' | 'backgroundContext' | 'goal' | 'audienceDescription' | 'method' | 'learningObjectives'>) =>
  !!a.inferred?.includes('background') && !!a.backgroundContext?.trim() && a.backgroundContext !== inferBackground(a)

/** Whether Review study looks at the background context: an AI interview's, when there is some and the AI didn't write it. */
export const reviewsBackground = (a: Activity) => a.method === 'ai-interview' && !!a.backgroundContext?.trim() && !aiWroteBackground(a)

export interface BackgroundNote {
  note: string
  suggestion?: string
}

/** What the prompt is sent: the study as it is now (as the writer reads it) and the background context. */
export const backgroundReviewMessage = (a: Activity): string => `${backgroundWriteMessage(a)}\nBackground context: ${a.backgroundContext!.trim()}`

/** The last answer per study state: the review runs again only when the background or the study changed. */
const answers = new Map<string, BackgroundNote | null>()

/** Reviews the background context. Null when there is nothing to change, it is not reviewed (`reviewsBackground`), or no model answered. Never throws. */
export async function reviewBackground(a: Activity): Promise<BackgroundNote | null> {
  if (!reviewsBackground(a)) return null
  const text = backgroundReviewMessage(a)
  if (answers.has(text)) return answers.get(text)!
  try {
    const raw = await askJson<{ note?: unknown; suggestion?: unknown }>(BACKGROUND_REVIEW_TEMPLATE, [{ role: 'user', parts: [{ text }] }] as Content[], false, 'writing', { slug: 'background-review', vars: { study: text } })
    const note = typeof raw.note === 'string' ? raw.note.trim() : ''
    const suggestion = typeof raw.suggestion === 'string' ? raw.suggestion.trim() : ''
    const result = note ? { note, ...(suggestion.length >= 80 && suggestion.length <= 2000 && suggestion !== a.backgroundContext!.trim() ? { suggestion } : {}) } : null
    answers.set(text, result)
    return result
  } catch {
    return null
  }
}
