import type { Content } from '@google/genai'
import { askJson } from './askJson'
import { rejectGoalRewrite, reviewBrief } from './brief'
import { wordingFindings } from './populate'
import { researchTypeLine } from '../researchTypes'
import { missingWelcomeItems } from '../quality/welcome'
import { newId } from '../data/seed'
import { tidy, usable } from '../suggestionText'
import { GOAL_LENGTH, GOAL_PRACTICES } from '../quality/brief'
import { writeObjectives } from './objectives'
import { MAX_CHOICES, MAX_OBJECTIVE_LENGTH, MAX_OBJECTIVES, MAX_OPTION_LENGTH, MIN_OBJECTIVE_LENGTH, MIN_OBJECTIVES, MIN_QUESTION_LENGTH, objectivesOf, type Activity, type Improvement, type Question } from '../types'

/** What can be improved: the research goal, the learning objectives, the welcome and goodbye messages and each question (its text and its answer options). */
export type Target = 'goal' | 'objectives' | 'welcome' | 'goodbye' | `q:${string}`

/**
 * Whose words are improved. `record` is what the researcher wrote: it is improved and the original is kept with the reason (the Inferred tag shows it, with a way back). `silent` is what the AI
 * wrote itself: it is simply written well, with nothing to go back to.
 */
export interface Who {
  record: Target[]
  silent: Target[]
}

const REASON_MAX = 120

const SYSTEM = `You improve the wording of a market research study so it follows best practice, before the researcher sees it. You are given the research goal, audience profile, learning objectives and the items to improve. For EACH item improve it only when it truly gets better: keep the meaning, the language, the voice and every fact (invent no numbers, brands, places or names); answer null for an item that is already good (most items should stay as they are when they are fine). Spelling and grammar are always corrected (American spelling for English).
- goal: it must meet EVERY item of this checklist, so an item that is not met is a reason to rewrite it: ${GOAL_PRACTICES.map((p) => `${p.id}. ${p.rule}`).join(' ')} When the goal does not say why it matters (G2), add the decision or action the findings will inform, from what the study says, or in plain generic words (for example "so we can decide what to improve"). ${GOAL_LENGTH.min} to ${GOAL_LENGTH.max} characters.
- objectives: ${MIN_OBJECTIVES} to ${MAX_OBJECTIVES} lines, the same number as given when it is at least ${MIN_OBJECTIVES}; when fewer than ${MIN_OBJECTIVES} are given you MUST answer with ${MIN_OBJECTIVES} or 3, keeping the given one and adding the other main part of the goal; each one sentence of ${MIN_OBJECTIVE_LENGTH} to ${MAX_OBJECTIVE_LENGTH} characters that starts with a verb (Understand, Identify, Compare …) and says one thing to learn; never leading, never a method or a decision.
- questions: a question that opens with a yes/no verb (Do, Did, Does, Has, Have, Is, Are, Was, Would, Can, Could, Will, Should) MUST be rewritten to open with What, How, Which, Tell me or Describe. ONE question only (never two joined by "and" or "or", never a trailing "and why?": the moderator probes the why), neutral (no leading or loaded words), 35 words or fewer at about a grade 8 reading level, not opening an open question with a yes/no verb, no vague frequency words (often, usually, recently) without a timeframe, no skip logic ("if you answered yes"), no "which of the following" wording on an open question. Answer options (choice questions): distinct, mutually exclusive, plain, at most ${MAX_OPTION_LENGTH} characters, the same number as given and in the same order.
- welcome and goodbye: warm and plain, keep every fact it states (length, recording, confidentiality, voluntary), welcome at most 500 characters and goodbye at most 800.
For every item you change give a "reason": at most 14 words, plain, saying what got better (for example "Asks one thing at a time."). Reply with JSON only: {"goal": {"text": string, "reason": string} | null, "objectives": {"items": string[], "reason": string} | null, "welcome": {"text": string, "reason": string} | null, "goodbye": {"text": string, "reason": string} | null, "questions": [{"n": the question's number, "text": string | null, "options": string[] | null, "reason": string}]}`

const str = (v: unknown) => (typeof v === 'string' ? tidy(v) : '')
const reasonOf = (v: unknown) => str(v).slice(0, REASON_MAX) || 'Clearer wording.'

/** The question's text and options as the checks would see them, so a candidate is kept only when it raises no more notes than the original. */
const notes = (activity: Activity, q: Question) => wordingFindings(activity, [q]).length
export const IMPROVE_REPAIR = `You fix the wording of interview questions in a market research study. Each question below has notes from a quality check. Rewrite only these questions so that no note applies anymore: ONE question, 35 words or fewer, neutral, grammatically correct, keeping what the question is about; a question that opens with a yes/no verb opens with What, How, Which, Tell me or Describe instead. Reply with JSON only: {"fixes": [{"n": the question's number, "text": the new question, "reason": at most 14 words, plain, saying what got better}]}.`


/**
 * Improves the content named in `who` with one request. Every answer is checked before it is used (limits, the goal checklist, the question checks, the welcome basics); what does not pass is left as it was.
 * What the researcher wrote is recorded with its original and the reason (`improvements`); what the AI wrote itself is replaced quietly. Without a model the activity comes back unchanged.
 */
export async function improveContent(activity: Activity, who: Who): Promise<Activity> {
  const targets = [...new Set([...who.record, ...who.silent])]
  if (!targets.length) return activity
  const questionIds = targets.filter((t): t is `q:${string}` => t.startsWith('q:')).map((t) => t.slice(2))
  const questions = activity.questions.filter((q) => questionIds.includes(q.id))
  const objectives = objectivesOf(activity)
  const items = {
    ...(targets.includes('goal') ? { goal: activity.goal } : {}),
    ...(targets.includes('objectives') ? { objectives: objectives.map((o) => o.text) } : {}),
    ...(targets.includes('welcome') ? { welcome: activity.welcome } : {}),
    ...(targets.includes('goodbye') ? { goodbye: activity.goodbye } : {}),
    ...(questions.length ? { questions: questions.map((q) => ({ n: activity.questions.indexOf(q) + 1, kind: q.kind, text: q.text, ...(q.options.length ? { options: q.options } : {}) })) } : {}),
  }
  let raw: Record<string, unknown>
  try {
    raw = await askJson<Record<string, unknown>>(
      SYSTEM,
      [{ role: 'user', parts: [{ text: [researchTypeLine(activity.researchType), `Research goal: ${activity.goal || '(not given)'}`, `Audience profile: ${activity.audienceDescription || '(not given)'}`, `Learning objectives: ${objectives.map((o, i) => `${i + 1}. ${o.text}`).join(' | ') || '(none)'}`, `Items to improve: ${JSON.stringify(items)}`].filter(Boolean).join('\n') }] }] as Content[],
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
  const item = (v: unknown) => (typeof v === 'object' && v !== null ? (v as { text?: unknown; items?: unknown; reason?: unknown }) : null)

  const goal = item(raw.goal)
  if (targets.includes('goal') && goal) {
    const text = usable('goal', str(goal.text))
    if (text && text !== activity.goal && !rejectGoalRewrite(text)) {
      next = { ...next, goal: text }
      note('goal', 'goal', activity.goal, text, goal.reason)
    }
  }

  const objs = item(raw.objectives)
  if (targets.includes('objectives') && objs && Array.isArray(objs.items)) {
    const lines = [...new Set(objs.items.map(str).filter((l) => l.length >= MIN_OBJECTIVE_LENGTH && l.length <= MAX_OBJECTIVE_LENGTH))]
    const sameCount = objectives.length < MIN_OBJECTIVES ? lines.length >= MIN_OBJECTIVES : lines.length === objectives.length
    if (sameCount && lines.length <= MAX_OBJECTIVES && lines.join('\n') !== objectives.map((o) => o.text).join('\n')) {
      next = { ...next, learningObjectives: lines.map((text, i) => ({ id: objectives[i]?.id ?? newId(), text })) }
      note('objectives', 'objectives', objectives.map((o) => o.text).join('\n'), lines.join('\n'), objs.reason)
    }
  }

  for (const field of ['welcome', 'goodbye'] as const) {
    const it = item(raw[field])
    if (!targets.includes(field) || !it) continue
    const text = usable(field, str(it.text))
    if (!text || text === activity[field]) continue
    // The welcome must still say everything the checks ask for.
    if (field === 'welcome' && missingWelcomeItems({ ...next, welcome: text }).length > missingWelcomeItems(next).length) continue
    next = { ...next, [field]: text }
    note(field, field, activity[field] ?? '', text, it.reason)
  }

  const answers = Array.isArray(raw.questions) ? (raw.questions as { n?: unknown; text?: unknown; options?: unknown; reason?: unknown }[]) : []
  for (const q of questions) {
    const a = answers.find((x) => x.n === activity.questions.indexOf(q) + 1)
    if (!a) continue
    const current = next.questions.find((x) => x.id === q.id)!
    let candidate = current
    const text = usable('text', str(a.text))
    if (text && text.length >= MIN_QUESTION_LENGTH && text !== q.text) candidate = { ...candidate, text }
    if (Array.isArray(a.options) && q.options.length) {
      const options = a.options.map(str)
      const fine = options.length === q.options.length && options.every((o) => o && o.length <= MAX_OPTION_LENGTH) && new Set(options.map((o) => o.toLowerCase())).size === options.length && options.length <= MAX_CHOICES
      if (fine && options.join('\n') !== q.options.join('\n')) candidate = { ...candidate, options }
    }
    // It must raise no more notes than what was written.
    if (candidate.text !== q.text && notes(next, candidate) > notes(next, q)) candidate = { ...candidate, text: q.text }
    if (candidate.text !== q.text) note(`q:${q.id}:text`, `q:${q.id}`, q.text, candidate.text, a.reason)
    if (candidate.options.join('\n') !== q.options.join('\n')) note(`q:${q.id}:options`, `q:${q.id}`, q.options.join('\n'), candidate.options.join('\n'), a.reason)
    if (candidate !== current) next = { ...next, questions: next.questions.map((x) => (x.id === q.id ? candidate : x)) }
  }

  // The goal is read against the brief checklist (the review the first quality check would make): what it still lacks (say, why it matters) is written in now, and a goal that meets it keeps the review so it is not asked twice.
  // A goal the AI wrote and the researcher has not touched was shaped by the same checks already (intake-clarify, document-read and the rewrite above): it is not reviewed again at creation. One they typed, or edited, is.
  if (targets.includes('goal') && next.goal.trim() && activity.goal.trim() !== activity.aiGoal?.trim()) {
    try {
      const review = await reviewBrief(next)
      const suggestion = usable('goal', review?.goal?.suggestion)
      if (suggestion && suggestion !== next.goal && !rejectGoalRewrite(suggestion)) {
        const before = next.goal
        next = { ...next, goal: suggestion }
        note('goal', 'goal', activity.goal || before, suggestion, review?.goal?.note ? review.goal.note.split(/(?<=[.!?])\s/)[0].slice(0, REASON_MAX) : undefined)
      } else if (review) next = { ...next, briefReview: review }
    } catch (err) {
      console.error(err)
    }
  }
  // What the checks would still mark gets one more request, told what each note says (the same repair a blank study's questions get).
  const flagged = questions.map((q) => next.questions.find((x) => x.id === q.id)!).filter((q) => wordingFindings(next, [q]).length)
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
  return Object.keys(improvements).length ? { ...next, improvements } : next
}

/** The prompt text, for the prompt registry (src/ai/promptRegistry.ts). */
export { SYSTEM as IMPROVE_SYSTEM }
