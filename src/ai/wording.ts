import { backgroundLine } from '../background'
import type { Content } from '@google/genai'
import { askJson } from './askJson'
import { MECHANICAL_RULE, TITLE_RULE, cleanTitle, isMechanical } from './notes'
import { missingWelcomeAll, welcomeFacts } from '../quality/welcome'
import { readObjectives } from './intake'
import { FIELD_MAX, tidy, usable } from '../suggestionText'
import { SPOKEN_WORDS, readingHints } from '../quality/rules/local'
import { researchTypeLine } from '../researchTypes'
import { QUESTION_KIND_LABELS, objectivesOf, type Activity, type CoverageReview, type LearningObjective, type MessageReview, type Question } from '../types'

/** What the AI found in a question: wording that is confusing or badly written, and whether it asks the same thing as an earlier question (nothing is applied without the researcher). */
export interface WordingReview {
  /** A note about the question text, with a clearer rewording when the AI can give one. */
  text?: { note: string; title?: string; quote?: string; replacement?: string; suggestion?: string; kind: 'confusing' | 'engagement' }
  /** Notes about answer options: `index` is 0-based, `option` the option text the note is about. */
  options: { index: number; option: string; note: string; title?: string; quote?: string; replacement?: string; suggestion?: string; kind: 'confusing' | 'engagement' }[]
  /** The earlier question this one repeats: its id, its wording when the AI read it (the finding stands while that is unchanged), and why. */
  repeatOf?: { id: string; key: string; note: string; combined?: string }
  /** The Context for AI is too generic to guide probing, a script, or silent about what a good answer holds; with a rewritten context. */
  context?: { note: string; suggestion?: string }
  /** Set only when the question seems to address neither the research goal nor the audience profile. */
  scope?: { note: string }
  /** The question has no single focus to name: what it mixes, and the question rewritten with one focus. */
  focus?: { note: string; suggestion?: string }
  /** A later question that builds on a topic an earlier one may already have drawn out (not a repeat): the earlier question (its wording at the time stands for the finding), the shared topic, and the question reworded to invite new detail. */
  topicOverlap?: { id: string; key: string; note: string; suggestion?: string }
}

const MAX_OPTION_NOTES = 3

/** Identifies the wording being reviewed: a review is reused until the question text or an option changes. */
export const wordingKey = (q: Pick<Question, 'text' | 'options' | 'kind'>) => JSON.stringify([q.kind, q.text.trim(), q.kind === 'open-end' ? [] : q.options.map((o) => o.trim())])

const RULES_HEAD = `You are a senior market research methodologist. You review the wording respondents will read or hear in an AI-moderated research study, given its research goal and audience profile.
1. Flag wording that is confusing or badly written: ambiguous or vague terms (including answer options that do not say who or what they are, like "Ours" or "A competitor"), jargon or abbreviations respondents may not know, a question that is hard to answer as written, or answer options that are unclear, do not read as parallel choices, or overlap in meaning (for example "Cost" and "Price": recommend merging them into one or rephrasing so each is distinct, whichever fits). Do not flag style preferences, and do not flag things that are fine. Do not comment on length, leading wording, double-barrelled questions, vague time words, unexplained abbreviations, a missing "None of these" option, unnamed rating scale ends, blank or duplicate options, overlapping ranges, or "Other, please specify" (other checks handle those). Set "kind" to "confusing" for these.
2. Otherwise, when the question text or an answer option is clear but a rewrite would clearly suit this research goal and this audience profile better and follow market research best practice for respondent engagement (plain conversational language the audience actually uses, concrete and specific rather than abstract, neutral, relevant to the goal; for options, the choices this audience really has), recommend it. Only when your version is clearly better: leave good wording alone, and never change the meaning. Set "kind" to "engagement" for these. Give at most one note for the question text.
For each note give a short "note" worded as a market research best-practice recommendation to the researcher, not as a statement of fault: one sentence in plain words that LEADS WITH A VERB (Avoid, Replace, Name, Use, Ask …), names the exact words in quotes and says why (for example: "Replace ‘Ours’ with the brand name so respondents know what it refers to." or "Ask about the weekly shop in your audience's words: ‘What made you start ordering meal kits?’"), and a "suggestion": the full reworded text, same meaning, ready to use.
3. Scope: decide whether the question addresses the research goal and/or serves the audience profile (it asks about what the goal wants to learn, or about the audience's behaviour or background in a way that helps answer it, including screening and warm-up questions that set the context). A question that serves one of the study's learning objectives, when they are listed, addresses the goal. Only if it clearly addresses NEITHER, set "scope" to {"note": one very short sentence, based on the learning objectives when they are given, on why the question is out of scope for this study (for example "None of the learning objectives is about football."); the question will be recommended for removal}. Standard demographic and screening questions (age, gender, income, education, employment, household, where they live, language) are always in scope: give them no scope note, whatever the goal. Questions that address the goal or the audience get no scope note: do not praise them. Be conservative: when unsure, or when the research goal is not given, set "scope" to null.
4. Context for AI (only when a "Context for AI" is given): it briefs the AI moderator, who decides the follow-up questions. It can only describe a goal, or what the researcher wants to learn: it cannot say what not to probe. A good one states a narrow, specific goal for this question's own focus (the labels, locations or reasons the researcher wants to learn about), so the follow-ups stay on that and do not drift into topics that other questions in the study cover, and it tells the moderator to probe when the answer does not meet that goal. Flag it only when it is too broad or generic to keep the follow-ups on this question's focus ("Understand why", "Get their opinion"), reads as a fixed script or list of questions to ask, describes a topic that another question in the study covers, or says nothing about what a good answer holds. Do NOT judge its length. When it is already good, set "context" to null. Otherwise give a "note" that LEADS WITH A VERB and a "suggestion": a rewritten Context for AI that states a narrow goal for this question's own focus, for example "Learn which labels or locations on the page made the main action hard to find; if the answer is vague, probe for what they were looking for."`
/** The repeat rule: the one judgement the batched review leaves to its own call, because it is the one most likely to be missed when questions share a prompt. */
const RULE_REPEAT = `5. If you are given earlier questions, say whether this question asks for essentially the same information as one of them, even when the wording, type or options differ (for example "What is the main reason you subscribed?" and "Which of these matter most to you?" both ask what drives the decision). Then set "repeats" to {"number": the earlier question's number, "note": one short sentence on what both ask, stated plainly as a fact}. Questions that only share a topic but ask for different things are NOT repeats.`
const RULES_TAIL = `${MECHANICAL_RULE}
Every "suggestion" and "replacement" is shown to the researcher to apply as it is, so it must be grammatically correct, free of typos and stray spaces, follow best practice for respondent engagement and stay within the field's character limit (question text up to 4,000 characters and about 200 or fewer is best, an answer option up to 250, a Context for AI up to 2,000): count the characters and shorten rather than go over.
For the question text and for each option note, ${TITLE_RULE}
For the question text and for each option note also give "quote": the exact words (copied character for character, at most 8 words) of that text or option that the note is about, and "replacement": those words rewritten as the note recommends, ready to put in their place (not the whole text). Give both or neither: use null for both when the note is about the text as a whole.`
const RULES = `${RULES_HEAD}
${RULE_REPEAT}
${RULES_TAIL}`
/** Guardrails against repetitive interviews that are judged with the wording of each question (the batch only; the one-question prompt kept for the comparison has neither). */
const RULE_FOCUS = `5. One job per question: say whether the question has one clear focus, so that its answers are about one thing. Only when the question mixes unrelated asks or has no focus that can be named in one line, set "focus" to {"note": one sentence that LEADS WITH A VERB (Focus, Narrow, State …) saying what the question tries to cover at once and why the answers will blur, "suggestion": the question rewritten so it asks about one thing only, the focus that matters most for the research goal, in the same language, grammatically correct, with the same type of answer and ready to use (for example "What made the main action hard to find?")}. Do not flag a question for being short or open, and do not flag a question only for putting two asks in one sentence, which another check handles. Otherwise set "focus" to null.`
const RULE_READ = `7. Length, reading level and skip logic: when a REVIEW question carries a "Hint" saying it is too long to read aloud, reads above the level respondents answer best at, or uses skip logic wording, give a "text" note of kind "engagement" whose "suggestion" is the question rewritten to fix exactly that, with the same meaning and ONE question (do not split it): at most ${SPOKEN_WORDS} words, short plain words and sentences at about grade 8, grammatically correct, and with no condition on an earlier answer (for example "Tell me about a time you…" for "If you answered yes, tell us why"). Without a hint, do not comment on length, reading level or skip logic.`
const RULE_TASK = `6. Observation tasks (only for a question of type Screen recording): the task is about what the respondent does. When its text or its Context for AI asks for opinions or evaluation (what they think of the page, how clear or well laid out it is, whether they like it), recommend keeping the task on what they do and moving the opinion questions to the questions that follow: give it as the "text" note, with a "suggestion" that rewrites the task to be only about what the respondent does, and as the "context" note when the Context for AI asks for the opinions. Otherwise do not comment on it.`
const BATCH_RULES = `${RULES_HEAD}\n${RULE_FOCUS}\n${RULE_TASK}\n${RULE_READ}\n${RULES_TAIL}`

/** The one-question prompt used before batching, kept for the opt-in comparison against the batched path. */
const SINGLE_SYSTEM = `${RULES}
Reply with JSON only: {"text": {"note": string, "title": string, "quote": string | null, "replacement": string | null, "suggestion": string, "kind": "confusing" | "engagement"} | null, "options": [{"number": number, "note": string, "title": string, "quote": string | null, "replacement": string | null, "suggestion": string, "kind": "confusing" | "engagement"}], "repeats": {"number": number, "note": string} | null, "scope": {"note": string} | null, "context": {"note": string, "suggestion": string} | null}
"number" in "options" is the 1-based position of the option. Use null for "text" and "repeats" and an empty list when there is nothing to report. Return at most ${MAX_OPTION_NOTES} option notes.`

const REVIEW_SHAPE = '{"number": number, "text": {"note": string, "title": string, "quote": string | null, "replacement": string | null, "suggestion": string, "kind": "confusing" | "engagement"} | null, "options": [{"number": number, "note": string, "title": string, "quote": string | null, "replacement": string | null, "suggestion": string, "kind": "confusing" | "engagement"}], "scope": {"note": string} | null, "context": {"note": string, "suggestion": string} | null, "focus": {"note": string, "suggestion": string} | null}'

/** The whole study comes in one request: the rules are the same for every marked question, only the framing and the reply shape change. Repeated questions are asked for separately (`REPEATS_SYSTEM`). */
const SYSTEM = `${BATCH_RULES}
You are given the whole study at once. Review each question marked "REVIEW" separately, applying the rules above to that question alone. The other questions are context only.
Reply with JSON only: {"reviews": [${REVIEW_SHAPE}]} with exactly one item for every marked question, where the first "number" is the question's number in the list. Every marked question must have its item: when there is nothing to report, send the item with "text", "scope", "context" and "focus" null and "options" empty. Never leave a marked question out. In "options", "number" is the 1-based position of the option. Return at most ${MAX_OPTION_NOTES} option notes per question.`

/** Finding repeated questions across the whole study, on its own: as one of several judgements per question in a batch it was often missed. Also the later questions that only build on a topic an earlier one may already have drawn out. */
const REPEATS_SYSTEM = `You are a senior market research methodologist. You are given every question of an AI-moderated research study in order, and the numbers of the questions to check.
For each question to check, say whether it asks for essentially the same information as one of the questions before it, even when the wording, type or options differ (for example "What is the main reason you subscribed?" and "Which of these matter most to you?" both ask what drives the decision). Questions that only share a topic but ask for different things are NOT repeats. A question can repeat only an earlier one. When learning objectives are listed, questions that serve the same objective are the likeliest to overlap.
Second, for each question to check that is not a repeat but builds on, or covers, a topic that an earlier question may already have drawn out (so the respondent may already have said it), list it under "topics": the question's number, the number of that earlier question, a short "note" on the shared topic stated plainly as a fact, and a "suggestion": the question reworded so it invites new detail beyond what the respondent has already shared, with the same meaning, ready to use. Do not list a question that is a repeat, and do not list one just because the questions are about the same study.
Reply with JSON only: {"repeats": [{"number": the number of the question you checked, "of": the number of the earlier question it repeats, "note": one short sentence on what both ask, stated plainly as a fact, "combined": the one question that would replace both, in plain words the audience uses, grammatically correct and ready to use}], "topics": [{"number": number, "of": number, "note": string, "suggestion": string}]} with an empty list for each when there are none.`

/** Turns the AI's JSON into a review, keeping only well-formed notes about options and earlier questions that exist. */
export function normalizeWording(raw: unknown, question: Pick<Question, 'options'> & { text?: string }, earlier: Pick<Question, 'id' | 'text' | 'options' | 'kind'>[] = []): WordingReview {
  const r = (raw ?? {}) as {
    text?: { note?: unknown; title?: unknown; quote?: unknown; replacement?: unknown; suggestion?: unknown; kind?: unknown } | null
    options?: { number?: unknown; note?: unknown; title?: unknown; quote?: unknown; replacement?: unknown; suggestion?: unknown; kind?: unknown }[]
    repeats?: { number?: unknown; note?: unknown } | null
    scope?: { note?: unknown } | null
    context?: { note?: unknown; suggestion?: unknown } | null
    focus?: { note?: unknown; suggestion?: unknown } | null
  }
  const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : undefined)
  // The words a note sits on: kept only when they are exactly in the text and a replacement for just those words came with them (otherwise the note stays a card).
  const spanOf = (quote: unknown, replacement: unknown, text: string | undefined) => {
    const q = str(quote)
    const r = typeof replacement === 'string' ? replacement.trim() : undefined
    return q && r !== undefined && r !== q && text?.includes(q) ? { quote: q, replacement: r } : {}
  }
  const kindOf = (v: unknown) => (v === 'engagement' ? 'engagement' : 'confusing') as 'confusing' | 'engagement'
  // A note about spelling or grammar is the spellcheck's, not a recommendation.
  const note = isMechanical(str(r.text?.note)) ? undefined : str(r.text?.note)
  const options = (Array.isArray(r.options) ? r.options : []).flatMap((o) => {
    const n = typeof o.number === 'number' ? Math.round(o.number) : NaN
    const text = str(o.note)
    // A blank option is already reported by its own check; the AI has nothing to add about it.
    if (!text || isMechanical(text) || !Number.isInteger(n) || n < 1 || n > question.options.length || !question.options[n - 1].trim()) return []
    return [{ index: n - 1, option: question.options[n - 1], note: text, title: cleanTitle(o.title), ...spanOf(o.quote, o.replacement, question.options[n - 1]), suggestion: str(o.suggestion), kind: kindOf(o.kind) }]
  })
  const n = typeof r.repeats?.number === 'number' ? Math.round(r.repeats.number) : NaN
  const target = Number.isInteger(n) ? earlier[n - 1] : undefined
  const repeatNote = str(r.repeats?.note)
  return {
    text: note ? { note, title: cleanTitle(r.text?.title), ...spanOf(r.text?.quote, r.text?.replacement, question.text), suggestion: str(r.text?.suggestion), kind: kindOf(r.text?.kind) } : undefined,
    options: options.slice(0, MAX_OPTION_NOTES),
    repeatOf: target && repeatNote ? { id: target.id, key: wordingKey(target), note: repeatNote } : undefined,
    scope: str(r.scope?.note) ? { note: str(r.scope?.note)! } : undefined,
    context: str(r.context?.note) ? { note: str(r.context?.note)!, suggestion: str(r.context?.suggestion) } : undefined,
    focus: str(r.focus?.note) && !isMechanical(str(r.focus?.note)) ? { note: str(r.focus?.note)!, suggestion: str(r.focus?.suggestion) } : undefined,
  }
}

const describe = (q: Question, i?: number) => {
  const head = `${i === undefined ? '' : `${i + 1}. `}[${QUESTION_KIND_LABELS[q.kind]}] ${q.text}`
  return q.kind !== 'open-end' && q.options.length ? `${head} (options: ${q.options.join(' | ')})` : head
}

/** The review of one question on its own, as before batching: one request per question. Not used by the app; the opt-in comparison runs it against `reviewWordingBatch`. */
export async function reviewWording(context: { goal: string; audience: string; welcome?: string; later?: Question[]; probing?: { aiContext: string; followUps: number } }, question: Question, earlier: Question[] = []): Promise<WordingReview> {
  const choice = question.kind !== 'open-end' && question.options.length > 0
  const parts = [`Research goal: ${context.goal || '(not given)'}`, `Audience profile: ${context.audience || '(not given)'}`]
  if (context.welcome) parts.push(`Welcome message shown first: ${context.welcome}`)
  if (earlier.length) parts.push('Earlier questions:', ...earlier.map((q, i) => describe(q, i)))
  if (context.later?.length) parts.push('Questions that come later (context only):', ...context.later.map((q) => describe(q)))
  parts.push('', 'Review this question:', `Question type: ${QUESTION_KIND_LABELS[question.kind]}`, `Question: ${question.text}`)
  if (choice) parts.push('Answer options:', ...question.options.map((o, i) => `${i + 1}. ${o}`))
  if (context.probing) parts.push(`Context for AI (the moderator may ask up to ${context.probing.followUps} follow-up questions): ${context.probing.aiContext || '(empty)'}`)
  const raw = await askJson<unknown>(SINGLE_SYSTEM, [{ role: 'user', parts: [{ text: parts.join('\n') }] }] as Content[], true, 'writing')
  return normalizeWording(raw, question, earlier)
}

/** A question to review in a batch: its position in the study, and its probing setup where the Context for AI is reviewed. */
export interface WordingItem {
  index: number
  probing?: { aiContext: string; followUps: number }
}

/** The longest question text, option or Context for AI sent to the AI: longer ones are cut in the prompt only, never in the activity. */
export const MAX_PROMPT_TEXT = 1000
const clip = (t: string) => (t.length > MAX_PROMPT_TEXT ? `${t.slice(0, MAX_PROMPT_TEXT)}…` : t)

/** The note on a question line that says which learning objective it serves (none when it is not linked or no objectives are listed). */
const serves = (q: Question, objectives: LearningObjective[] = []) => {
  const n = q.objectiveId ? objectives.findIndex((o) => o.id === q.objectiveId) + 1 : 0
  return n ? ` [serves objective ${n}]` : objectives.length ? ' [serves no objective yet]' : ''
}

/** The whole study as the AI reads it: every question in order, those to review marked and given their options and Context for AI; the others are context. */
export function wordingPrompt(context: { goal: string; audience: string; welcome?: string; objectives?: LearningObjective[]; spoken?: boolean; english?: boolean; researchType?: string }, questions: Question[], items: WordingItem[], others: Map<number, NonNullable<WordingItem['probing']>> = new Map()): string {
  const marked = new Map(items.map((i) => [i.index, i]))
  const parts = [`Research goal: ${context.goal || '(not given)'}`, `Audience profile: ${context.audience || '(not given)'}`]
  if (researchTypeLine(context.researchType)) parts.push(researchTypeLine(context.researchType))
  if (context.objectives?.length) parts.push('Learning objectives (in the order the interview covers them):', ...context.objectives.map((o, i) => `${i + 1}. ${clip(o.text)}`))
  if (context.welcome) parts.push(`Welcome message shown first: ${context.welcome}`)
  parts.push('Questions in the study, in order:')
  questions.forEach((full, i) => {
    const q = { ...full, text: clip(full.text), options: full.options.map(clip) }
    const item = marked.get(i)
    // The other questions are context, with the Context for AI they probe by, so a briefing that covers another question's topic can be seen.
    if (!item) return void parts.push(`${others.get(i) ? `${describe(q, i)} [Context for AI: ${clip(others.get(i)!.aiContext) || '(empty)'}]` : describe(q, i)}${serves(full, context.objectives)}`)
    parts.push(`${i + 1}. REVIEW [${QUESTION_KIND_LABELS[q.kind]}] ${q.text}${serves(full, context.objectives)}`)
    const hints = readingHints(full.text, !!context.spoken, context.english ?? true)
    if (hints.length) parts.push(`   Hint: ${hints.join('; ')}.`)
    if (q.kind !== 'open-end' && q.options.length > 0) parts.push('   Answer options:', ...q.options.map((o, n) => `   ${n + 1}. ${o}`))
    if (item.probing) parts.push(`   Context for AI (the moderator may ask up to ${item.probing.followUps} follow-up questions): ${clip(item.probing.aiContext) || '(empty)'}`)
  })
  return parts.join('\n')
}

/**
 * Asks the AI, in one request, whether the wording of the given questions is confusing or badly written, and whether each repeats an earlier question.
 * Returns the reviews by question index; a question the reply has no well-formed item for is left out (the caller decides what to do with it). Throws when the service can't answer.
 */
export async function reviewWordingBatch(context: { goal: string; audience: string; welcome?: string; objectives?: LearningObjective[]; spoken?: boolean; english?: boolean; researchType?: string }, questions: Question[], items: WordingItem[], others?: Map<number, NonNullable<WordingItem['probing']>>): Promise<Map<number, WordingReview>> {
  const raw = await askJson<unknown>(SYSTEM, [{ role: 'user', parts: [{ text: wordingPrompt(context, questions, items, others) }] }] as Content[], true, 'writing', { slug: 'wording-review' })
  const list = (raw as { reviews?: unknown } | null)?.reviews
  const out = new Map<number, WordingReview>()
  // A reply with no list is as unusable as one that is not JSON (a cut-off or confused answer): the caller splits the batch.
  if (!Array.isArray(list)) throw new SyntaxError('no reviews in the reply')
  const asked = new Set(items.map((i) => i.index))
  for (const entry of list as ({ number?: unknown } | null)[]) {
    const n = entry && typeof entry === 'object' && typeof entry.number === 'number' ? Math.round(entry.number) - 1 : NaN
    // An item counts only for a question that was asked about, and only the first one for it.
    if (!asked.has(n) || out.has(n)) continue
    out.set(n, normalizeWording(entry, questions[n], questions.slice(0, n)))
  }
  return out
}

/** What the repeats call found: the repeated questions, and the ones that only share a topic with an earlier question. */
export interface RepeatFindings {
  repeats: Map<number, NonNullable<WordingReview['repeatOf']>>
  topics: Map<number, NonNullable<WordingReview['topicOverlap']>>
}

/** The repeats and same-topic questions among the given questions (by index), each pointing to the earlier question. Throws when the service can't answer or the reply can't be read. */
export async function reviewRepeats(questions: Question[], indexes: number[], objectives: LearningObjective[] = []): Promise<RepeatFindings> {
  const asked = new Set(indexes.filter((i) => i > 0))
  const out: RepeatFindings = { repeats: new Map(), topics: new Map() }
  const parts = [...(objectives.length ? ['Learning objectives (in the order the interview covers them):', ...objectives.map((o, i) => `${i + 1}. ${clip(o.text)}`)] : []), 'Questions in the study, in order:', ...questions.map((full, i) => `${describe({ ...full, text: clip(full.text), options: full.options.map(clip) }, i)}${serves(full, objectives)}`), '', `Questions to check: ${[...asked].map((i) => i + 1).join(', ')}`]
  const raw = await askJson<unknown>(REPEATS_SYSTEM, [{ role: 'user', parts: [{ text: parts.join('\n') }] }] as Content[], true, 'writing', { slug: 'repeated-questions' })
  const body = raw as { repeats?: unknown; topics?: unknown } | null
  if (!Array.isArray(body?.repeats)) throw new SyntaxError('no repeats in the reply')
  type Entry = { number?: unknown; of?: unknown; note?: unknown; suggestion?: unknown } | null
  const read = (entry: Entry) => {
    const n = entry && typeof entry.number === 'number' ? Math.round(entry.number) - 1 : NaN
    const of = entry && typeof entry.of === 'number' ? Math.round(entry.of) - 1 : NaN
    const note = typeof entry?.note === 'string' ? entry.note.trim() : ''
    // Only a question that was asked about, only an earlier question that exists, and a note to show.
    return asked.has(n) && of >= 0 && of < n && note ? { n, of, note, suggestion: typeof entry?.suggestion === 'string' && entry.suggestion.trim() ? entry.suggestion.trim() : undefined } : null
  }
  for (const entry of body.repeats as Entry[]) {
    const r = read(entry)
    const combined = typeof (entry as { combined?: unknown } | null)?.combined === 'string' ? usable('text', (entry as { combined: string }).combined) : undefined
    if (r && !out.repeats.has(r.n)) out.repeats.set(r.n, { id: questions[r.of].id, key: wordingKey(questions[r.of]), note: r.note, ...(combined && combined.length >= 20 ? { combined } : {}) })
  }
  // A missing "topics" list is the model leaving it out: nothing to show, not an unreadable reply. A question that is a repeat is not also a same-topic question.
  for (const entry of (Array.isArray(body?.topics) ? body.topics : []) as Entry[]) {
    const r = read(entry)
    if (r && !out.repeats.has(r.n) && !out.topics.has(r.n)) out.topics.set(r.n, { id: questions[r.of].id, key: wordingKey(questions[r.of]), note: r.note, suggestion: r.suggestion })
  }
  return out
}

/** What the coverage review was made for: the objectives and the wording of every question. */
// v3: the reading also recommends questions to combine (v2) and objectives to split (v3), so a reading made before that is made again.
export const coverageKey = (a: Pick<Activity, 'learningObjectives' | 'questions'>) => JSON.stringify(['v3', objectivesOf(a).map((o) => o.text.trim()), a.questions.map(wordingKey)])

const COVERAGE_SYSTEM = `You are a senior market research methodologist. You check an AI-moderated research study against its learning objectives: what the study sets out to learn. You are given the objectives and every question in order.
For each learning objective, say whether the questions, taken together, cover it: it is covered when at least one question asks for what the objective sets out to learn, in whatever words and whatever the question is linked to (a link is only a hint). A question that touches the topic without asking for what the objective needs does not cover it. Be conservative: when unsure, say it is covered.
Second, look for objectives with more questions than they need: when two questions that serve the same objective ask for essentially the same information, or one is a natural part of the other, and a single question would still give the objective what it needs, recommend combining them. An objective with many questions (four or more) is the likeliest to have such a pair. Do not recommend combining questions that ask for different things, and give at most one pair for each objective.
Third, look for a learning objective that bundles several objectives into one line (typed together without being broken into lines, so it reads as one very long objective, for example three things to learn joined by commas, "and" or semicolons): recommend splitting it into separate learning objectives, each one sentence that starts with a verb, with the same meaning, adding and dropping nothing. A single objective that mentions several things but has one aim is not bundled.
Fourth, judge how each learning objective is written, as market research design practice asks (the researcher may have edited them): one specific thing to learn, starting with a verb such as understand, identify, compare, measure or explore; it states what to learn, not a method, a question to ask, a decision to make or a solution to test; it is about the audience's behaviour, needs, attitudes or experience and can be answered by research; it is not vague ("know more about customers"), not too broad to be covered by a few questions, not leading or presupposing an answer, and it serves the research goal. Only when an objective clearly falls short of this, give a "wording" item: the objective's number, a "note" of one sentence that LEADS WITH A VERB (Narrow, Name, Start with …) and says what to improve and why, and a "suggestion": the objective rewritten with the same intent, one sentence starting with a verb, grammatically correct, free of typos and stray spaces, at most 200 characters. Leave good objectives alone: an empty "wording" list is normal.
Fifth, for every question marked "serves no objective yet", say which learning objective it serves: the one whose topic it asks about. When it serves none, because it is outside what the study sets out to learn, give "objective": null and a "note": one very short sentence, based on the learning objectives, on why it is out of scope (for example "None of the learning objectives is about football."; do not describe the question). It is then left unlinked and flagged for removal. A standard demographic or screening question (age, gender, income, education, employment, household, where they live, language) is in scope whatever the objectives: give "objective": null and NO note for it, so it is left unlinked and not flagged. A question marked as serving an objective is not part of this.
Reply with JSON only: {"coverage": [{"objective": the objective's number, "covered": true | false, "questions": the numbers of the questions that cover it, "note": only when it is not covered, one sentence that explains why this question is recommended: it names the learning objective that is not addressed yet and says how the recommended question connects to it; start with the objective, do not say that no question asks about the topic, and do not describe or repeat the question itself, for example "The objective ‘Identify what keeps them subscribed’ is not addressed yet; this question connects to it directly.", "question": only when it is not covered, one question that would cover it, in plain words the audience uses, ready to use}], "combine": [{"objective": the objective's number, "questions": the numbers of the two questions to combine, "note": one sentence that LEADS WITH A VERB (Combine, Merge …) saying only what the two ask in common (do not add that one question is enough: the button says it), "question": the one question that replaces them, in plain words the audience uses, ready to use}], "split": [{"objective": the objective's number, "objectives": the separate learning objectives it should become, "note": one sentence that explains why: that the line holds several things to learn, so it reads as one very long objective}] and "wording": [{"objective": the objective's number, "note": string, "suggestion": string}], "assign": [{"question": the question's number, "objective": the objective's number or null, "note": string (only when the objective is null)}] with exactly one coverage item for every objective, an empty "combine" list when there is nothing to combine, an empty "split" list when there is nothing to split an empty "wording" list when every objective is well written and one "assign" item for each question marked "serves no objective yet" (an empty list when there is none).`

/**
 * Asks the AI whether the questions cover every learning objective, and which objective has no question (a topic the study never asks about). One call for the whole study.
 * Returns the gaps with the key of what it read. Throws when the service can't answer or the reply can't be read.
 */
export async function reviewCoverage(activity: Pick<Activity, 'goal' | 'learningObjectives' | 'questions'> & Partial<Pick<Activity, 'audienceDescription'>>): Promise<CoverageReview> {
  const objectives = objectivesOf(activity)
  const parts = [
    `Research goal: ${activity.goal || '(not given)'}`,
    // Demographic questions are judged against the audience profile (Tamy, 2026-11-17).
    `Audience profile: ${activity.audienceDescription?.trim() || '(not given)'}`,
    'Learning objectives:',
    ...objectives.map((o, i) => `${i + 1}. ${clip(o.text)}`),
    'Questions in the study, in order:',
    ...activity.questions.map((full, i) => `${describe({ ...full, text: clip(full.text), options: full.options.map(clip) }, i)}${serves(full, objectives)}`),
  ]
  const raw = await askJson<unknown>(COVERAGE_SYSTEM, [{ role: 'user', parts: [{ text: parts.join('\n') }] }] as Content[], true, 'writing', { slug: 'objective-coverage' })
  const list = (raw as { coverage?: unknown } | null)?.coverage
  if (!Array.isArray(list)) throw new SyntaxError('no coverage in the reply')
  const gaps: CoverageReview['gaps'] = []
  for (const entry of list as ({ objective?: unknown; covered?: unknown; note?: unknown; question?: unknown } | null)[]) {
    const n = entry && typeof entry.objective === 'number' ? Math.round(entry.objective) - 1 : NaN
    if (!entry || entry.covered !== false || !objectives[n] || gaps.some((g) => g.objectiveId === objectives[n].id)) continue
    const note = typeof entry.note === 'string' && entry.note.trim() ? entry.note.trim() : `The objective “${objectives[n].text.replace(/[.]+$/, '')}” is not addressed yet; this question is recommended to cover it.`
    gaps.push({ objectiveId: objectives[n].id, note, ...(typeof entry.question === 'string' && entry.question.trim() ? { question: entry.question.trim() } : {}) })
  }
  // A missing "combine" list is the model leaving it out: nothing to recommend, not an unreadable reply.
  const combine: NonNullable<CoverageReview['combine']> = []
  for (const entry of (Array.isArray((raw as { combine?: unknown }).combine) ? (raw as { combine: unknown[] }).combine : []) as ({ objective?: unknown; questions?: unknown; note?: unknown; question?: unknown } | null)[]) {
    const n = entry && typeof entry.objective === 'number' ? Math.round(entry.objective) - 1 : NaN
    const pair = Array.isArray(entry?.questions) ? entry.questions.filter((x): x is number => typeof x === 'number').map((x) => Math.round(x) - 1) : []
    const [first, second] = [...new Set(pair)].sort((a, b) => a - b)
    if (!entry || !objectives[n] || pair.length !== 2 || first === second || !activity.questions[first] || !activity.questions[second] || combine.some((c) => c.objectiveId === objectives[n].id)) continue
    const note = typeof entry.note === 'string' && entry.note.trim() ? entry.note.trim() : `Combine Questions ${first + 1} and ${second + 1}: one question is enough for this objective.`
    combine.push({ objectiveId: objectives[n].id, questionIds: [activity.questions[first].id, activity.questions[second].id], note, ...(typeof entry.question === 'string' && entry.question.trim() ? { question: entry.question.trim() } : {}) })
  }
  // A missing "split" list is the model leaving it out: nothing to split. Each part is a sentence that fits an objective; a split needs at least two of them.
  const split: NonNullable<CoverageReview['split']> = []
  for (const entry of (Array.isArray((raw as { split?: unknown }).split) ? (raw as { split: unknown[] }).split : []) as ({ objective?: unknown; objectives?: unknown; note?: unknown } | null)[]) {
    const n = entry && typeof entry.objective === 'number' ? Math.round(entry.objective) - 1 : NaN
    const parts = readObjectives(entry?.objectives).objectives
    if (!objectives[n] || parts.length < 2 || split.some((s) => s.objectiveId === objectives[n].id)) continue
    split.push({ objectiveId: objectives[n].id, parts, ...(typeof entry?.note === 'string' && entry.note.trim() ? { note: entry.note.trim() } : {}) })
  }
  // A missing "wording" list is the model leaving it out: nothing to improve. A rewrite must be a clean objective that fits, different from what was written.
  const wording: NonNullable<CoverageReview['wording']> = []
  for (const entry of (Array.isArray((raw as { wording?: unknown }).wording) ? (raw as { wording: unknown[] }).wording : []) as ({ objective?: unknown; note?: unknown; suggestion?: unknown } | null)[]) {
    const n = entry && typeof entry.objective === 'number' ? Math.round(entry.objective) - 1 : NaN
    const suggestion = usable('objective', typeof entry?.suggestion === 'string' ? entry.suggestion : undefined)
    const note = typeof entry?.note === 'string' && entry.note.trim() && !isMechanical(entry.note) ? tidy(entry.note) : undefined
    if (!objectives[n] || !suggestion || !note || suggestion === objectives[n].text.trim() || wording.some((w) => w.objectiveId === objectives[n].id)) continue
    wording.push({ objectiveId: objectives[n].id, note, suggestion })
  }
  // Only a question that served no objective is assigned (a link the researcher chose is never changed), to an objective of the list or to none.
  const assignments: NonNullable<CoverageReview['assignments']> = []
  for (const entry of (Array.isArray((raw as { assign?: unknown }).assign) ? (raw as { assign: unknown[] }).assign : []) as ({ question?: unknown; objective?: unknown; note?: unknown } | null)[]) {
    const qn = entry && typeof entry.question === 'number' ? Math.round(entry.question) - 1 : NaN
    const question = activity.questions[qn]
    if (!question || !question.text.trim() || question.objectiveId || assignments.some((a) => a.questionId === question.id)) continue
    const on = typeof entry?.objective === 'number' ? Math.round(entry.objective) - 1 : NaN
    const why = typeof entry?.note === 'string' && entry.note.trim() && !isMechanical(entry.note) ? tidy(entry.note) : undefined
    assignments.push({ questionId: question.id, objectiveId: objectives[on]?.id ?? null, ...(!objectives[on] && why ? { note: why } : {}) })
  }
  return { key: coverageKey(activity), gaps, combine, split, wording, assignments }
}

/** Identifies what the message review was made for: the four texts and the goal and audience they should suit. */
export const messagesKey = (a: Activity) =>
  JSON.stringify([a.method, a.goal.trim(), a.audienceDescription.trim(), a.welcomeTitle ?? '', a.welcome ?? '', a.goodbyeTitle ?? '', a.goodbye ?? '', a.questions.map((q) => q.text.trim()), missingWelcomeAll(a).map((m) => m.id), welcomeFacts(a)])

const MESSAGES_SYSTEM = `You are a senior market research methodologist. You review the welcome and goodbye messages (a short header and a paragraph each) of an AI-moderated research study, given its research goal and audience profile.
The welcome follows this order, in short, plain sentences: what the study is about, that an AI moderator asks the questions and that they answer out loud and may get follow-up questions, and how long it takes ("It takes up to N minutes"); then the line "Before you start:" followed by the instructions respondents must follow, each on its own line starting with "• " as a short imperative (Find a quiet, private place where you can talk freely. / Don't take part while driving. / Allow your microphone and camera when your browser asks (only the microphone when the study records audio only). / Use a stable internet connection.); then that taking part is voluntary, that their answers stay confidential and that it is recorded. These bullet lines are the only formatting a welcome may have, and every rewrite of a welcome keeps them (adding any that are missing) and keeps them as bullets.
If "Missing from the welcome" is given, the welcome must also cover those: set "welcome" to the current text reworked so it keeps its voice and adds each basic in a sentence at most and each instruction as a bullet under "Before you start:", using ONLY the facts provided (never invent company names, contact details, incentives, retention periods or numbers; if a fact is not provided, phrase it generally, for example "your answers are kept confidential and used only for this research"). The note then names what you added. Otherwise use the questions in the study to judge what the messages should say (the topic, how long it feels, what is asked) and recommend a rewrite of the header or paragraph only when it would clearly suit this research goal and this audience profile better and follow market research best practice for respondent engagement: a warm, plain, conversational tone the audience uses; a welcome that says what the study is about and why their view matters, without leading them or revealing the research goal in a way that biases answers; a goodbye that thanks them and says what happens next. Headers stay short (about 8 words or fewer) in sentence case. Every suggestion is read by respondents as it is: it must be grammatically correct, free of typos and stray spaces, and within the character limit (a welcome you write 900 characters, or up to 2,000 when the researcher's own welcome is already longer, goodbye paragraph 800, headers 100: count them and shorten rather than go over). A rewrite also corrects the typos and grammar slips in the text it replaces. Never leave a placeholder such as [brand] or {product} in a rewrite: when it needs a real name you do not have, reword so no name is needed (for example "this study" or "the meal kit service", taken from the research goal). Keep the other fixed details the text already has, never change the meaning, and leave good wording alone.
For each recommendation give a short "note" worded as a recommendation to the researcher that LEADS WITH A VERB (Use, Welcome, Thank, Name …), names the exact words in quotes and says why, and a "suggestion": the full reworded text ready to use.
${MECHANICAL_RULE}
For each recommendation, ${TITLE_RULE}
Reply with JSON only: {"welcomeTitle": {"note": string, "title": string, "suggestion": string} | null, "welcome": {"note": string, "title": string, "suggestion": string} | null, "goodbyeTitle": {"note": string, "title": string, "suggestion": string} | null, "goodbye": {"note": string, "title": string, "suggestion": string} | null}`

const FIELDS = ['welcomeTitle', 'welcome', 'goodbyeTitle', 'goodbye'] as const

/** Turns the AI's JSON into the recommendations for the welcome and goodbye messages, dropping malformed ones and suggestions identical to the text. */
export function normalizeMessages(raw: unknown, activity: Activity): MessageReview {
  const r = (raw ?? {}) as Record<string, { note?: unknown; title?: unknown; suggestion?: unknown } | null | undefined>
  const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : undefined)
  const out: MessageReview = { key: messagesKey(activity) }
  for (const f of FIELDS) {
    const note = str(r[f]?.note)
    // Clean (no stray spaces) and within the field's character limit, or not offered.
    const suggestion = usable(f, str(r[f]?.suggestion))
    if (note && !isMechanical(note) && suggestion !== (activity[f] ?? '').trim()) out[f] = { note, title: cleanTitle(r[f]?.title), suggestion }
  }
  return out
}

/** Asks the AI how the welcome and goodbye messages could better suit the research goal and audience. Throws when the service can't answer. */
export async function reviewMessages(activity: Activity): Promise<MessageReview> {
  const parts = [
    `Research goal: ${activity.goal || '(not given)'}`,
    `Audience profile: ${activity.audienceDescription || '(not given)'}`,
    ...backgroundLine(activity),
    `Welcome header: ${activity.welcomeTitle ?? ''}`,
    `Welcome paragraph: ${activity.welcome ?? ''}`,
    `Goodbye header: ${activity.goodbyeTitle ?? ''}`,
    `Goodbye paragraph: ${activity.goodbye ?? ''}`,
    // The messages should fit what respondents will actually be asked.
    `Facts you may use: about ${welcomeFacts(activity).minutes} minutes, ${welcomeFacts(activity).questions} questions${welcomeFacts(activity).aiModerator ? ', moderated by an AI' : ''}${welcomeFacts(activity).recorded ? `, ${welcomeFacts(activity).video ? 'audio and video' : 'audio'} is recorded` : ''}.`,
    ...(missingWelcomeAll(activity).length ? [`Missing from the welcome: ${missingWelcomeAll(activity).map((m) => (m.mandatory ? `the instruction ${m.label} (a bullet under "Before you start:")` : m.label)).join('; ')}.`] : []),
    'Questions in the study, in order:',
    ...activity.questions.map((q, i) => describe(q, i)),
  ]
  const raw = await askJson<unknown>(MESSAGES_SYSTEM, [{ role: 'user', parts: [{ text: parts.join('\n') }] }] as Content[], false, 'writing', { slug: 'welcome-goodbye-review' })
  // A suggestion over its field's limit is asked again once, told by how much.
  const over = FIELDS.flatMap((f) => {
    const v = (raw as Record<string, { suggestion?: unknown } | null> | null)?.[f]?.suggestion
    return typeof v === 'string' && tidy(v).length > FIELD_MAX[f] ? [`${f} (${tidy(v).length} characters, the limit is ${FIELD_MAX[f]})`] : []
  })
  if (!over.length) return normalizeMessages(raw, activity)
  const again = await askJson<unknown>(MESSAGES_SYSTEM, [{ role: 'user', parts: [{ text: [...parts, `Your last answer was too long for: ${over.join('; ')}. Shorten those suggestions to fit, keep what matters most, and answer again in full.`].join('\n') }] }] as Content[], false, 'writing', { slug: 'welcome-goodbye-review' })
  return normalizeMessages(again, activity)
}

/** The prompt text, for the prompt registry (src/ai/promptRegistry.ts). */
export { SYSTEM as WORDING_BATCH_SYSTEM, SINGLE_SYSTEM as WORDING_SINGLE_SYSTEM, REPEATS_SYSTEM, COVERAGE_SYSTEM, MESSAGES_SYSTEM }
