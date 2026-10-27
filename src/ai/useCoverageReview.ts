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
  // An objective no question is linked to gets the AI's recommended question without waiting for the button: the objectives card shows that recommendation, not a plain note.
  const unlinked = objectivesOf(activity).some((o) => !activity.questions.some((q) => q.objectiveId === o.id))
  const autoRead = enabled && ready && unlinked && activity.coverageReview?.key !== key && activity.coverageFailedKey !== key
  // A study opened with questions that serve no objective (made before, or by another route) gets them linked once per visit, without the button: only a question the researcher adds by hand
  // after that waits for Run quality check. A reading from before the AI linked questions is read again for this.
  const openedWith = useRef(new Set<string>())
  const reading = activity.coverageReview?.key === key ? activity.coverageReview : undefined
  const openRead = enabled && ready && activity.questions.some((q) => !q.objectiveId) && !openedWith.current.has(activity.id) && !reading?.assignments && activity.coverageFailedKey !== key

  useEffect(() => {
    if (!enabled) return
    const clicked = runs !== handledRuns.current
    // The click is spent whether or not there is anything to read.
    handledRuns.current = runs
    if (!(clicked || autoRead || openRead) || !ready || reading?.assignments) return
    const gen = (generation.current += 1)
    const timer = window.setTimeout(async () => {
      // Spent once it starts (a change before then only moves it).
      if (openRead) openedWith.current.add(latest.current.id)
      for (let attempt = 0; attempt <= RETRIES; attempt++) {
        try {
          await waitForReviews()
          if (gen !== generation.current) return
          const review = await reviewCoverage(latest.current)
          // Changed again while the AI was reading: the answer is for the old objectives or questions.
          if (gen !== generation.current || coverageKey(latest.current) !== review.key) return
          // Questions that served no objective are linked to the one the AI found (the researcher is not asked to); one it found to serve none stays unlinked and is flagged as out of scope.
          for (const a of review.assignments ?? []) {
            const q = latest.current.questions.find((x) => x.id === a.questionId)
            if (q && !q.objectiveId && a.objectiveId) dispatch({ type: 'UPDATE_QUESTION', id: q.id, updates: { objectiveId: a.objectiveId } })
          }
          dispatch({ type: 'UPDATE_META', updates: { coverageReview: review } })
          return
        } catch (err) {
          // Nothing is made up when the AI can't answer. A busy service gets a couple more tries.
          console.error(err)
          pauseAfter(err)
          if (gen !== generation.current) return
        }
      }
      // No model answered: the rules' plain note stands in for these objectives and questions, and the AI is not asked again until they change.
      if (gen === generation.current) dispatch({ type: 'UPDATE_META', updates: { coverageFailedKey: coverageKey(latest.current) } })
    }, clicked ? 0 : 1500)
    return () => window.clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activity.id, key, enabled, ready, runs, autoRead, openRead])
}
