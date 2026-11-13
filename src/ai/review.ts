import { backgroundLine } from '../background'
import type { Content } from '@google/genai'
import { askJson } from './askJson'
import { MECHANICAL_RULE, SPAN_RULE, TITLE_RULE, cleanTitle, isMechanical, spanOf } from './notes'
import { METHODS, isKindAvailable, questionError } from '../methods'
import { researchTypeLine } from '../researchTypes'
import { coverageKey } from './wording'
import { tidy } from '../suggestionText'
import { MAX_FOLLOW_UPS, QUESTION_KIND_LABELS, MAX_QUESTION_LENGTH, RESEARCH_METHOD_LABELS, objectivesOf, type Activity, type QuestionKind } from '../types'

export interface Recommendation {
  text: string
  kind: QuestionKind
  options?: string[]
  label?: string
  /** Briefing for the AI moderator. */
  context?: string
  followUps?: number
  /** The learning objective that is not addressed yet that this question is for: every recommendation is rooted in one. */
  objectiveId?: string
  /** Why it is recommended: names the objective and how the question connects to it. */
  note?: string
}

/** The learning objectives no question addresses yet: those the AI's reading of the questions found uncovered while it stands, otherwise those no question is linked to. Recommended questions are for these. */
export function unaddressedObjectives(activity: Pick<Activity, 'goal' | 'learningObjectives' | 'questions' | 'coverageReview'>) {
  const objectives = objectivesOf(activity)
  const review = activity.coverageReview
  if (review && review.key === coverageKey(activity)) return objectives.filter((o) => review.gaps.some((g) => g.objectiveId === o.id))
  return objectives.filter((o) => !activity.questions.some((q) => q.objectiveId === o.id))
}

export interface QualityIssue {
  /** 1-based question number. */
  number: number
  /** The first words of the question's text as the AI echoed them: the check that the number points at the question the note is about. */
  question?: string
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

export const reviewSystemFor = (method: string, maxRecommendations: number, kinds: string) => `You are a senior market research methodologist reviewing a draft ${method} research study.
Using the research goal and audience profile, return two things:
1. "issues": questions that are valid but weak by market research best practice, such as assumptions about the respondent, vague or ambiguous terms, or answer options that overlap or leave out an obvious choice. Do not report leading or loaded wording, double-barrelled questions, vague time words, unexplained abbreviations, a missing "none of these" option, or rating scales whose ends are not named: other checks already find those. Give each the "number" of the question exactly as listed (the first question is 1) and "question": its first five words copied exactly as given, so the note can be matched to it. Give each a short, specific "note" (one sentence) worded as a market research best-practice recommendation to the researcher that leads with a verb (Avoid, Replace, Name, Use …), names the exact words and says why, and, when you can, a "suggestion": the question reworded with the same meaning (the researcher decides whether to use it). Skip questions whose type is not available in this method (they are handled separately). Return at most 4, only real problems. An empty list is fine.
2. "recommendations": the questions that are missing. Every recommendation is rooted in a learning objective: you are given the learning objectives that no question addresses yet, and you recommend one question for each of them (at most ${maxRecommendations}), never a question about anything else, and none when that list is empty. Each has "objective" (the number of that objective in the list), "note" (one sentence that names the learning objective that is not addressed yet and says how the question connects to it, for example "The objective ‘Identify what keeps them subscribed’ is not addressed yet; this question connects to it directly."; do not describe or repeat the question), "text" (grammatically correct, no typos or stray spaces, plain words this audience uses, neutral, at most 200 characters, following market research best practice for respondent engagement), a "kind" (one of: ${kinds}), "options" for choice or ranking kinds, a short internal "label" (2 to 4 words), "context" (a briefing for the AI moderator that is generic enough for any follow-up yet names what to listen for in the answer, tied to the research goal, and says to probe when the answer lacks it; never a script) and "followUps" (0 to ${MAX_FOLLOW_UPS}). None may duplicate an existing question.
${MECHANICAL_RULE}
For each issue, ${TITLE_RULE}
For each issue, ${SPAN_RULE}
Reply with JSON only: {"issues": [{"number": number, "question": string, "note": string, "title": string, "quote": string | null, "replacement": string | null, "suggestion": string}], "recommendations": [{"objective": number, "note": string, "text": string, "kind": string, "options": string[], "label": string, "context": string, "followUps": number}]}`

const system = (activity: Activity) => reviewSystemFor(RESEARCH_METHOD_LABELS[activity.method], activity.questions.length < 3 ? 6 : 3, METHODS[activity.method].kinds.join(', '))


const serialize = (a: Activity) =>
  [
    `Research goal: ${a.goal}`,
    ...(researchTypeLine(a.researchType) ? [researchTypeLine(a.researchType)] : []),
    `Audience profile: ${a.audienceDescription}`,
    ...backgroundLine(a),
    'Learning objectives:',
    ...objectivesOf(a).map((o, i) => `${i + 1}. ${o.text}`),
    `Learning objectives no question addresses yet: ${unaddressedObjectives(a).map((o) => objectivesOf(a).indexOf(o) + 1).join(', ') || 'none'}`,
    'Questions:',
    ...a.questions.map((q, i) => `${i + 1}. [${q.kind}${isKindAvailable(a.method, q.kind) ? '' : ', NOT AVAILABLE in this method'}] ${q.text.trim() || '(no text yet: do not report on it)'}${q.options.length ? ` (options: ${q.options.join(' | ')})` : ''}`),
  ].join('\n')

/** Asks the AI for quality issues and missing questions. Throws when the service can't be reached. */
/** A suggested wording that carries answer options ("(options: A | B)"): applying it would write them into the question's text, so it is dropped (live test, 2026-11-13). */
const LISTS_OPTIONS = /\(options?:|\s\|\s/i

export async function reviewActivity(activity: Activity): Promise<Review> {
  const raw = await askJson<{ issues?: QualityIssue[]; recommendations?: Recommendation[] }>(system(activity), [
    { role: 'user', parts: [{ text: serialize(activity) }] },
  ] as Content[], true, 'writing', { slug: 'chat-quality-review', vars: { method: RESEARCH_METHOD_LABELS[activity.method], max_recommendations: activity.questions.length < 3 ? 6 : 3, kinds: METHODS[activity.method].kinds.join(', ') } })
  const kinds = METHODS[activity.method].kinds
  const words = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N} ]+/gu, ' ').split(/\s+/).filter(Boolean).slice(0, 5).join(' ')
  // The number is checked against the words the AI echoed for the question: a model that counts from 0, or skips a question with no text, would put a note on the wrong card. A note whose number points at another question moves to the one that matches; one that matches none is dropped.
  const place = (i: QualityIssue): number | null => {
    const at = i.number - 1
    const echo = typeof i.question === 'string' ? words(i.question) : ''
    const quoted = typeof i.quote === 'string' && i.quote.trim() ? i.quote.trim() : ''
    const fits = (n: number) => !!activity.questions[n]?.text.trim() && (echo ? words(activity.questions[n].text).startsWith(echo) || echo.startsWith(words(activity.questions[n].text)) : !quoted || activity.questions[n].text.includes(quoted))
    if (fits(at) && (echo || quoted)) return at
    const moved = echo ? activity.questions.findIndex((q) => q.text.trim() && words(q.text).startsWith(echo)) : -1
    return moved >= 0 ? moved : null
  }
  const open = unaddressedObjectives(activity)
  const seen = new Set<string>()
  return {
    issues: (raw.issues ?? [])
      .filter((i) => typeof i.note === 'string' && i.note.trim() && !isMechanical(i.note))
      .flatMap((i) => {
        const at = place(i)
        return at === null ? [] : [{ ...i, number: at + 1 }]
      })
      .filter((i) => isKindAvailable(activity.method, activity.questions[i.number - 1].kind))
      .slice(0, 4)
      .map((i) => ({ number: i.number, note: i.note.trim(), title: cleanTitle(i.title), ...spanOf(i.quote, i.replacement, activity.questions[i.number - 1].text), suggestion: typeof i.suggestion === 'string' && i.suggestion.trim() && !LISTS_OPTIONS.test(i.suggestion) ? i.suggestion.trim() : undefined })),
    // Rooted in the learning objectives: one question for each objective that is not addressed yet, and none for anything else.
    recommendations: (raw.recommendations ?? []).flatMap((r) => {
      const all = objectivesOf(activity)
      const picked = all[Math.round(Number((r as { objective?: unknown }).objective)) - 1]
      const text = typeof r.text === 'string' ? tidy(r.text) : ''
      if (!picked || !open.some((o) => o.id === picked.id) || !text || text.length > MAX_QUESTION_LENGTH || seen.has(picked.id)) return []
      seen.add(picked.id)
      const note = typeof r.note === 'string' && r.note.trim() && !isMechanical(r.note) ? tidy(r.note) : `The objective ‘${picked.text.replace(/[.]+$/, '')}’ is not addressed yet; this question connects to it directly.`
      return [
        {
          text,
          kind: kinds.includes(r.kind) ? r.kind : kinds[0],
          options: Array.isArray(r.options) ? r.options.filter((o) => typeof o === 'string').map(tidy) : undefined,
          label: typeof r.label === 'string' ? r.label.trim() : undefined,
          context: typeof r.context === 'string' ? tidy(r.context) : undefined,
          followUps: typeof r.followUps === 'number' ? Math.max(0, Math.min(MAX_FOLLOW_UPS, Math.round(r.followUps))) : undefined,
          objectiveId: picked.id,
          note,
        },
      ]
    }).slice(0, 6),
  }
}

export const kindLabel = (activity: Activity, kind: QuestionKind) => METHODS[activity.method].labels[kind] ?? QUESTION_KIND_LABELS[kind]

/** What the chat's quality review depends on: the brief and every question as respondents and the moderator get it. Unchanged, its reading still stands. */
export const chatReviewKey = (a: Activity) =>
  JSON.stringify([a.method, a.goal.trim(), a.audienceDescription.trim(), (a.learningObjectives ?? []).map((o) => o.text), a.questions.map((q) => [q.text, q.kind, q.options, q.aiContext, q.followUps, q.objectiveId ?? null])])
