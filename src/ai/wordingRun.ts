import type { ActivityAction } from '../state/activityReducer'
import { hasFollowUps, METHODS } from '../methods'
import { MIN_QUESTION_LENGTH, objectivesOf, type Activity, type Question } from '../types'
import { aiLimitedNow } from './availability'
import { pauseAfter, waitForReviews } from './cooldown'
import { localWordingReview } from './localWording'
import { reviewRepeats, reviewWordingBatch, wordingKey, type RepeatFindings, type WordingItem, type WordingReview } from './wording'

/** A busy AI service gets this many more tries (each after the shared pause). */
const RETRIES = 2
/** Questions reviewed in one request (the rest of the study still goes along as context): a small batch keeps each review sharp and a failed reply cheap. */
export const MAX_BATCH = 8
// v7: reviews now also hold the focus and same-topic findings, so earlier ones are read again.
export const STORE_KEY = 'activity-builder:wording:v10'
export const MAX_STORED = 400

const hash = (text: string) => {
  let h = 5381
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0
  return (h >>> 0).toString(36)
}

/** What a review depends on: the question's own wording and the wording of the questions before it (it may repeat one of them). */
const reviewKey = (questions: Question[], index: number, context = '') => `${wordingKey(questions[index])}#${hash(questions.slice(0, index).map(wordingKey).join('|'))}#${hash(context)}`
const contextOf = (a: Activity) => `${a.goal}|${a.audienceDescription}${objectivesOf(a).length ? `|${objectivesOf(a).map((o) => o.text).join('|')}` : ''}`
/** Questions whose Context for AI is reviewed: where an AI moderator probes and this question can be probed. */
const probes = (a: Activity, q: Question) => METHODS[a.method].aiModerator && hasFollowUps(a.method, q.kind) && q.followUps > 0
/** What a question's review depends on besides its wording: the Context for AI and the probe depth, where they apply. */
const probeKey = (a: Activity, q: Question) => (probes(a, q) ? `${q.aiContext.trim()}|${q.followUps}` : '')
/** The number of the learning objective a question serves, in its key: relinking a question is a new review. */
const linkKey = (a: Activity, q: Question) => (q.objectiveId ? `|o${objectivesOf(a).findIndex((o) => o.id === q.objectiveId) + 1}` : '')
const keyFor = (a: Activity, index: number) => reviewKey(a.questions, index, `${contextOf(a)}|${probeKey(a, a.questions[index])}${linkKey(a, a.questions[index])}`)

/** What the effect watches for a question: its wording, plus the Context for AI where that is reviewed. */
export const watchKey = (a: Activity, q: Question) => `${wordingKey(q)}|${probeKey(a, q)}`
const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)

/** Reviews remembered across visits, so an activity opened again isn't read again. Storage can fail or be full: the cache then just lives in memory. */
export function loadStore(): Map<string, WordingReview> {
  try {
    return new Map(Object.entries(JSON.parse(localStorage.getItem(STORE_KEY) ?? '{}') as Record<string, WordingReview>))
  } catch {
    return new Map()
  }
}
function saveStore(cache: Map<string, WordingReview>) {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(Object.fromEntries([...cache].slice(-MAX_STORED))))
  } catch {
    /* storage unavailable or full */
  }
}

interface Run {
  /** Questions to read, by id. */
  ids: string[]
  /** False once another activity was opened: nothing more is read or applied. */
  current: () => boolean
  latest: () => Activity
  cache: Map<string, WordingReview>
  dispatch: (action: ActivityAction) => void
  handled: (id: string, watched: string) => void
}

/**
 * Reads the given questions with the AI, all the ones that are not remembered in one request (more than MAX_BATCH in several). A remembered review costs nothing.
 * Each question's result is applied as soon as its request returns; a question the reply left out has nothing to change. When no model answers, the local model reads them.
 */
export async function runWordingReview({ ids, current, latest, cache, dispatch, handled }: Run): Promise<{ local: string[] }> {
  /** The questions that only the small local model could read (no AI answered): what it says about them is a guess, not the AI's reading. */
  const local: string[] = []
  const study = latest()
  /** What each question is asked about, with the key its review is remembered by. */
  const todo = ids.flatMap((id) => {
    const index = study.questions.findIndex((q) => q.id === id)
    const question = study.questions[index]
    if (!question || question.text.trim().length < MIN_QUESTION_LENGTH) return []
    handled(id, watchKey(study, question))
    return [{ id, index, key: keyFor(study, index) }]
  })

  /** Puts a review on its question, unless the researcher reworded things while the AI was reading: the answer is for old wording, so it is dropped. */
  const apply = (id: string, key: string, review: WordingReview) => {
    const now = latest()
    const at = now.questions.findIndex((q) => q.id === id)
    if (at < 0 || keyFor(now, at) !== key) return
    const q = now.questions[at]
    const updates = { qualityNote: review.text?.note, qualitySuggestion: review.text?.suggestion, qualityTitle: review.text?.title, qualityQuote: review.text?.quote, qualityReplacement: review.text?.replacement, qualityKind: review.text?.kind, optionNotes: review.options.length ? review.options : undefined, repeatOf: review.repeatOf, scopeNote: review.scope?.note, contextNote: review.context?.note, contextSuggestion: review.context?.suggestion, focusNote: review.focus?.note, focusSuggestion: review.focus?.suggestion, topicOverlap: review.topicOverlap }
    if (!same([q.qualityNote, q.qualitySuggestion, q.qualityTitle, q.qualityQuote, q.qualityReplacement, q.qualityKind, q.optionNotes, q.repeatOf, q.scopeNote, q.contextNote, q.contextSuggestion, q.focusNote, q.focusSuggestion, q.topicOverlap], [updates.qualityNote, updates.qualitySuggestion, updates.qualityTitle, updates.qualityQuote, updates.qualityReplacement, updates.qualityKind, updates.optionNotes, updates.repeatOf, updates.scopeNote, updates.contextNote, updates.contextSuggestion, updates.focusNote, updates.focusSuggestion, updates.topicOverlap])) dispatch({ type: 'UPDATE_QUESTION', id, updates })
  }

  const misses = todo.filter((t) => {
    const hit = cache.get(t.key)
    if (hit && current()) apply(t.id, t.key, hit)
    return !hit
  })

  const context = { goal: study.goal, audience: study.audienceDescription, objectives: objectivesOf(study), researchType: study.researchType, spoken: METHODS[study.method].aiModerator, english: (study.options?.language ?? 'en-US').toLowerCase().startsWith('en'), welcome: `${study.welcomeTitle ?? ''} ${study.welcome ?? ''}`.trim() }
  /** The Context for AI of the questions that are not being reviewed now, so a briefing that covers another question's topic can be seen. */
  const others = new Map(study.questions.flatMap((q, i) => (probes(study, q) && !misses.some((m) => m.index === i) ? [[i, { aiContext: q.aiContext, followUps: q.followUps }] as const] : [])))

  /** Which earlier question each of these repeats: one request for the whole study, apart from the wording review. Null when the AI could not answer (the reviews are then applied but not remembered, so the next run asks again). */
  const findRepeats = async (): Promise<RepeatFindings | null> => {
    const indexes = misses.map((m) => m.index).filter((i) => i > 0)
    if (!indexes.length) return { repeats: new Map(), topics: new Map() }
    let failures = 0
    let spare = true
    while (failures <= RETRIES && !aiLimitedNow()) {
      try {
        await waitForReviews()
        if (!current()) return null
        return await reviewRepeats(study.questions, indexes, objectivesOf(study))
      } catch (err) {
        // A reply that can't be read is not the service being busy: it gets one more try at once, then the reviews go on without the repeat check. Anything else follows the shared pause.
        if (err instanceof SyntaxError) {
          if (!spare) return null
          spare = false
          continue
        }
        console.error(err)
        pauseAfter(err)
        if (!current()) return null
        failures++
        if (err instanceof Error && err.message === 'daily_limit') break
      }
    }
    return null
  }
  // The repeat check and the wording batches don't depend on each other: they run at the same time, and each batch's reviews wait for the repeats before they are applied (Zolin's log review,
  // 2026-11-19: nearly every step of a build waited for the one before).
  const repeatsRead = findRepeats()

  /** Reads one batch; returns the questions it could not get a review for (no model answered). A reply that can't be read (cut off, not JSON) is read again as two half batches. */
  const read = async (batch: typeof misses): Promise<typeof misses> => {
    let missing = batch
    let failures = 0
    while (missing.length && failures <= RETRIES && !aiLimitedNow()) {
      try {
        await waitForReviews()
        if (!current()) return []
        const items: WordingItem[] = missing.map((m) => ({ index: m.index, probing: probes(study, study.questions[m.index]) ? { aiContext: study.questions[m.index].aiContext, followUps: study.questions[m.index].followUps } : undefined }))
        const got = await reviewWordingBatch(context, study.questions, items, others)
        const repeats = await repeatsRead
        if (!current()) return []
        // A question the reply leaves out has nothing to change: it is not asked again (Zolin's log review, 2026-11-19: 149 of 216 rows were empty, and the retries made builds slower).
        for (const m of missing) {
          const found = got.get(m.index) ?? { options: [] }
          const review = { ...found, repeatOf: repeats?.repeats.get(m.index), topicOverlap: repeats?.topics.get(m.index) }
          if (repeats) cache.set(m.key, review)
          apply(m.id, m.key, review)
        }
        if (repeats) saveStore(cache)
        missing = []
      } catch (err) {
        if (err instanceof SyntaxError && missing.length > 1) {
          const half = Math.ceil(missing.length / 2)
          const first = await read(missing.slice(0, half))
          return current() ? [...first, ...(await read(missing.slice(half)))] : []
        }
        // Nothing is made up when the AI can't answer. A busy service gets a couple more tries; after that the wording is simply not reviewed.
        console.error(err)
        // One failed call pauses every background review (a minute after a rate limit), so a busy service isn't hit by a queue of retries.
        pauseAfter(err)
        if (!current()) return []
        failures++
        // Retrying is pointless once the daily limit is out.
        if (err instanceof Error && err.message === 'daily_limit') break
      }
    }
    return missing
  }
  const batches: (typeof misses)[] = []
  for (let from = 0; from < misses.length; from += MAX_BATCH) batches.push(misses.slice(from, from + MAX_BATCH))
  const unanswered = (await Promise.all(batches.map(read))).flat()
  await repeatsRead
  if (!current()) return { local }

  // No model could answer: the small local model reads for what is about meaning (a repeated question, options that mean the same, a question off the study's subject). Not remembered as the AI's.
  for (const m of unanswered) {
    if (!current()) return { local }
    const review = await localWordingReview({ goal: study.goal, audience: study.audienceDescription }, study.questions[m.index], study.questions.slice(0, m.index))
    if (review && current()) {
      apply(m.id, m.key, review)
      local.push(m.id)
    }
  }
  return { local }
}
