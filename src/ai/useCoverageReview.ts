import { useEffect, useRef } from 'react'
import type { ActivityAction } from '../state/activityReducer'
import { objectivesOf, type Activity } from '../types'
import { pauseAfter, waitForReviews } from './cooldown'
import { coverageKey, reviewCoverage } from './wording'

const RETRIES = 2

/**
 * Asks the AI whether the questions cover every learning objective. It reads them only when `runs` goes up (an activity just created, or the researcher's click on Run quality check),
 * and not again while the objectives and the questions are what the last review read; the result is kept on the activity. Without a model that answers, the quality check falls back
 * to which objectives have no question linked to them. Nothing is changed without the researcher.
 */
export function useCoverageReview(activity: Activity, dispatch: (action: ActivityAction) => void, enabled: boolean, runs = 0) {
  const latest = useRef(activity)
  latest.current = activity
  const generation = useRef(0)
  const key = coverageKey(activity)
  const ready = objectivesOf(activity).length > 0 && activity.questions.length > 0
  const handledRuns = useRef(runs)

  useEffect(() => {
    if (!enabled || runs === handledRuns.current) return
    // The click is spent whether or not there is anything to read, so later edits never start a review on their own.
    handledRuns.current = runs
    if (!ready || activity.coverageReview?.key === key) return
    const gen = (generation.current += 1)
    const timer = window.setTimeout(async () => {
      for (let attempt = 0; attempt <= RETRIES; attempt++) {
        try {
          await waitForReviews()
          if (gen !== generation.current) return
          const review = await reviewCoverage(latest.current)
          // Changed again while the AI was reading: the answer is for the old objectives or questions.
          if (gen !== generation.current || coverageKey(latest.current) !== review.key) return
          dispatch({ type: 'UPDATE_META', updates: { coverageReview: review } })
          return
        } catch (err) {
          // Nothing is made up when the AI can't answer. A busy service gets a couple more tries.
          console.error(err)
          pauseAfter(err)
          if (gen !== generation.current) return
        }
      }
    }, 0)
    return () => window.clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activity.id, key, enabled, ready, runs])
}
