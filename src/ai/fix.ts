import type { Content } from '@google/genai'
import { askJson } from './askJson'
import { welcomeFacts } from '../quality/welcome'
import type { Finding } from '../quality/types'
import { recommendedQuestion, writeObjectives } from './objectives'
import { rewordWritten, splitFor, splitWritten } from '../objectiveSplit'
import { coverageKey } from './wording'
import { FIELD_MAX, tidy } from '../suggestionText'
import { rejectGoalRewrite } from './brief'
import { AUDIENCE_LENGTH } from '../quality/brief'
import { contextFor } from '../intake/templates'
import { defaultScale } from '../intake/system'
import { missingWelcomeAll } from '../quality/welcome'
import { splitTwoQuestions } from '../quality/rules/local'
import { withoutOtherSpecify } from '../quality/rules/errors'
import { RECOMMENDED_MAX_MINUTES, estimateMinutes, hasFollowUps } from '../methods'
import { shortenByRules } from '../shorten'
import { researchTypeLine } from '../researchTypes'
import { goodbyeMessage, welcomeMessage, welcomeWithBasics } from '../messages'
import { MAX_CHOICES, MAX_OPTION_LENGTH, MAX_QUESTION_LENGTH, MIN_QUESTION_LENGTH, QUESTION_KIND_LABELS, objectivesOf, type Activity, type Question } from '../types'

/** What the AI writes when the researcher clicks Fix or Apply: the new value for the part of the activity the message is about. */
export type FixResult =
  | { kind: 'question-text'; questionId: string; value: string }
  | { kind: 'question-context'; questionId: string; value: string }
  | { kind: 'question-options'; questionId: string; value: string[] }
  /** An interview over 30 minutes shortened by lowering the probe depth of lower-priority questions (no question is removed). */
  | { kind: 'shorten-interview'; changes: { questionId: string; followUps: number }[] }
  /** An out-of-scope question the researcher chose to remove (`why`: the reason, when the AI chose it for an open-ended question over the limit). */
  | { kind: 'remove-question'; questionId: string; why?: string }
  /** An open-ended question over the limit made closed: its new type, wording and options, and why (Tamy, 2026-12-01). */
  | { kind: 'convert-question'; questionId: string; to: 'select-one' | 'select-multiple'; text: string; options: string[]; why?: string }
  | { kind: 'question-follow-ups'; questionId: string; value: number }
  /** A question that asks two things: the first keeps the question, the second becomes the next question. */
  | { kind: 'split-question'; questionId: string; first: string; second: string }
  /** The two ends of a rating scale. */
  | { kind: 'question-scale'; questionId: string; lowLabel: string; highLabel: string }
  /** Two questions that overlap: the later one is removed and the earlier one takes the merged wording (and options). */
  | { kind: 'merge-questions'; keepId: string; removeId: string; text: string; options?: string[] }
  /** The learning objectives (written when there are none, kept when there are) and, for each question in order, the number of the objective it serves (null when none does). */
  | { kind: 'objectives'; objectives: string[]; links: (number | null)[] }
  /** A question for a learning objective no question covers, added at the end and linked to it. */
  | { kind: 'add-question'; question: Question }
  | { kind: 'meta'; field: 'welcome' | 'welcomeTitle' | 'goodbye' | 'goodbyeTitle' | 'goal' | 'audienceDescription'; value: string }

/** The messages the AI is asked to resolve: each one's summary, what it says and what it suggests. */
const issuesOf = (findings: Finding[]) => findings.map((f, i) => `${i + 1}. ${[f.summary, f.headline, f.detail].filter(Boolean).join(' ')}`).join('\n')

const SYSTEM = `You are a senior market research methodologist and copy editor. The researcher clicked a button asking you to resolve the messages listed for one part of their study (a question, its answer options, its Context for AI, a welcome or goodbye message, or the research goal).
Rewrite that part so that EVERY listed message is resolved. Keep its meaning and the researcher's voice and language, make it suit the research goal and audience profile, and follow market research best practice for respondent engagement. The welcome follows this order, in short, plain sentences: what the study is about, that an AI moderator asks the questions and that they answer out loud and may get follow-up questions, and how long it takes ("It takes up to N minutes"); then the line "Before you start:" followed by the instructions respondents must follow, each on its own line starting with "• " as a short imperative (Find a quiet, private place where you can talk freely. / Don't take part while driving. / Allow your microphone and camera when your browser asks (only the microphone when the study records audio only). / Use a stable internet connection.); then that taking part is voluntary, that their answers stay confidential and that it is recorded. These bullet lines are the only formatting a welcome may have, and every rewrite of a welcome keeps them (adding any that are missing) and keeps them as bullets. Change only what the messages call for. Never invent facts: no company or brand names, contact details, incentives or numbers beyond the facts you are given (when a placeholder such as [brand] needs a real name you do not have, reword so no name is needed). Never leave a placeholder, an "Other, please specify" option or skip-logic wording ("if you answered yes…", "skip to…") in the text. Do not refer to other questions by number. What you write is read by respondents as it is: it must be grammatically correct, free of typos and stray spaces, and within the character limit of the part you are given (count the characters; shorten rather than go over).
Reply with JSON only, in the shape asked for below.`

const asText = (v: unknown) => (typeof v === 'string' && tidy(v) ? tidy(v) : undefined)

const normOption = (o: string) => o.trim().replace(/\s+/g, ' ').toLowerCase()

/**
 * Fixes that need no AI: a message that already carries the cleaned-up wording (a scripted lead-in), a ready rewrite of the research goal or the audience profile, or blank and repeated answer options
 * (drop them, when at least two remain; Fix tries the AI first and uses this as its fallback). Returns null when the AI is needed, or when the findings ask for more than one such change.
 */
export function localFix(activity: Activity, findings: Finding[]): FixResult | null {
  const [f0] = findings
  if (!f0) return null
  if (findings.every((f) => f.rule === 'ERR-5')) {
    const question = activity.questions.find((q) => q.id === f0.target)
    if (!question) return null
    // The combine note for repeated options only drops the repeats; the blank-option error drops the blanks too.
    const onlyRepeats = findings.every((f) => f.summary.startsWith('Combine Options'))
    const seen = new Set<string>()
    const kept = question.options.filter((o) => {
      const k = normOption(o)
      if (!k) return onlyRepeats
      if (seen.has(k)) return false
      seen.add(k)
      return true
    })
    return kept.length >= 2 && kept.length < question.options.length ? { kind: 'question-options', questionId: question.id, value: kept } : null
  }
  // "Other, please specify" on a closed question: its only fix is "None of the above" in its place (Tamy, 2026-11-06), or just dropped when the question already has a "None of…" option. When the blank-option error is in the same group, the blanks go too.
  if (findings.every((f) => f.rule === 'ERR-9' || f.rule === 'ERR-5') && findings.some((f) => f.rule === 'ERR-9')) {
    const question = activity.questions.find((q) => q.id === f0.target)
    if (!question || findings.some((f) => f.target !== f0.target)) return null
    const dropBlanks = findings.some((f) => f.rule === 'ERR-5')
    const value = withoutOtherSpecify(question.options).filter((o) => !dropBlanks || o.trim())
    return value.length >= 2 ? { kind: 'question-options', questionId: question.id, value } : null
  }
  const suggestion = f0.suggestion
  // A note on the research goal or the audience profile that came with its rewrite: that rewrite is applied as it is, with no second AI call.
  if (findings.length === 1 && f0.rule === 'QLT-BRIEF' && suggestion && (suggestion.field === 'goal' || suggestion.field === 'audience')) return { kind: 'meta', field: suggestion.field === 'goal' ? 'goal' : 'audienceDescription', value: String(suggestion.value) }
  if (findings.length !== 1 || !suggestion || f0.rule !== 'CNT-6') return null
  const value = String(suggestion.value).trim()
  if (suggestion.field === 'text') return activity.questions.some((q) => q.id === f0.target) && value.length >= MIN_QUESTION_LENGTH && value.length <= MAX_QUESTION_LENGTH ? { kind: 'question-text', questionId: f0.target, value } : null
  if (suggestion.field === 'welcome' || suggestion.field === 'goodbye' || suggestion.field === 'welcomeTitle' || suggestion.field === 'goodbyeTitle') return { kind: 'meta', field: suggestion.field, value }
  return null
}

/** A ready suggestion (the AI's own rewrite from the review, or a rule's) as the change it stands for. Null when the part it is about is gone or the value would not be accepted. */
function fromSuggestion(activity: Activity, f: Finding): FixResult | null {
  const s = f.suggestion
  if (!s) return null
  const question = activity.questions.find((q) => q.id === f.target)
  switch (s.field) {
    case 'welcome':
    case 'goodbye':
    case 'welcomeTitle':
    case 'goodbyeTitle':
      return { kind: 'meta', field: s.field, value: String(s.value) }
    case 'goal':
      return { kind: 'meta', field: 'goal', value: String(s.value) }
    case 'audience':
      return { kind: 'meta', field: 'audienceDescription', value: String(s.value) }
    case 'text': {
      const value = String(s.value).trim()
      return question && value.length >= MIN_QUESTION_LENGTH && value.length <= MAX_QUESTION_LENGTH ? { kind: 'question-text', questionId: question.id, value } : null
    }
    case 'context':
      return question ? { kind: 'question-context', questionId: question.id, value: String(s.value) } : null
    case 'followUps':
      return question ? { kind: 'question-follow-ups', questionId: question.id, value: Number(s.value) } : null
    case 'option':
      return question && s.index !== undefined && s.index < question.options.length ? { kind: 'question-options', questionId: question.id, value: question.options.map((o, i) => (i === s.index ? String(s.value) : o)) } : null
    default:
      return null
  }
}

/**
 * The fixes that are purely mechanical, tried first: the AI (or a rule) already worked out what to change when it wrote the message, so applying it is only carrying it out, and
 * there is nothing for an AI to improve. A ready suggestion, blank and repeated options, a lead-in to drop, a missing "None of these", the ends of a rating scale.
 * Null for everything where the AI writes better (a context, a split question, the welcome basics, a rewording): those ask the AI, and `fallbackFix` stands in only when no model can answer.
 */
export function fixByRules(activity: Activity, findings: Finding[]): FixResult | null {
  const [f0] = findings
  if (!f0) return null
  // The out-of-scope recommendation and the empty question's button both remove the question: nothing to ask the AI.
  if ((f0.rule === 'QLT-5' || f0.rule === 'ERR-2') && findings.every((f) => f.rule === f0.rule) && activity.questions.some((q) => q.id === f0.target)) return { kind: 'remove-question', questionId: f0.target }
  // A question that asks two, split where the second starts (the rules know where): no AI needed.
  if (f0.rule === 'QLT-L1' && findings.every((f) => f.rule === 'QLT-L1')) {
    const q = activity.questions.find((x) => x.id === f0.target)
    const parts = q && q.kind === 'open-end' ? splitTwoQuestions(q.text) : null
    if (q && parts && parts.every((p) => p.length >= MIN_QUESTION_LENGTH && p.length <= MAX_QUESTION_LENGTH)) return { kind: 'split-question', questionId: q.id, first: parts[0], second: parts[1] }
  }
  const local = localFix(activity, findings)
  if (local) return local
  const question = activity.questions.find((q) => q.id === f0.target)
  if (question && findings.every((f) => f.rule === 'QLT-L3')) {
    const filled = question.options.filter((o) => o.trim())
    return filled.length < MAX_CHOICES ? { kind: 'question-options', questionId: question.id, value: [...filled, 'None of these'] } : null
  }
  if (question && question.kind === 'rating' && findings.every((f) => f.rule === 'QLT-L4')) {
    const scale = defaultScale(question.text, question.rating.max)
    return scale.lowLabel && scale.highLabel ? { kind: 'question-scale', questionId: question.id, lowLabel: scale.lowLabel, highLabel: scale.highLabel } : null
  }
  if (findings.length === 1 && f0.suggestion) return fromSuggestion(activity, f0)
  return null
}
export const SHORTEN_SYSTEM = 'You are a senior market research methodologist. An AI-moderated interview is too long. Choose the lower-priority questions (the ones least needed for the learning objectives) and lower how many follow-up probes each may ask, so the interview gets closer to 30 minutes. Never remove a question and never raise a number. Reply with JSON only: {"changes": [{"number": the question\'s number, "followUps": its new number of probes, lower than now}]}'


/**
 * The probe depth to lower, when removing and combining questions is not enough (or there is nothing to remove or combine): the AI picks the lower-priority questions by the learning objectives,
 * and the rules then lower the last ones until the interview fits. When no model answers, the rules alone.
 */
export async function lowerProbesWithAI(activity: Activity): Promise<{ questionId: string; followUps: number }[]> {
  const objectives = objectivesOf(activity)
  const probing = activity.questions.flatMap((q, i) => (hasFollowUps(activity.method, q.kind) && q.followUps > 0 ? [`${i + 1}. ${q.text.slice(0, 120)} [probes: ${q.followUps}${q.objectiveId ? `, serves objective ${objectives.findIndex((o) => o.id === q.objectiveId) + 1}` : ''}]`] : []))
  const start = new Map<string, number>()
  if (probing.length) {
    try {
      const raw = await askJson<{ changes?: { number?: unknown; followUps?: unknown }[] }>(
        SHORTEN_SYSTEM,
        [{ role: 'user', parts: [{ text: [`Research goal: ${activity.goal}`, `Learning objectives: ${objectives.map((o, i) => `${i + 1}. ${o.text}`).join(' | ') || '(none)'}`, `Estimated time: ${estimateMinutes(activity)} minutes; the target is ${RECOMMENDED_MAX_MINUTES}.`, 'Questions with probes:', ...probing].join('\n') }] }] as Content[],
        true, 'light', { slug: 'shorten-interview' },
      )
      for (const c of raw.changes ?? []) {
        const q = typeof c.number === 'number' ? activity.questions[Math.round(c.number) - 1] : undefined
        if (q && hasFollowUps(activity.method, q.kind) && typeof c.followUps === 'number' && c.followUps >= 0 && c.followUps < q.followUps) start.set(q.id, Math.round(c.followUps))
      }
    } catch (err) {
      // No model answers: the rules alone lower the last questions.
      console.error(err)
    }
  }
  return shortenByRules(activity, start)
}

/** Resolves a message's findings: mechanical fixes by rules (see `fixByRules`), otherwise by asking the AI to rewrite the part of the activity they are about, with the rules' simpler version (`fallbackFix`) only if no model can answer. Returns null when the target isn't text the AI can rewrite or the answer doesn't hold up. Throws when the service can't answer and no rule can help. */
export async function fixWithAI(activity: Activity, findings: Finding[]): Promise<FixResult | null> {
  const ruled = fixByRules(activity, findings)
  if (ruled) return ruled
  try {
    return await askFix(activity, findings)
  } catch (err) {
    // No model can answer: a few messages still have a rule-based fix (the researcher then sees it applied, and can edit it).
    const byRules = fallbackFix(activity, findings)
    if (byRules) return byRules
    throw err
  }
}

/** Rewrites that need no AI, for when no model can answer: the default Context for AI, the standard welcome and goodbye wording, and a cleaned-up option list. Null for anything that takes understanding. */
export function fallbackFix(activity: Activity, findings: Finding[]): FixResult | null {
  const [f0] = findings
  if (!f0) return null
  if (f0.rule === 'QLT-4') {
    const changes = shortenByRules(activity)
    return changes.length ? { kind: 'shorten-interview', changes } : null
  }
  // The welcome message lacks some basics: the standard sentences for each, in the words of the study, added to the researcher's own text.
  if (f0.rule === 'QLT-WEL' && findings.length === 1) {
    const missing = missingWelcomeAll(activity)
    const value = welcomeWithBasics(activity, missing)
    if (value) return { kind: 'meta', field: 'welcome', value }
  }
  if (f0.target === 'welcome' || f0.target === 'goodbye') {
    const title = f0.part === 'title'
    const field = (f0.target === 'welcome' ? (title ? 'welcomeTitle' : 'welcome') : title ? 'goodbyeTitle' : 'goodbye') as 'welcome' | 'welcomeTitle' | 'goodbye' | 'goodbyeTitle'
    // The best-practice template, in the words of this study.
    const message = f0.target === 'welcome' ? welcomeMessage(activity) : goodbyeMessage(activity)
    const value = title ? message.title : message.body
    return { kind: 'meta', field, value }
  }
  const question = activity.questions.find((q) => q.id === f0.target)
  if (!question) return null
  // A question that asks two: split where the second question starts.
  if (question.kind === 'open-end' && findings.every((f) => f.rule === 'QLT-L1')) {
    const parts = splitTwoQuestions(question.text)
    if (parts && parts.every((p) => p.length >= MIN_QUESTION_LENGTH && p.length <= MAX_QUESTION_LENGTH)) return { kind: 'split-question', questionId: question.id, first: parts[0], second: parts[1] }
  }
  if (f0.fix === 'context') return { kind: 'question-context', questionId: question.id, value: contextFor(question.text, question.kind, activity.goal) }
  if (f0.fix === 'options') {
    const seen = new Set<string>()
    const kept = question.options.map((o) => o.trim().replace(/\s+/g, ' ')).filter((o) => {
      const k = o.toLowerCase()
      if (!o || seen.has(k)) return false
      seen.add(k)
      return true
    })
    return kept.length >= 2 && kept.length <= MAX_CHOICES ? { kind: 'question-options', questionId: question.id, value: kept } : null
  }
  return null
}

async function askFix(activity: Activity, findings: Finding[]): Promise<FixResult | null> {
  let f0 = findings[0]
  if (!f0) return null
  // Combining the questions of an objective is the same job as merging overlapping questions: the later one is merged into the earlier one, or the two are made distinct.
  if (f0.rule === 'QLT-OBJCOMBINE') {
    const pair = activity.coverageReview?.combine?.find((c) => c.objectiveId === f0.related)?.questionIds
    if (!pair) return null
    f0 = { ...f0, target: pair[1], related: pair[0] }
  }
  // An interview over the recommended length: the AI picks the lower-priority questions to probe less (the Shorten the interview button first removes and combines questions by rules, see `shorten.ts`).
  if (f0.rule === 'QLT-4') {
    const changes = await lowerProbesWithAI(activity)
    return changes.length ? { kind: 'shorten-interview', changes } : null
  }

  // A combine note is on both questions: whichever one it is applied from, the later question is merged into the earlier one.
  if (f0.related) {
    const here = activity.questions.findIndex((x) => x.id === f0.target)
    const there = activity.questions.findIndex((x) => x.id === f0.related)
    if (here >= 0 && there > here && (f0.rule === 'ERR-16' || f0.rule === 'QLT-MERGE')) f0 = { ...f0, target: f0.related, related: f0.target }
  }
  const base = [...(researchTypeLine(activity.researchType) ? [researchTypeLine(activity.researchType)] : []), `Research goal: ${activity.goal || '(not given)'}`, `Audience profile: ${activity.audienceDescription || '(not given)'}`, `Data collection mode: ${activity.method}`]
  const ask = async (lines: string[], shape: string) =>
    askJson<Record<string, unknown>>(`${SYSTEM}\n${shape}`, [{ role: 'user', parts: [{ text: [...base, ...lines, '', 'Messages to resolve:', issuesOf(findings)].join('\n') }] }] as Content[], true, 'writing', { slug: 'fix', vars: { shape } })

  // Several objectives on one line: it is split into separate objectives (no AI call: the parts are already known), and the questions that served it serve its first part.
  if (f0.rule === 'QLT-OBJSPLIT' && f0.related) {
    const o = objectivesOf(activity).find((x) => x.id === f0.related)
    const review = activity.coverageReview
    const split = o ? splitFor(activity, o, !!review && review.key === coverageKey(activity)) : null
    const written = split ? splitWritten(activity, split.objectiveId, split.parts) : null
    return written ? { kind: 'objectives', objectives: written.objectives, links: written.links } : null
  }

  // A learning objective the AI rewrote to follow research design practice: its rewrite goes in place of it, and the questions linked to it stay linked (no AI call: the rewrite is already known).
  if (f0.rule === 'QLT-OBJWORD' && f0.related && typeof f0.suggestion?.value === 'string') {
    const written = rewordWritten(activity, f0.related, f0.suggestion.value)
    return written ? { kind: 'objectives', objectives: written.objectives, links: written.links } : null
  }

  // A learning objective no question covers: the question the AI already recommended is added, linked to the objective (nothing more to ask the AI).
  if (f0.rule === 'QLT-OBJGAP' && f0.related) {
    const text = activity.coverageReview?.gaps.find((g) => g.objectiveId === f0.related)?.question?.trim()
    if (text && text.length >= MIN_QUESTION_LENGTH && text.length <= MAX_QUESTION_LENGTH) return { kind: 'add-question', question: recommendedQuestion(activity, text, f0.related) }
  }

  // Learning objectives: written from the goal and the questions when there are none, and every question linked to the objective it serves.
  if (f0.fix === 'objectives') {
    const written = await writeObjectives(activity, issuesOf(findings))
    return written ? { kind: 'objectives', objectives: written.objectives, links: written.links } : null
  }

  if (f0.target === 'goal') {
    const raw = await ask([`Questions: ${activity.questions.map((q) => q.text).filter(Boolean).join(' | ') || '(none yet)'}`, `Current goal: ${activity.goal || '(empty)'}`], 'Shape: {"text": the research goal, 150 to 500 characters (count them), one to three sentences, starting with a verb that says what to learn (understand, identify, measure, compare), saying why it matters, neutral (not set out to confirm anything), specific about the subject and angle, one aim, about what to learn and not the method}')
    const text = asText(raw.text)
    return text && !rejectGoalRewrite(text) ? { kind: 'meta', field: 'goal', value: text } : null
  }

  // The audience profile, rewritten to follow the note (a review step shows it on the Summary's card before Apply: Tamy, 2026-12-04).
  if (f0.target === 'audience') {
    const raw = await ask([`Current audience profile: ${activity.audienceDescription || '(empty)'}`], `Shape: {"text": the audience profile, ${AUDIENCE_LENGTH.min} to ${AUDIENCE_LENGTH.max} characters (count them), who to interview and who not, keeping every fact given and inventing no numbers, brands, places or names}`)
    const text = asText(raw.text)
    return text && text.length >= AUDIENCE_LENGTH.min && text.length <= AUDIENCE_LENGTH.max ? { kind: 'meta', field: 'audienceDescription', value: text } : null
  }

  if (f0.target === 'welcome' || f0.target === 'goodbye') {
    const title = f0.part === 'title'
    const field = (f0.target === 'welcome' ? (title ? 'welcomeTitle' : 'welcome') : title ? 'goodbyeTitle' : 'goodbye') as 'welcome' | 'welcomeTitle' | 'goodbye' | 'goodbyeTitle'
    const facts = welcomeFacts(activity)
    const lines = [
      `Part: the ${f0.target} message's ${title ? 'header' : 'paragraph'}`,
      `Current text: ${activity[field] ?? ''}`,
      `Facts you may use: about ${facts.minutes} minutes, ${facts.questions} questions${facts.aiModerator ? ', moderated by an AI' : ''}${facts.recorded ? `, ${facts.video ? 'audio and video' : 'audio'} is recorded` : ''}.`,
      `Questions in the study: ${activity.questions.map((q) => q.text).join(' | ')}`,
    ]
    const max = FIELD_MAX[field]
    const shape = title ? `Shape: {"text": the new header, 8 words or fewer and at most ${max} characters, sentence case}` : `Shape: {"text": the new paragraph, warm and short, at most ${max} characters, in the same language as the current text}`
    let text = asText((await ask(lines, shape)).text)
    // Over the limit: one more try, told by how much.
    if (text && text.length > max) text = asText((await ask([...lines, `Your last answer was ${text.length} characters and the limit is ${max}: shorten it to fit and keep what matters most.`], shape)).text)
    return text && text.length <= max ? { kind: 'meta', field, value: text } : null
  }

  const index = activity.questions.findIndex((q) => q.id === f0.target)
  const question = activity.questions[index]
  if (!question) return null
  const others = activity.questions.map((q, i) => (i === index ? '' : `${i + 1}. ${q.text}${q.options.length ? ` (options: ${q.options.join(' | ')})` : ''}`)).filter(Boolean).join('\n')
  const about = [`Question ${index + 1} of ${activity.questions.length}, type: ${QUESTION_KIND_LABELS[question.kind]}`, `Question text: ${question.text || '(empty)'}`, ...(question.options.length ? [`Answer options: ${question.options.map((o, i) => `${i + 1}. ${o || '(blank)'}`).join(' | ')}`] : []), `Context for AI: ${question.aiContext || '(empty)'}`, `Other questions (for context only):\n${others}`]

  // Overlapping questions: always combined (the one recommendation): the two become one question that gets both, in the earlier one's place, and this question is removed.
  const other = activity.questions.find((x) => x.id === f0.related)
  const otherIndex = other ? activity.questions.indexOf(other) : -1
  if (other && otherIndex >= 0) {
    const raw = await ask(
      [...about, `The overlapping question: Question ${otherIndex + 1} (${QUESTION_KIND_LABELS[other.kind]}): ${other.text}${other.options.length ? ` (options: ${other.options.join(' | ')})` : ''}`],
      `COMBINE them into one question that gets both: it replaces Question ${otherIndex + 1} and this question is removed. Shape: {"text": the combined question text (${MIN_QUESTION_LENGTH} to ${MAX_QUESTION_LENGTH} characters, grammatically correct, plain words this audience uses, neutral), "options": for a combined question that has answer options, the complete combined list (2 to ${MAX_CHOICES}, distinct, none blank), otherwise omit}`,
    )
    const text = asText(raw.text)
    if (!text || text.length < MIN_QUESTION_LENGTH || text.length > MAX_QUESTION_LENGTH) return null
    const merged = Array.isArray(raw.options) ? raw.options.filter((o): o is string => typeof o === 'string').map((o) => tidy(o)) : undefined
    const choice = other.kind !== 'open-end' && other.kind !== 'rating' && other.kind !== 'screen-recording' && other.options.length > 0
    if (choice && !merged) return null
    if (merged && !(merged.length >= 2 && merged.length <= MAX_CHOICES && merged.every((o) => o && o.length <= MAX_OPTION_LENGTH) && new Set(merged.map((o) => o.toLowerCase())).size === merged.length)) return null
    return { kind: 'merge-questions', keepId: other.id, removeId: question.id, text, options: choice ? merged : undefined }
  }

  // An open-ended question past the limit (QLT-11): the AI picks one concrete change, to make it closed (single or multiple choice, with its options) or to remove it when another
  // question already covers it, and says why (Tamy, 2026-12-01: "notes like this should clearly state if the action is to remove … or Convert to closed-end").
  if (f0.rule === 'QLT-11') {
    const raw = await ask(
      about,
      `Choose ONE change so the study has one open-ended question fewer: "convert" this question to a closed question (single or multiple choice) when its answers fit a short list, or "remove" it when another question already covers it. Shape: {"action": "convert" or "remove", "to": "select-one" or "select-multiple" (convert only), "text": the closed question's text (convert only, ${MIN_QUESTION_LENGTH} to ${MAX_QUESTION_LENGTH} characters, phrased for its type, with no answering instruction such as \"Select one\" or \"Choose all that apply\": the type shows that), "options": its answer options (convert only, 2 to ${MAX_CHOICES}, distinct, mutually exclusive, each up to ${MAX_OPTION_LENGTH} characters, no \"Other, please specify\"), "why": one short sentence on why this change fits this question}`,
    )
    const why = asText(raw.why)
    if (raw.action === 'remove') return { kind: 'remove-question', questionId: question.id, why }
    const text = asText(raw.text)
    const to = raw.to === 'select-multiple' ? 'select-multiple' : raw.to === 'select-one' ? 'select-one' : null
    const list = Array.isArray(raw.options) ? raw.options.filter((o): o is string => typeof o === 'string').map((o) => tidy(o)).filter(Boolean) : []
    const ok = to && text && text.length >= MIN_QUESTION_LENGTH && text.length <= MAX_QUESTION_LENGTH && list.length >= 2 && list.length <= MAX_CHOICES && list.every((o) => o.length <= MAX_OPTION_LENGTH) && new Set(list.map((o) => o.toLowerCase())).size === list.length
    return ok ? { kind: 'convert-question', questionId: question.id, to, text, options: list, why } : null
  }
  if (f0.fix === 'text') {
    const raw = await ask(about, `Shape: {"text": the new question text, ${MIN_QUESTION_LENGTH} to ${MAX_QUESTION_LENGTH} characters (about 200 or fewer is best), phrased for its type}`)
    const text = asText(raw.text)
    return text && text.length >= MIN_QUESTION_LENGTH && text.length <= MAX_QUESTION_LENGTH ? { kind: 'question-text', questionId: question.id, value: text } : null
  }
  if (f0.fix === 'context') {
    const raw = await ask(about, 'Shape: {"text": the new Context for AI, at least 20 characters: a narrow, specific goal for this question’s own focus (the labels, locations or reasons to learn about), so follow-ups stay on it and not on topics other questions cover; it says what to listen for in the answer and that the moderator should probe when it is missing; never what not to probe}')
    const text = asText(raw.text)
    return text && text.length >= 20 ? { kind: 'question-context', questionId: question.id, value: text } : null
  }
  if (f0.fix === 'options') {
    const raw = await ask(about, `Shape: {"options": the complete new list of answer options (2 to ${MAX_CHOICES}, each up to ${MAX_OPTION_LENGTH} characters, distinct, mutually exclusive, none blank). Where options overlap, merge them into one or rephrase so each is distinct, whichever fits the case}`)
    const list = Array.isArray(raw.options) ? raw.options.filter((o): o is string => typeof o === 'string').map((o) => o.trim()) : []
    const distinct = new Set(list.map((o) => o.toLowerCase())).size === list.length
    return list.length >= 2 && list.length <= MAX_CHOICES && list.every((o) => o && o.length <= MAX_OPTION_LENGTH) && distinct ? { kind: 'question-options', questionId: question.id, value: list } : null
  }
  return null
}

export type { Question }

export { shortenByRules }

/** The prompt text, for the prompt registry (src/ai/promptRegistry.ts). */
export { SYSTEM as FIX_SYSTEM }
