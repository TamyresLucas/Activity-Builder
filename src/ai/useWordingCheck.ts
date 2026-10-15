import { useEffect, useRef } from 'react'
import type { ActivityAction } from '../state/activityReducer'
import { hasFollowUps, METHODS } from '../methods'
import { MIN_QUESTION_LENGTH, type Activity, type Question } from '../types'
import { pauseAfter, waitForReviews } from './cooldown'
import { reviewWording, wordingKey, type WordingReview } from './wording'

/** How long a question's wording must stay as it is before the AI reads it, so a flurry of saves costs one call. */
const SETTLE_MS = 1200
/** A busy AI service gets this many more tries (each after the shared pause). */
const RETRIES = 2
const STORE_KEY = 'activity-builder:wording:v6'
const MAX_STORED = 400

const hash = (text: string) => {
  let h = 5381
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0
  return (h >>> 0).toString(36)
}

/** What a review depends on: the question's own wording and the wording of the questions before it (it may repeat one of them). */
const reviewKey = (questions: Question[], index: number, context = '') => `${wordingKey(questions[index])}#${hash(questions.slice(0, index).map(wordingKey).join('|'))}#${hash(context)}`
const contextOf = (a: Activity) => `${a.goal}|${a.audienceDescription}`
/** Questions whose Context for AI is reviewed: where an AI moderator probes and this question can be probed. */
const probes = (a: Activity, q: Question) => METHODS[a.method].aiModerator && hasFollowUps(a.method, q.kind) && q.followUps > 0
/** What a question's review depends on besides its wording: the Context for AI and the probe depth, where they apply. */
const probeKey = (a: Activity, q: Question) => (probes(a, q) ? `${q.aiContext.trim()}|${q.followUps}` : '')

/** Reviews remembered across visits, so an activity opened again isn't read again. Storage can fail or be full: the cache then just lives in memory. */
function loadStore(): Map<string, WordingReview> {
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

/** What the effect watches for a question: its wording, plus the Context for AI where that is reviewed. */
const watchKey = (a: Activity, q: Question) => `${wordingKey(q)}|${probeKey(a, q)}`
const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)

/**
 * Asks the AI whether a question's text or options are confusing or badly written, and whether the question repeats an earlier one.
 * It reads every question when an activity is opened, and a question again when the researcher saves new wording for it that meets the length
 * requirement. Reviews are remembered by wording (also across visits), the questions are read one at a time, and a busy service is retried.
 * Notes land on the question and the quality rules show them; nothing is changed without the researcher.
 * With `auto` off nothing is read on its own: `runs` going up (the "Check wording with AI" button) reads every question once, reusing remembered reviews.
 */
export function useWordingCheck(activity: Activity, dispatch: (action: ActivityAction) => void, enabled: boolean, auto = true, runs = 0) {
  /** The wording each question had when last handled (opened with, or checked). */
  const handled = useRef(new Map<string, string>())
  const cache = useRef<Map<string, WordingReview> | null>(null)
  const timers = useRef(new Map<string, number>())
  const queue = useRef<string[]>([])
  const running = useRef(false)
  /** Bumped when another activity is opened: work for the previous one stops. */
  const generation = useRef(0)
  const latest = useRef(activity)
  latest.current = activity
  const openedId = useRef<string | null>(null)

  const checkOne = async (id: string, gen: number) => {
    const questions = latest.current.questions
    const index = questions.findIndex((q) => q.id === id)
    const question = questions[index]
    if (!question || question.text.trim().length < MIN_QUESTION_LENGTH) return
    const key = reviewKey(questions, index, `${contextOf(latest.current)}|${probeKey(latest.current, question)}`)
    handled.current.set(id, watchKey(latest.current, question))
    cache.current ??= loadStore()
    let review = cache.current.get(key)
    for (let attempt = 0; !review && attempt <= RETRIES; attempt++) {
      try {
        await waitForReviews()
        if (gen !== generation.current) return
        review = await reviewWording({ goal: latest.current.goal, audience: latest.current.audienceDescription, welcome: `${latest.current.welcomeTitle ?? ''} ${latest.current.welcome ?? ''}`.trim(), later: questions.slice(index + 1), probing: probes(latest.current, question) ? { aiContext: question.aiContext, followUps: question.followUps } : undefined }, question, questions.slice(0, index))
      } catch (err) {
        // Nothing is made up when the AI can't answer. A busy service gets a couple more tries; after that the wording is simply not reviewed.
        console.error(err)
        // One failed call pauses every background review (a minute after a rate limit), so a busy service isn't hit by a queue of retries.
        pauseAfter(err)
        if (gen !== generation.current) return
      }
    }
    if (!review || gen !== generation.current) return
    cache.current.set(key, review)
    saveStore(cache.current)
    const now = latest.current.questions
    const at = now.findIndex((q) => q.id === id)
    // The researcher may have reworded things while the AI was reading: the answer is for old wording, so it is dropped.
    if (at < 0 || reviewKey(now, at, `${contextOf(latest.current)}|${probeKey(latest.current, now[at])}`) !== key) return
    const q = now[at]
    const updates = { qualityNote: review.text?.note, qualitySuggestion: review.text?.suggestion, qualityKind: review.text?.kind, optionNotes: review.options.length ? review.options : undefined, repeatOf: review.repeatOf, scopeNote: review.scope?.note, contextNote: review.context?.note, contextSuggestion: review.context?.suggestion }
    if (!same([q.qualityNote, q.qualitySuggestion, q.qualityKind, q.optionNotes, q.repeatOf, q.scopeNote, q.contextNote, q.contextSuggestion], [updates.qualityNote, updates.qualitySuggestion, updates.qualityKind, updates.optionNotes, updates.repeatOf, updates.scopeNote, updates.contextNote, updates.contextSuggestion])) dispatch({ type: 'UPDATE_QUESTION', id, updates })
  }

  const runQueue = async (gen: number) => {
    if (running.current) return
    running.current = true
    try {
      while (queue.current.length && gen === generation.current) await checkOne(queue.current.shift()!, gen)
    } finally {
      running.current = false
    }
  }
  const enqueue = (id: string) => {
    if (!queue.current.includes(id)) queue.current.push(id)
    void runQueue(generation.current)
  }

  useEffect(() => {
    if (!enabled || !auto) return
    if (openedId.current !== activity.id) {
      // An activity was opened (or switched to): every question is read once, in order; work for the previous activity stops.
      openedId.current = activity.id
      generation.current += 1
      running.current = false
      queue.current = []
      handled.current.clear()
      timers.current.forEach((t) => window.clearTimeout(t))
      timers.current.clear()
      for (const q of activity.questions) handled.current.set(q.id, watchKey(activity, q))
      activity.questions.forEach((q) => enqueue(q.id))
      return
    }
    for (const q of activity.questions) {
      const key = watchKey(activity, q)
      // A question added later has not been checked yet.
      if (!handled.current.has(q.id)) handled.current.set(q.id, '')
      if (handled.current.get(q.id) === key) continue
      if (q.text.trim().length < MIN_QUESTION_LENGTH) continue
      window.clearTimeout(timers.current.get(q.id))
      timers.current.set(
        q.id,
        window.setTimeout(() => {
          timers.current.delete(q.id)
          enqueue(q.id)
        }, SETTLE_MS),
      )
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activity, dispatch, enabled, auto])

  // The button: every question is read once (a question whose wording was already reviewed costs nothing).
  const lastRun = useRef(runs)
  useEffect(() => {
    if (!enabled || runs === lastRun.current) return
    lastRun.current = runs
    latest.current.questions.forEach((q) => enqueue(q.id))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runs, enabled])

  useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), [])
}
