import type { ActivityAction } from '../state/activityReducer'
import { evaluate } from '../quality/evaluate'
import { usable } from '../suggestionText'
import { MAX_CHOICES, MIN_QUESTION_LENGTH, objectivesOf, type Activity, type Question } from '../types'
import { aiLimitedNow } from './availability'
import { polishQuestions, refersBack, wordingFindings } from './populate'
import { reviewActivity, type Recommendation } from './review'
import { loadStore, runWordingReview } from './wordingRun'
import { recommendedQuestion } from './objectives'
import { reviewCoverage, reviewMessages, wordingKey } from './wording'
import { blankQuestion, newId } from '../data/seed'
import { contextFor } from '../intake/templates'

/**
 * The researcher of a blank study lands in the builder with nothing left to fix (user, 2026-10-30). The builder runs the AI side of the quality check when a study is created (the wording review with its
 * repeats and same-topic reading, the objectives' coverage, the welcome and goodbye review and the chat's first check); this runs the same reads BEFORE landing, applies what they offer, and
 * keeps the reads (the wording reviews in the same store, the coverage and message reviews on the study, by the same keys) so the review at landing finds them remembered and nothing new.
 * Every call degrades: a service that can't answer leaves the study as it is.
 */

const NOTE_FIELDS = ['qualityNote', 'qualitySuggestion', 'qualityTitle', 'qualityQuote', 'qualityReplacement', 'qualityKind', 'optionNotes', 'repeatOf', 'scopeNote', 'contextNote', 'contextSuggestion', 'focusNote', 'focusSuggestion', 'topicOverlap'] as const
const CLEARED = Object.fromEntries(NOTE_FIELDS.map((f) => [f, undefined])) as Partial<Question>
const ROUNDS = 2

export interface PerfectOptions {
  /** Rewrites the welcome and goodbye from the questions the study ended up with (their time, count and structure sentence), keeping the researcher's own. Called only when the questions changed. */
  refresh?: (a: Activity) => Activity
  /** Also review the welcome and goodbye (default). The setup's Study Plan reviews only the questions it drafted: the messages are written again from them when the study is built. */
  messages?: boolean
  /** Change only these questions (the ones the chat wrote or changed since the last review); the others are already reviewed and are only read, for context. */
  only?: ReadonlySet<string>
  /**
   * The researcher's own questions (Improve it): a question is not reworded only because an earlier one may have drawn out the same topic, since that rewrite asks something else (Tamy,
   * 2026-11-13: "How would you rate the coffee you received?" came back asking how its flavor and freshness compared with what they expected). The overlap stays a note; true repeats are still combined.
   */
  keepMeaning?: boolean
}

/** An activity held in memory, changed the way the builder's reducer would for the updates the reviews make. */
function held(a: Activity) {
  const box = { a }
  const dispatch = (action: ActivityAction) => {
    if (action.type === 'UPDATE_QUESTION') box.a = { ...box.a, questions: box.a.questions.map((q) => (q.id === action.id ? { ...q, ...action.updates } : q)) }
    else if (action.type === 'UPDATE_META') box.a = { ...box.a, ...action.updates } as Activity
  }
  return { box, dispatch }
}

/** A rewrite that does not bring in a reference to earlier answers the question did not have. */
const noBackReference = (candidate: string, original: string) => !refersBack(candidate) || refersBack(original)

const questionsKey = (a: Activity) => a.questions.map((q) => `${q.id}:${wordingKey(q)}`).join('|')
const stop = () => aiLimitedNow()

/** Reads every question once, as the builder does, with the reviews remembered in the same store (so the review at landing costs nothing). */
async function readWording(a: Activity): Promise<{ activity: Activity; local: Set<string> }> {
  if (stop()) return { activity: a, local: new Set() }
  const { box, dispatch } = held(a)
  let local: string[] = []
  try {
    ;({ local } = await runWordingReview({ ids: a.questions.filter((q) => q.text.trim()).map((q) => q.id), current: () => true, latest: () => box.a, cache: loadStore(), dispatch, handled: () => undefined }))
  } catch (err) {
    console.error(err)
  }
  return { activity: box.a, local: new Set(local) }
}

/** Applies what the wording review offered for each question, when it is clean and does not add a finding the built-in checks would make; the notes of a question that changed are dropped (it is read again). */
function resolveNotes(a: Activity, local: ReadonlySet<string>, only?: ReadonlySet<string>): { activity: Activity; changed: boolean } {
  let changed = false
  const removed = new Set<string>()
  let questions = a.questions.map((q) => ({ ...q }))
  const at = (id: string) => questions.findIndex((x) => x.id === id)
  const clean = (candidate: Question, original: Question) => noBackReference(candidate.text, original.text) && wordingFindings(a, [candidate]).length <= wordingFindings(a, [original]).length
  for (const original of a.questions) {
    // Only the questions in `only` are changed (the others are already reviewed and stay as they are; they are still read, for context).
    if (only && !only.has(original.id)) continue
    const i = at(original.id)
    if (i < 0 || removed.has(original.id)) continue
    let q = questions[i]
    let touched = false
    // The question text: the whole rewrite first, then the one-job and same-topic rewrites, then the exact words.
    const candidates = [original.qualitySuggestion, original.focusSuggestion, original.topicOverlap?.suggestion, original.qualityQuote && original.qualityReplacement && original.text.includes(original.qualityQuote) ? original.text.replace(original.qualityQuote, original.qualityReplacement) : undefined]
    for (const candidate of candidates) {
      const text = usable('text', candidate)
      if (!text || text === q.text.trim() || text.length < MIN_QUESTION_LENGTH || !clean({ ...q, text }, q)) continue
      q = { ...q, text }
      touched = true
      break
    }
    // An answer option, rewritten when the note offers a clear replacement.
    const options = [...q.options]
    for (const note of original.optionNotes ?? []) {
      const next = usable('option', note.suggestion ?? (note.quote && note.replacement && note.option.includes(note.quote) ? note.option.replace(note.quote, note.replacement) : undefined))
      if (next && options[note.index] !== undefined && options[note.index].trim() === note.option.trim() && next !== note.option.trim() && !options.some((o, k) => k !== note.index && o.trim().toLowerCase() === next.toLowerCase())) {
        options[note.index] = next
        touched = true
      }
    }
    if (touched) q = { ...q, options }
    const context = usable('context', original.contextSuggestion)
    if (context && context !== q.aiContext.trim()) {
      q = { ...q, aiContext: context }
      touched = true
    }
    // A question that repeats an earlier one is combined into it: the earlier keeps its place (and takes the combined wording and the options of both); a question off the study's subject goes.
    // What the small local model guessed (no AI answered) is left as a note: a question is never dropped on it.
    if (original.repeatOf && !local.has(original.id) && questions[at(original.repeatOf.id)] && !removed.has(original.repeatOf.id)) {
      const earlier = questions[at(original.repeatOf.id)]
      const combined = usable('text', original.repeatOf.combined)
      const merged = [...new Set([...earlier.options, ...q.options])].slice(0, MAX_CHOICES)
      questions[at(earlier.id)] = { ...earlier, ...(combined && clean({ ...earlier, text: combined }, earlier) ? { text: combined } : {}), options: earlier.kind === 'open-end' ? earlier.options : merged, ...CLEARED }
      removed.add(original.id)
      changed = true
      continue
    }
    if (original.scopeNote && !local.has(original.id)) {
      removed.add(original.id)
      changed = true
      continue
    }
    if (touched) {
      questions[i] = { ...q, ...CLEARED }
      changed = true
    }
  }
  questions = questions.filter((q) => !removed.has(q.id))
  return { activity: { ...a, questions }, changed }
}

/** The question for an objective no question serves: the AI's recommendation, else what the coverage reading proposed; written to the same checks. */
async function questionFor(a: Activity, objectiveId: string, recs: Recommendation[], proposed?: string): Promise<Question | null> {
  const rec = recs.find((r) => r.objectiveId === objectiveId)
  const text = rec?.text ?? proposed
  if (!text) return null
  const base = rec && rec.kind !== 'open-end' && (rec.options?.length ?? 0) >= 2 ? { ...blankQuestion(rec.kind), id: newId(), text, kind: rec.kind, options: rec.options!.slice(0, MAX_CHOICES), objectiveId, label: rec.label ?? '', aiContext: rec.context?.trim() || contextFor(text, rec.kind, a.goal), followUps: rec.followUps ?? 0, inferred: ['label', 'kind', 'followUps', 'aiContext'] as Question['inferred'] } : { ...recommendedQuestion(a, text, objectiveId), ...(rec?.label ? { label: rec.label, inferred: ['label', 'kind', 'followUps', 'aiContext'] as Question['inferred'] } : {}), ...(rec?.context?.trim() ? { aiContext: rec.context.trim() } : {}), ...(rec?.followUps !== undefined ? { followUps: rec.followUps } : {}) }
  const [written] = await polishQuestions([base], a)
  return written
}

/**
 * Links the questions that serve no objective and gives every objective without a question one (the objectives' coverage, the chat's first check); applies the chat check's rewordings. Returns the study, and
 * the coverage reading when it still describes it.
 */
async function readCoverage(a: Activity, keep: boolean, only?: ReadonlySet<string>): Promise<Activity> {
  if (stop()) return a
  const [cov, rev] = await Promise.allSettled([reviewCoverage(a), keep ? Promise.resolve(null) : reviewActivity(a)])
  let next = a
  const review = cov.status === 'fulfilled' ? cov.value : undefined
  const recs = rev.status === 'fulfilled' && rev.value ? rev.value.recommendations : []
  if (review) {
    for (const x of review.assignments ?? []) {
      if (x.objectiveId) next = { ...next, questions: next.questions.map((q) => (q.id === x.questionId && !q.objectiveId ? { ...q, objectiveId: x.objectiveId! } : q)) }
    }
  }
  // The chat check's rewordings of weak questions.
  if (rev.status === 'fulfilled' && rev.value) {
    for (const issue of rev.value.issues) {
      const q = next.questions[issue.number - 1]
      if (q && only && !only.has(q.id)) continue
      const text = usable('text', issue.suggestion ?? (issue.quote && issue.replacement && q?.text.includes(issue.quote) ? q.text.replace(issue.quote, issue.replacement) : undefined))
      if (q && text && text !== q.text.trim() && noBackReference(text, q.text) && wordingFindings(next, [{ ...q, text }]).length <= wordingFindings(next, [q]).length) next = { ...next, questions: next.questions.map((x) => (x.id === q.id ? { ...x, text, ...CLEARED } : x)) }
    }
  }
  // Every objective ends up with a question.
  const gaps = new Map((review?.gaps ?? []).map((g) => [g.objectiveId, g.question]))
  const open = objectivesOf(next).filter((o) => gaps.has(o.id) || !next.questions.some((q) => q.objectiveId === o.id))
  const added: Question[] = []
  for (const o of open) {
    const q = await questionFor(next, o.id, recs, gaps.get(o.id))
    if (q) added.push(q)
  }
  if (added.length) next = { ...next, questions: [...next.questions, ...added] }
  // The reading is kept only when it describes the study as it ends (nothing was added or reworded after it); the builder reads again otherwise.
  return keep && review && !added.length && questionsKey(next) === questionsKey(a) ? { ...next, coverageReview: { ...review, gaps: [] } } : next
}

/** What the built-in checks can fix on their own: the one-click fixes they offer, repeated questions, and a repair request for wording they still mark. */
async function enforceRules(a: Activity, only?: ReadonlySet<string>): Promise<Activity> {
  let next = a
  for (let pass = 0; pass < 3; pass++) {
    let changed = false
    const ids = new Set(next.questions.map((q) => q.id))
    const findings = evaluate(next).findings.filter((f) => (ids.has(f.target) && (!only || only.has(f.target))) || f.target === 'welcome' || f.target === 'goodbye')
    for (const f of findings) {
      const q = next.questions.find((x) => x.id === f.target)
      const s = f.suggestion
      if (q && f.rule === 'ERR-16' && f.related && next.questions.some((x) => x.id === f.related)) {
        next = { ...next, questions: next.questions.filter((x) => x.id !== q.id) }
        changed = true
      } else if (q && s) {
        const value = typeof s.value === 'string' ? s.value : undefined
        const updates: Partial<Question> | null = s.field === 'text' && value && usable('text', value) && noBackReference(value, q.text) ? { text: usable('text', value)! } : s.field === 'followUps' && typeof s.value === 'number' ? { followUps: s.value } : s.field === 'context' && value && usable('context', value) ? { aiContext: usable('context', value)! } : s.field === 'option' && value && s.index !== undefined && q.options[s.index] !== undefined ? { options: q.options.map((o, i) => (i === s.index ? value : o)) } : null
        if (updates) {
          next = { ...next, questions: next.questions.map((x) => (x.id === q.id ? { ...x, ...updates } : x)) }
          changed = true
        }
      } else if (!q && s && typeof s.value === 'string' && usable(s.field, s.value) && (s.field === 'welcome' || s.field === 'goodbye' || s.field === 'welcomeTitle' || s.field === 'goodbyeTitle')) {
        next = { ...next, [s.field]: usable(s.field, s.value)! }
        changed = true
      }
    }
    // Wording the checks still mark gets one more repair request.
    const mine = only ? next.questions.filter((q) => only.has(q.id)) : next.questions
    if (wordingFindings(next, mine).length) {
      const before = questionsKey(next)
      const polished = await polishQuestions(mine, next)
      const questions = next.questions.map((q) => polished.find((x) => x.id === q.id) ?? q)
      next = { ...next, questions }
      if (questionsKey(next) !== before) changed = true
    }
    if (!changed) break
  }
  return next
}

type MessageField = 'welcomeTitle' | 'welcome' | 'goodbyeTitle' | 'goodbye'
/** The built-in checks' findings on the welcome and goodbye. */
const messageFindings = (a: Activity) => evaluate(a).findings.filter((f) => f.target === 'welcome' || f.target === 'goodbye').length

/**
 * The welcome and goodbye the app wrote, reviewed as Run quality check would before the study lands (Tamy, 2026-11-12: "write welcome and goodbye that passes the quality checks"): up to two rounds of
 * the message review, each rewording taken for the fields the app wrote (`fields`; the researcher's own are never touched) when it adds no finding of the built-in checks. The review is kept on the
 * study when its last reading has nothing to offer, so Run quality check finds it remembered. No model: the messages as they are.
 */
export async function reviewWrittenMessages(a: Activity, fields: MessageField[]): Promise<Activity> {
  if (!fields.length) return a
  let next = a
  for (let round = 0; round < ROUNDS && !stop(); round++) {
    let review
    try {
      review = await reviewMessages(next)
    } catch (err) {
      console.error(err)
      return next
    }
    const offered = fields.filter((f) => usable(f, review[f]?.suggestion) && usable(f, review[f]?.suggestion) !== (next[f] ?? '').trim())
    if (!offered.length) return { ...next, messageReview: review }
    let changed = false
    for (const f of offered) {
      const candidate = { ...next, [f]: usable(f, review[f]!.suggestion)! }
      if (messageFindings(candidate) > messageFindings(next)) continue
      next = candidate
      changed = true
    }
    if (!changed) return next
  }
  return next
}

/** The welcome and goodbye review: its rewordings are applied and the review kept when it then reads the final text with nothing to offer. */
async function readMessages(a: Activity): Promise<Activity> {
  let next = a
  for (let round = 0; round < ROUNDS && !stop(); round++) {
    let review
    try {
      review = await reviewMessages(next)
    } catch (err) {
      console.error(err)
      return next
    }
    const fields = (['welcomeTitle', 'welcome', 'goodbyeTitle', 'goodbye'] as const).filter((f) => review[f]?.suggestion)
    if (!fields.length) return { ...next, messageReview: review }
    next = { ...next, ...Object.fromEntries(fields.map((f) => [f, review[f]!.suggestion!])) }
  }
  return next
}

/**
 * The study as the researcher should find it. Rounds of (coverage and chat check, wording review with repeats, apply what they offer), then the built-in checks' own fixes, the welcome and goodbye
 * written again from the final questions, one more reading of the objectives' coverage, and the message review.
 */
export async function perfectStudy(activity: Activity, { refresh, messages = true, only, keepMeaning }: PerfectOptions = {}): Promise<Activity> {
  if (!activity.questions.length) return activity
  let a = activity
  for (let round = 0; round < ROUNDS && !stop(); round++) {
    if (round === 0) a = await readCoverage(a, false, only)
    const read = await readWording(a)
    // keepMeaning: the same-topic note is dropped as soon as it is read, so neither its rewrite, the QLT-TOPIC fix nor the repair request it would trigger rewords the question.
    const readActivity = keepMeaning ? { ...read.activity, questions: read.activity.questions.map((q) => (q.topicOverlap ? { ...q, topicOverlap: undefined } : q)) } : read.activity
    const next = resolveNotes(readActivity, read.local, only)
    a = next.activity
    if (!next.changed) break
  }
  a = await enforceRules(a, only)
  // The messages follow the questions the study ended up with (their number, time and structure).
  if (refresh && questionsKey(a) !== questionsKey(activity)) a = refresh(a)
  // The final reading of the objectives' coverage, for the questions as they are now; one for an objective still without a question is added.
  a = await readCoverage(a, true, only)
  if (refresh && questionsKey(a) !== questionsKey(activity)) a = refresh(a)
  return messages ? readMessages(a) : a
}
