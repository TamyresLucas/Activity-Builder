import type { Content } from '@google/genai'
import { askJson } from './askJson'
import { MECHANICAL_RULE, SPAN_RULE, TITLE_RULE, cleanTitle, isMechanical, spanOf } from './notes'
import { METHODS, isKindAvailable, questionError } from '../methods'
import { MAX_FOLLOW_UPS, QUESTION_KIND_LABELS, RESEARCH_METHOD_LABELS, type Activity, type QuestionKind } from '../types'

export interface Recommendation {
  text: string
  kind: QuestionKind
  options?: string[]
  label?: string
  /** Briefing for the AI moderator. */
  context?: string
  followUps?: number
}

export interface QualityIssue {
  /** 1-based question number. */
  number: number
  note: string
  /** The header of the note's card. */
  title?: string
  /** The exact words of the question's text the note is about, and what to write instead for just those words. */
  quote?: string
  replacement?: string
  /** Better wording for the question, offered to the researcher, never applied on its own. */
  suggestion?: string
}

export interface Review {
  recommendations: Recommendation[]
  issues: QualityIssue[]
}

/** Questions whose type the method doesn't offer. Computed locally: no AI needed. */
export const typeProblems = (activity: Activity) =>
  activity.questions
    .map((q, i) => ({ number: i + 1, text: q.text, kind: q.kind, message: questionError(activity.method, q.kind) }))
    .filter((p) => p.message)

const system = (activity: Activity) => {
  const kinds = METHODS[activity.method].kinds
  return `You are a senior market research methodologist reviewing a draft ${RESEARCH_METHOD_LABELS[activity.method]} research activity.
Using the research goal and audience profile, return two things:
1. "issues": questions that are valid but weak by market research best practice, such as assumptions about the respondent, vague or ambiguous terms, or answer options that overlap or leave out an obvious choice. Do not report leading or loaded wording, double-barrelled questions, vague time words, unexplained abbreviations, a missing "none of these" option, or rating scales whose ends are not named: other checks already find those. Give each a short, specific "note" (one sentence) worded as a market research best-practice recommendation to the researcher that leads with a verb (Avoid, Replace, Name, Use …), names the exact words and says why, and, when you can, a "suggestion": the question reworded with the same meaning (the researcher decides whether to use it). Skip questions whose type is not available in this method (they are handled separately). Return at most 4, only real problems. An empty list is fine.
2. "recommendations": questions that are missing and would help answer the research goal for this audience. Each has "text", a "kind" (one of: ${kinds.join(', ')}), "options" for choice or ranking kinds, a short internal "label" (2 to 4 words), "context" (a briefing for the AI moderator that is generic enough for any follow-up yet names what to listen for in the answer, tied to the research goal, and says to probe when the answer lacks it; never a script) and "followUps" (0 to ${MAX_FOLLOW_UPS}). Return at most ${activity.questions.length < 3 ? 6 : 3}, and none that duplicate an existing question.
${MECHANICAL_RULE}
For each issue, ${TITLE_RULE}
For each issue, ${SPAN_RULE}
Reply with JSON only: {"issues": [{"number": number, "note": string, "title": string, "quote": string | null, "replacement": string | null, "suggestion": string}], "recommendations": [{"text": string, "kind": string, "options": string[], "label": string, "context": string, "followUps": number}]}`
}

const serialize = (a: Activity) =>
  [
    `Research goal: ${a.goal}`,
    `Audience profile: ${a.audienceDescription}`,
    'Questions:',
    ...a.questions.map((q, i) => `${i + 1}. [${q.kind}${isKindAvailable(a.method, q.kind) ? '' : ', NOT AVAILABLE in this method'}] ${q.text}${q.options.length ? ` (options: ${q.options.join(' | ')})` : ''}`),
  ].join('\n')

/** Asks the AI for quality issues and missing questions. Throws when the service can't be reached. */
export async function reviewActivity(activity: Activity): Promise<Review> {
  const raw = await askJson<{ issues?: QualityIssue[]; recommendations?: Recommendation[] }>(system(activity), [
    { role: 'user', parts: [{ text: serialize(activity) }] },
  ] as Content[], true)
  const kinds = METHODS[activity.method].kinds
  return {
    issues: (raw.issues ?? [])
      .filter((i) => Number.isInteger(i.number) && i.number >= 1 && i.number <= activity.questions.length && typeof i.note === 'string' && i.note.trim() && !isMechanical(i.note))
      .filter((i) => isKindAvailable(activity.method, activity.questions[i.number - 1].kind))
      .slice(0, 4)
      .map((i) => ({ number: i.number, note: i.note.trim(), title: cleanTitle(i.title), ...spanOf(i.quote, i.replacement, activity.questions[i.number - 1].text), suggestion: typeof i.suggestion === 'string' && i.suggestion.trim() ? i.suggestion.trim() : undefined })),
    recommendations: (raw.recommendations ?? [])
      .filter((r) => typeof r.text === 'string' && r.text.trim())
      .map((r) => ({
        text: r.text.trim(),
        kind: kinds.includes(r.kind) ? r.kind : kinds[0],
        options: Array.isArray(r.options) ? r.options.filter((o) => typeof o === 'string') : undefined,
        label: typeof r.label === 'string' ? r.label.trim() : undefined,
        context: typeof r.context === 'string' ? r.context.trim() : undefined,
        followUps: typeof r.followUps === 'number' ? Math.max(0, Math.min(MAX_FOLLOW_UPS, Math.round(r.followUps))) : undefined,
      }))
      .slice(0, 6),
  }
}

export const kindLabel = (activity: Activity, kind: QuestionKind) => METHODS[activity.method].labels[kind] ?? QUESTION_KIND_LABELS[kind]
