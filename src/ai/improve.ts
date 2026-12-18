import { backgroundLine } from '../background'
import { withoutOtherSpecify } from '../quality/rules/errors'
import { extraQuestions, onlyShortTail, splitTwoQuestions } from '../quality/rules/local'
import type { Content } from '@google/genai'
import { askJson } from './askJson'
import { rejectGoalRewrite, reviewBrief } from './brief'
import { wordingFindings } from './populate'
import { researchTypeLine } from '../researchTypes'
import { missingWelcomeAll } from '../quality/welcome'
import { newId } from '../data/seed'
import { tidy, usable } from '../suggestionText'
import { writeObjectives } from './objectives'
import { MAX_CHOICES, MAX_CONTEXT_LENGTH, MIN_CHOICES, MAX_OBJECTIVE_LENGTH, MAX_OBJECTIVES, MAX_OPTION_LENGTH, MAX_QUESTION_LENGTH, MIN_OBJECTIVE_LENGTH, MIN_OBJECTIVES, MIN_QUESTION_LENGTH, canRemove, objectivesOf, type Activity, type ChangeSize, type Improvement, type InferredField, type Question, type SuggestedChange } from '../types'

/** What can be improved: the research goal, the learning objectives, the welcome and goodbye messages and each question (its text and its answer options). */
export type Target = 'goal' | 'objectives' | 'welcome' | 'goodbye' | `q:${string}`

/**
 * Whose words are improved. `record` is what the researcher wrote: it is improved and the original is kept with the reason (the Inferred tag shows it, with a way back). `silent` is what the AI
 * wrote itself: it is simply written well, with nothing to go back to.
 */
export interface Who {
  record: Target[]
  silent: Target[]
  /** What the researcher wrote and the AI only suggests changes to: every change waits for their answer in the chat (`Activity.suggestedChanges`), whatever its size. */
  suggest?: Target[]
}

const REASON_MAX = 120

const SYSTEM = `You improve the wording of a market research study so it follows best practice, before the researcher sees it. You are given the research goal, audience profile, learning objectives and the items to improve. Improve only the items listed under "Items to improve"; the goal, audience and objectives above them are context, and an item that is not listed is always null. For EACH listed item improve it only when it truly gets better: keep the meaning, the language, the voice and every fact (invent no numbers, brands, places or names); answer null for an item that is already good (most items should stay as they are when they are fine). Spelling and grammar are always corrected (American spelling for English).
- goal: it must meet EVERY item of this checklist, so an item that is not met is a reason to rewrite it: G1. Says what to learn, with a verb such as understand, identify, measure or compare, not what to sell, announce or prove. G2. Says why it matters: the decision or action the findings will inform. G3. Is one goal for the whole study, with one aim. What the study sets out to learn in detail is written as separate learning objectives, so the goal is not a list of unrelated topics, and it is small enough to answer in a single study. G4. Is neutral. It does not assume the answer or set out to confirm a belief (no "prove that", "show that", "confirm that"). G5. Is specific: it names the subject (product, behaviour or segment) and the angle (why, how, how much), and avoids vague words such as "insights", "feedback" or "things". G6. Describes what the study should teach, not the method or the questions to ask. G7. Fits the data collection mode: open "why" and "how" learning for interviews, answers that can be counted for a self-paced survey. When the goal does not say why it matters (G2), add the decision or action the findings will inform, from what the study says, or in plain generic words (for example "so we can decide what to improve"). 150 to 500 characters.
- objectives: 2 to 5 lines, the same number as given when it is at least 2; when fewer than 2 are given you MUST answer with 2 or 3, keeping the given one and adding the other main part of the goal; each one sentence of 10 to 200 characters that starts with a verb (Understand, Identify, Compare …) and says one thing to learn; never leading, never a method or a decision.
- questions: a question that assumes an experience some respondents may not have had (that they used, bought, felt or had a problem with something) MUST be reworded so it works for everyone, for example with "if any" or "if you did". A question that opens with a yes/no verb (Do, Did, Does, Has, Have, Is, Are, Was, Would, Can, Could, Will, Should) MUST be rewritten to open with What, How, Which, Tell me or Describe. ONE question only (never two joined by "and" or "or", never a trailing "and why?": the moderator probes the why), neutral (no leading or loaded words), 35 words or fewer at about a grade 8 reading level, not opening an open question with a yes/no verb, no vague frequency words (often, usually, recently) without a timeframe, no skip logic ("if you answered yes"), no "which of the following" wording on an open question. Never drop part of what a question asks. When one question asks two different things, leave "text" null and give both in "split": [first question, second question], each following these rules. When the text holds several questions each ending in "?", keep the most important one in "text" and give the others in "probes" (the moderator asks them as follow-ups). Answer options (choice questions): distinct, mutually exclusive, plain, at most 250 characters, the same number as given and in the same order.
- guidance (given with an open-ended question as "guidance": what the researcher tells the AI moderator to listen for and probe): keep it as written unless it truly gets better for the moderator; improve it when it is vague about what to listen for, would make the moderator lead or suggest answers, contradicts the question, or misses an obvious follow-up the objective needs. Keep its intent, its examples and every fact. Answer "guidance": the improved text, or null when it is fine (most are), with a "guidance_reason".
- welcome and goodbye: warm and plain text (no bold or other formatting), keep every fact it states (length, recording, confidentiality, voluntary; a length is said as "It takes up to N minutes", never "In N minutes, …"), welcome at most 900 characters and goodbye at most 800. The welcome follows this order, in short, plain sentences: what the study is about, that an AI moderator asks the questions and that they answer out loud and may get follow-up questions, and how long it takes ("It takes up to N minutes"); then the line "Before you start:" followed by the instructions respondents must follow, each on its own line starting with "• " as a short imperative (Find a quiet, private place where you can talk freely. / Don't take part while driving. / Allow your microphone and camera when your browser asks (only the microphone when the study records audio only). / Use a stable internet connection.); then that taking part is voluntary, that their answers stay confidential and that it is recorded. These bullet lines are the only formatting a welcome may have, and every rewrite of a welcome keeps them (adding any that are missing) and keeps them as bullets.
For every item you change, also say how big the change is in "size": "minor" when what it asks or says stays the same (spelling, grammar, a clearer word, a yes/no opener turned into What or How, a trailing "and why" dropped, "if any" added, a missing answer option added); "major" when it changes what the item asks or says (a question narrowed or widened, or split into two questions, answer options changed or removed, an objective's meaning changed, an objective added, or the goal's aim or purpose added or changed). When unsure, choose "major".
"combine": when two of the questions ask for the same information in other words (a respondent would give the same answer to both), suggest combining them: give the earlier question's number in "n", the later one's in "with", and one combined question in "text" that keeps what both ask, following the question rules above. Suggest it only for a true repeat, never for two questions on the same topic that ask different things. A combine is always a major change. Otherwise answer an empty list.
For every item you change give a "reason": at most 14 words, plain, saying what got better (for example "Asks one thing at a time."). Reply with JSON only: {"goal": {"text": string, "reason": string, "size": "minor" | "major"} | null, "objectives": {"items": string[], "reason": string, "size": "minor" | "major"} | null, "welcome": {"text": string, "reason": string, "size": "minor" | "major"} | null, "goodbye": {"text": string, "reason": string, "size": "minor" | "major"} | null, "questions": [{"n": the question's number, "text": string | null, "options": string[] | null, "split": [string, string] | null, "probes": string[] | null, "guidance": string | null, "guidance_reason": string, "reason": string, "size": "minor" | "major"}], "combine": [{"n": the earlier question's number, "with": the later question's number, "text": string, "reason": string}]}`

const str = (v: unknown) => (typeof v === 'string' ? tidy(v) : '')
const reasonOf = (v: unknown) => str(v).slice(0, REASON_MAX) || 'Clearer wording.'
/** The size the model gave a change; without one it is major, so nothing is applied without the researcher's say-so. */
const sizeOf = (v: unknown): ChangeSize => (v === 'minor' ? 'minor' : 'major')

/** The question's text and options as the checks would see them, so a candidate is kept only when it raises no more notes than the original. */
const notes = (activity: Activity, q: Question) => wordingFindings(activity, [q]).length
export const IMPROVE_REPAIR = `You fix the wording of interview questions in a market research study. Each question below has notes from a quality check. Rewrite only these questions so that no note applies anymore: ONE question, 35 words or fewer, neutral, grammatically correct, keeping what the question is about and never dropping part of what it asks; a question that opens with a yes/no verb opens with What, How, Which, Tell me or Describe instead. Reply with JSON only: {"fixes": [{"n": the question's number, "text": the new question, "reason": at most 14 words, plain, saying what got better}]}.`


/** One question of the model's answer: a rewrite, new options, or, for a question that asks two things, both as two questions (`split`) or the main one with the rest as probes. */
interface Answer { n?: unknown; text?: unknown; options?: unknown; reason?: unknown; size?: unknown; split?: unknown; probes?: unknown; guidance?: unknown; guidance_reason?: unknown }

/**
 * The guidance for the AI moderator the researcher wrote for an open-ended question (a discussion guide's "Objective:" note), sent to the review so it can recommend improving it (Tamy, with
 * Lev, 2026-12-08). Guidance the AI wrote itself is not reviewed here.
 */
const theirGuidance = (q: Question) => q.kind === 'open-end' && !!q.aiContext?.trim() && !q.inferred?.includes('aiContext')

/** Does the question ask two things (the two-in-one check, QLT-L1, marks it)? */
const asksTwo = (activity: Activity, q: Question) => wordingFindings(activity, [q]).some((f) => f.rule === 'QLT-L1')
/** A question's text that the checks accept as one question. */
const oneQuestion = (activity: Activity, q: Question, value: unknown): string | undefined => {
  const t = usable('text', str(value))
  return t && t.length >= MIN_QUESTION_LENGTH && !asksTwo(activity, { ...q, text: t }) ? t : undefined
}

type Parts = { kind: 'split'; texts: [string, string] } | { kind: 'focus'; text: string; probe: string }

/**
 * How a question that asks two things keeps both (Tamy, 2026-11-10). Rules first, with no model: several questions each with its own "?" keep the first and the others become probes (the moderator
 * asks them as follow-ups, as the two-in-one note says); "X and what Y?" on an open question is split where the second starts. Otherwise the model's own `split` or `probes`. Null when neither
 * can tell (the question is left as written, with its note).
 */
function partsOf(activity: Activity, q: Question, a: Answer | undefined): Parts | null {
  const extra = extraQuestions(q.text)
  if (extra.length) {
    const first = q.text.match(/[^?]*\?/)?.[0].trim()
    const ai = oneQuestion(activity, q, a?.text)
    const probes = Array.isArray(a?.probes) ? a.probes.map(str).filter(Boolean) : []
    if (ai && probes.length) return { kind: 'focus', text: ai, probe: probes.join(' ') }
    return first && first.length >= MIN_QUESTION_LENGTH ? { kind: 'focus', text: first, probe: extra.join(' ') } : null
  }
  const split = q.kind === 'open-end' ? splitTwoQuestions(q.text) : null
  if (split && split.every((t) => t.length >= MIN_QUESTION_LENGTH && t.length <= MAX_QUESTION_LENGTH)) return { kind: 'split', texts: split }
  if (Array.isArray(a?.split) && a.split.length === 2) {
    const [x, y] = a.split.map((t) => oneQuestion(activity, q, t))
    if (x && y && x !== y) return { kind: 'split', texts: [x, y] }
  }
  const ai = oneQuestion(activity, q, a?.text)
  const probes = Array.isArray(a?.probes) ? a.probes.map(str).filter(Boolean) : []
  return ai && probes.length ? { kind: 'focus', text: ai, probe: probes.join(' ') } : null
}

/**
 * Improves the content named in `who` with one request. Every answer is checked before it is used (limits, the goal checklist, the question checks, the welcome basics); what does not pass is left as it was.
 * What the researcher wrote is recorded with its original and the reason (`improvements`); what the AI wrote itself is replaced quietly. Without a model the activity comes back unchanged.
 */
export async function improveContent(activity: Activity, who: Who): Promise<Activity> {
  const targets = [...new Set([...who.record, ...who.silent, ...(who.suggest ?? [])])]
  if (!targets.length) return activity
  const questionIds = targets.filter((t): t is `q:${string}` => t.startsWith('q:')).map((t) => t.slice(2))
  const questions = activity.questions.filter((q) => questionIds.includes(q.id))
  const objectives = objectivesOf(activity)
  const items = {
    ...(targets.includes('goal') ? { goal: activity.goal } : {}),
    ...(targets.includes('objectives') ? { objectives: objectives.map((o) => o.text) } : {}),
    ...(targets.includes('welcome') ? { welcome: activity.welcome } : {}),
    ...(targets.includes('goodbye') ? { goodbye: activity.goodbye } : {}),
    ...(questions.length ? { questions: questions.map((q) => ({ n: activity.questions.indexOf(q) + 1, kind: q.kind, text: q.text, ...(q.options.length ? { options: q.options } : {}), ...(theirGuidance(q) ? { guidance: q.aiContext.trim() } : {}) })) } : {}),
  }
  let raw: Record<string, unknown>
  try {
    raw = await askJson<Record<string, unknown>>(
      SYSTEM,
      [{ role: 'user', parts: [{ text: [researchTypeLine(activity.researchType), `Research goal: ${activity.goal || '(not given)'}`, `Audience profile: ${activity.audienceDescription || '(not given)'}`, ...backgroundLine(activity), `Learning objectives: ${objectives.map((o, i) => `${i + 1}. ${o.text}`).join(' | ') || '(none)'}`, `Items to improve: ${JSON.stringify(items)}`].filter(Boolean).join('\n') }] }] as Content[],
      true, 'writing', { slug: 'improve-content' },
    )
  } catch (err) {
    // No model answers: the content stays as it is.
    console.error(err)
    return activity
  }

  let next = activity
  const improvements: Record<string, Improvement> = { ...activity.improvements }
  const recorded = (target: Target) => who.record.includes(target)
  /** Writes one improved value; the researcher's own words are kept (the first original, when it was improved before). */
  const note = (key: string, target: Target, original: string, improved: string, reason: unknown) => {
    if (recorded(target)) improvements[key] = { original: improvements[key]?.original ?? original, improved, reason: reasonOf(reason) }
  }
  const item = (v: unknown) => (typeof v === 'object' && v !== null ? (v as { text?: unknown; items?: unknown; reason?: unknown; size?: unknown }) : null)
  /** What is not applied now: waits for the researcher's answer in the chat. */
  const held: SuggestedChange[] = []
  const hold = (key: string, label: string, original: string, improved: string, reason: unknown, size: ChangeSize, probe?: string) =>
    held.push({ id: newId(), key, label, original, improved, reason: reasonOf(reason), size, ...(probe ? { probe } : {}) })
  /**
   * The size the app decides itself, over the model's. What the AI wrote and the researcher has not edited or confirmed (`Activity.inferred`: the goal, the audience, the objectives, the messages, a question's
   * text) is changed as a minor change; a welcome or goodbye the researcher gave is a major one. Nothing otherwise: the model's size stands.
   */
  const forced = (target: Target): ChangeSize | undefined => {
    const wrote = target.startsWith('q:') ? !!activity.questions.find((q) => q.id === target.slice(2))?.inferred?.includes('text') : !!activity.inferred?.includes(target as InferredField)
    if (wrote) return 'minor'
    return target === 'welcome' || target === 'goodbye' ? 'major' : undefined
  }
  /** The AI's own words are written as they are; the researcher's own are held when the change is major (or when every change is only suggested). */
  const holds = (target: Target, size: ChangeSize) => !!who.suggest?.includes(target) || (recorded(target) && size === 'major')

  const goal = item(raw.goal)
  if (targets.includes('goal') && goal) {
    const text = usable('goal', str(goal.text))
    if (text && text !== activity.goal && !rejectGoalRewrite(text)) {
      const size = forced('goal') ?? sizeOf(goal.size)
      if (holds('goal', size)) hold('goal', 'Research goal', activity.goal, text, goal.reason, size)
      else {
        next = { ...next, goal: text }
        note('goal', 'goal', activity.goal, text, goal.reason)
      }
    }
  }

  const objs = item(raw.objectives)
  if (targets.includes('objectives') && objs && Array.isArray(objs.items)) {
    const lines = [...new Set(objs.items.map(str).filter((l) => l.length >= MIN_OBJECTIVE_LENGTH && l.length <= MAX_OBJECTIVE_LENGTH))]
    const sameCount = objectives.length < MIN_OBJECTIVES ? lines.length >= MIN_OBJECTIVES : lines.length === objectives.length
    if (sameCount && lines.length <= MAX_OBJECTIVES && lines.join('\n') !== objectives.map((o) => o.text).join('\n')) {
      // Adding the objectives a study lacks to reach the minimum is minor; a change to what they say follows the size the model gave.
      const size = objectives.length < MIN_OBJECTIVES ? 'minor' : forced('objectives') ?? sizeOf(objs.size)
      if (holds('objectives', size)) hold('objectives', 'Learning objectives', objectives.map((o) => o.text).join('\n'), lines.join('\n'), objs.reason, size)
      else {
        next = { ...next, learningObjectives: lines.map((text, i) => ({ id: objectives[i]?.id ?? newId(), text })) }
        note('objectives', 'objectives', objectives.map((o) => o.text).join('\n'), lines.join('\n'), objs.reason)
      }
    }
  }

  for (const field of ['welcome', 'goodbye'] as const) {
    const it = item(raw[field])
    if (!targets.includes(field) || !it) continue
    const text = usable(field, str(it.text))
    if (!text || text === activity[field]) continue
    // The welcome must still say everything the checks ask for.
    if (field === 'welcome' && missingWelcomeAll({ ...next, welcome: text }).length > missingWelcomeAll(next).length) continue
    const size = forced(field) ?? sizeOf(it.size)
    if (holds(field, size)) hold(field, field === 'welcome' ? 'Welcome screen' : 'Goodbye message', activity[field] ?? '', text, it.reason, size)
    else {
      next = { ...next, [field]: text }
      note(field, field, activity[field] ?? '', text, it.reason)
    }
  }

  const answers = Array.isArray(raw.questions) ? (raw.questions as Answer[]) : []
  for (const q of questions) {
    const n = activity.questions.indexOf(q) + 1
    const a = answers.find((x) => x.n === n)
    // A question of the researcher's that asks two things is never cut to one of them (Tamy, 2026-11-10): it is split in two, or it keeps one and the moderator asks the rest.
    const theirs = recorded(`q:${q.id}`) || !!who.suggest?.includes(`q:${q.id}`)
    const two = theirs && asksTwo(next, q)
    const parts = two ? partsOf(next, q, a) : null
    if (parts?.kind === 'split') hold(`split:${q.id}`, `Question ${n}`, q.text, parts.texts.join('\n'), 'Asks one thing at a time.', 'major')
    if (parts?.kind === 'focus') hold(`q:${q.id}:focus`, `Question ${n}`, q.text, parts.text, 'Asks one thing; the moderator asks the rest.', 'major', parts.probe)
    if (!a) continue
    const current = next.questions.find((x) => x.id === q.id)!
    let candidate = current
    const text = usable('text', str(a.text))
    // A rewrite of a two-in-one question that drops one of its questions (not just a short "… and why?") is not used: the split or the probe above carries both, or the original stays.
    const drops = two && !!text && !onlyShortTail(q.text)
    if (text && text.length >= MIN_QUESTION_LENGTH && text !== q.text && !parts && !drops) candidate = { ...candidate, text }
    if (Array.isArray(a.options) && q.options.length) {
      // The AI never writes "Other, please specify" (not supported): "None of the above" goes in its place.
      const options = withoutOtherSpecify(a.options.map(str))
      // A list of another length is fine too: dropping an option the product does not support ("Other") or adding a missing one is a change the size table counts (user decision, 2026-11-02).
      const fine = options.length >= MIN_CHOICES && options.every((o) => o && o.length <= MAX_OPTION_LENGTH) && new Set(options.map((o) => o.toLowerCase())).size === options.length && options.length <= MAX_CHOICES
      if (fine && options.join('\n') !== q.options.join('\n')) candidate = { ...candidate, options }
    }
    // It must raise no more notes than what was written.
    if (candidate.text !== q.text && notes(next, candidate) > notes(next, q)) candidate = { ...candidate, text: q.text }
    const size = forced(`q:${q.id}`) ?? sizeOf(a.size)
    const waits = holds(`q:${q.id}`, size)
    // A held change leaves the question as it is and waits for the researcher's answer; the rest is applied (and recorded for what the researcher wrote).
    if (candidate.text !== q.text) {
      if (waits) hold(`q:${q.id}:text`, `Question ${n}`, q.text, candidate.text, a.reason, size)
      else note(`q:${q.id}:text`, `q:${q.id}`, q.text, candidate.text, a.reason)
    }
    if (candidate.options.join('\n') !== q.options.join('\n')) {
      if (waits) hold(`q:${q.id}:options`, `Question ${n}: answer options`, q.options.join('\n'), candidate.options.join('\n'), a.reason, size)
      else note(`q:${q.id}:options`, `q:${q.id}`, q.options.join('\n'), candidate.options.join('\n'), a.reason)
    }
    // A rewrite of the researcher's guidance always waits for their answer: Improve my questions on takes it, off keeps their words (Tamy, with Lev, 2026-12-08).
    const guidance = theirGuidance(q) ? str(a.guidance) : ''
    if (guidance && guidance.length <= MAX_CONTEXT_LENGTH && guidance !== q.aiContext.trim()) hold(`q:${q.id}:guidance`, `Question ${n}: guidance for the AI interviewer`, q.aiContext, guidance, a.guidance_reason ?? a.reason, 'major')
    if (waits) candidate = { ...candidate, text: q.text, options: q.options }
    if (candidate !== current) next = { ...next, questions: next.questions.map((x) => (x.id === q.id ? candidate : x)) }
  }

  // Two of the researcher's questions that ask for the same thing: the combined question is always a major change, so it waits for their answer.
  const combos = Array.isArray(raw.combine) ? (raw.combine as { n?: unknown; with?: unknown; text?: unknown; reason?: unknown }[]) : []
  const mine = (q: Question | undefined) => !!q && (who.record.includes(`q:${q.id}`) || !!who.suggest?.includes(`q:${q.id}`))
  const joined = new Set<string>()
  for (const c of combos) {
    const keep = typeof c.n === 'number' ? activity.questions[Math.round(c.n) - 1] : undefined
    const drop = typeof c.with === 'number' ? activity.questions[Math.round(c.with) - 1] : undefined
    const combined = usable('text', str(c.text))
    if (!keep || !drop || keep === drop || activity.questions.indexOf(keep) > activity.questions.indexOf(drop) || !mine(keep) || !mine(drop) || joined.has(keep.id) || joined.has(drop.id)) continue
    // The later question goes: never when it is the only one for a learning objective (Zolin's log review, 2026-11-19).
    if (!canRemove(activity, activity.questions, drop.id)) continue
    if (!combined || combined.length < MIN_QUESTION_LENGTH || notes(next, { ...keep, text: combined }) > notes(next, keep)) continue
    joined.add(keep.id).add(drop.id)
    hold(`combine:${keep.id}:${drop.id}`, `Questions ${activity.questions.indexOf(keep) + 1} and ${activity.questions.indexOf(drop) + 1}`, `${keep.text}\n${drop.text}`, combined, c.reason, 'major')
  }

  // The goal is read against the brief checklist (the review the first quality check would make): what it still lacks (say, why it matters) is written in now, and a goal that meets it keeps the review so it is not asked twice.
  // A goal the AI wrote and the researcher has not touched was shaped by the same checks already (intake-clarify, document-read and the rewrite above): it is not reviewed again at creation. One they typed, or edited, is.
  if (targets.includes('goal') && next.goal.trim() && activity.goal.trim() !== activity.aiGoal?.trim()) {
    try {
      const review = await reviewBrief(next)
      const suggestion = usable('goal', review?.goal?.suggestion)
      if (suggestion && suggestion !== next.goal && !rejectGoalRewrite(suggestion)) {
        const before = next.goal
        const why = review?.goal?.note ? review.goal.note.split(/(?<=[.!?])\s/)[0].slice(0, REASON_MAX) : undefined
        if (who.suggest?.includes('goal')) {
          // The researcher's own goal is only suggested a rewording: it replaces any earlier suggestion for the goal.
          const earlier = held.findIndex((h) => h.key === 'goal')
          if (earlier >= 0) held.splice(earlier, 1)
          hold('goal', 'Research goal', activity.goal, suggestion, why, 'major')
        } else {
          next = { ...next, goal: suggestion }
          note('goal', 'goal', activity.goal || before, suggestion, why)
        }
      } else if (review) next = { ...next, briefReview: review }
    } catch (err) {
      console.error(err)
    }
  }
  // What the checks would still mark gets one more request, told what each note says (the same repair a blank study's questions get).
  // A question with a change waiting for the researcher's answer (a split, a focus, a rewording), or one whose changes are only suggested (Manual), is not rewritten here: that would change their
  // words without asking and leave the waiting change for text that is gone (found in a live test, 2026-11-10).
  const waiting = new Set(held.flatMap((c) => (c.key.startsWith('combine:') ? c.key.split(':').slice(1) : [c.key.split(':')[1]])))
  const flagged = questions
    .filter((q) => !waiting.has(q.id) && !who.suggest?.includes(`q:${q.id}`))
    .map((q) => next.questions.find((x) => x.id === q.id)!)
    .filter((q) => wordingFindings(next, [q]).length)
  if (flagged.length) {
    try {
      const list = flagged.map((q) => ({ n: next.questions.indexOf(q) + 1, text: q.text, notes: wordingFindings(next, [q]).map((f) => `${f.headline}${f.detail ? ` ${f.detail}` : ''}`) }))
      const fixed = await askJson<{ fixes?: { n?: unknown; text?: unknown; reason?: unknown }[] }>(
        IMPROVE_REPAIR,
        [{ role: 'user', parts: [{ text: JSON.stringify(list) }] }] as Content[], false, 'writing', { slug: 'improve-repair' },
      )
      for (const q of flagged) {
        const f = (fixed.fixes ?? []).find((x) => x.n === next.questions.indexOf(q) + 1)
        const text = usable('text', str(f?.text))
        if (!text || text === q.text || text.length < MIN_QUESTION_LENGTH || wordingFindings(next, [{ ...q, text }]).length) continue
        next = { ...next, questions: next.questions.map((x) => (x.id === q.id ? { ...x, text } : x)) }
        const original = activity.questions.find((x) => x.id === q.id)!.text
        if (recorded(`q:${q.id}`)) improvements[`q:${q.id}:text`] = { original: improvements[`q:${q.id}:text`]?.original ?? original, improved: text, reason: reasonOf(f?.reason) }
      }
    } catch (err) {
      console.error(err)
    }
  }
  // A study has at least two learning objectives: when the AI left one, it writes the others (the question links it gives are used for the questions that serve none yet).
  if (targets.includes('objectives') && objectivesOf(next).length < MIN_OBJECTIVES) {
    try {
      const written = await writeObjectives(next)
      if (written && written.objectives.length >= MIN_OBJECTIVES) {
        const had = objectivesOf(next)
        const learningObjectives = written.objectives.map((text, i) => ({ id: had.find((o) => o.text === text)?.id ?? (written.objectives.length >= had.length ? had[i]?.id : undefined) ?? newId(), text }))
        next = { ...next, learningObjectives, questions: next.questions.map((q, i) => (q.objectiveId || !written.links[i] ? q : { ...q, objectiveId: learningObjectives[written.links[i]! - 1]?.id })) }
      }
    } catch (err) {
      console.error(err)
    }
  }
  if (held.length) next = { ...next, suggestedChanges: [...(next.suggestedChanges ?? []), ...held] }
  return Object.keys(improvements).length ? { ...next, improvements } : next
}

/** The prompt text, for the prompt registry (src/ai/promptRegistry.ts). */
export { SYSTEM as IMPROVE_SYSTEM }
