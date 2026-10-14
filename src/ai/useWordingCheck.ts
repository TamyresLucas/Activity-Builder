import { useEffect, useRef } from 'react'
import type { ActivityAction } from '../state/activityReducer'
import { MIN_QUESTION_LENGTH, type Activity } from '../types'
import { reviewWording, wordingKey, type WordingReview } from './wording'

/** How long a question's wording must stay as it is before the AI reads it, so a flurry of saves costs one call. */
const SETTLE_MS = 1200
/** A busy AI service gets this many more tries, this long apart. */
const RETRIES = 2
const RETRY_MS = 6000

/**
 * Asks the AI whether a question's text or options are confusing or badly written, once the researcher has saved wording that is new
 * (never for the questions an activity opened with). A review is remembered by the wording, so going back to wording the AI already
 * read costs nothing. Notes land on the question, and the quality rules show them; nothing is changed without the researcher.
 */
export function useWordingCheck(activity: Activity, dispatch: (action: ActivityAction) => void, enabled: boolean) {
  /** The wording each question had when last handled (opened with, or checked). */
  const handled = useRef(new Map<string, string>())
  const cache = useRef(new Map<string, WordingReview>())
  const timers = useRef(new Map<string, number>())
  const latest = useRef(activity)
  latest.current = activity
  /** The activity whose questions are the baseline. */
  const baselineOf = useRef<string | null>(null)

  useEffect(() => {
    if (baselineOf.current !== activity.id) {
      // An activity was opened (or switched to): its questions as they are are the baseline, and nothing pending belongs to the previous one.
      baselineOf.current = activity.id
      handled.current.clear()
      timers.current.forEach((t) => window.clearTimeout(t))
      timers.current.clear()
      activity.questions.forEach((q) => handled.current.set(q.id, wordingKey(q)))
      return
    }
    if (!enabled) return
    for (const q of activity.questions) {
      const key = wordingKey(q)
      // A question added after the baseline has not been checked yet.
      if (!handled.current.has(q.id)) handled.current.set(q.id, '')
      if (handled.current.get(q.id) === key) continue
      if (q.text.trim().length < MIN_QUESTION_LENGTH) continue
      window.clearTimeout(timers.current.get(q.id))
      const run = (attempt: number) => async () => {
        timers.current.delete(q.id)
        const current = latest.current.questions.find((x) => x.id === q.id)
        if (!current || wordingKey(current) !== key) return
        handled.current.set(q.id, key)
        try {
          const review = cache.current.get(key) ?? (await reviewWording(latest.current.goal, current))
          cache.current.set(key, review)
          const now = latest.current.questions.find((x) => x.id === q.id)
          // The researcher may have reworded it while the AI was reading: the answer is for old wording, so it is dropped.
          if (!now || wordingKey(now) !== key) return
          dispatch({
            type: 'UPDATE_QUESTION',
            id: q.id,
            updates: { qualityNote: review.text?.note, qualitySuggestion: review.text?.suggestion, optionNotes: review.options.length ? review.options : undefined },
          })
        } catch (err) {
          // Nothing is made up when the AI can't answer. A busy service gets a couple more tries; after that the wording is simply not reviewed.
          console.error(err)
          if (attempt < RETRIES) timers.current.set(q.id, window.setTimeout(run(attempt + 1), RETRY_MS))
        }
      }
      timers.current.set(q.id, window.setTimeout(run(0), SETTLE_MS))
    }
  }, [activity, dispatch, enabled])

  useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), [])
}
