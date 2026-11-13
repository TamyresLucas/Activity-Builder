import { useEffect, useRef } from 'react'
import type { ActivityAction } from '../state/activityReducer'
import type { Activity } from '../types'
import { pauseAfter, waitForReviews } from './cooldown'
import { messagesKey, reviewMessages } from './wording'

const RETRIES = 2

/**
 * Asks the AI how the welcome and goodbye messages (headers and paragraphs) could better suit the research goal and the audience profile.
 * It reads them only when `runs` goes up (an activity just created, or the researcher's click on Run quality check), and not again while their wording and the
 * goal are what the last review read; the result is kept on the activity. Nothing is changed without the researcher.
 */
export function useMessageReview(activity: Activity, dispatch: (action: ActivityAction) => void, enabled: boolean, runs = 0) {
  const latest = useRef(activity)
  latest.current = activity
  const generation = useRef(0)
  const key = messagesKey(activity)
  const ready = activity.goal.trim() !== '' && activity.audienceDescription.trim() !== ''
  // A review runs when the button was clicked since the last one handled.
  const handledRuns = useRef(runs)

  useEffect(() => {
    if (!enabled || runs === handledRuns.current) return
    // The click is spent whether or not there is anything to read, so later edits never start a review on their own.
    handledRuns.current = runs
    // Messages the app wrote and nobody edited are not reviewed: their notes would not show (`onUneditedAiContent`).
    const appWritten = activity.aiWritten?.includes('welcome') && activity.aiWritten?.includes('goodbye')
    if (!ready || appWritten || activity.messageReview?.key === key) return
    const gen = (generation.current += 1)
    const timer = window.setTimeout(async () => {
      for (let attempt = 0; attempt <= RETRIES; attempt++) {
        try {
          await waitForReviews()
          if (gen !== generation.current) return
          const review = await reviewMessages(latest.current)
          // Reworded again while the AI was reading: the answer is for old text.
          if (gen !== generation.current || messagesKey(latest.current) !== review.key) return
          dispatch({ type: 'UPDATE_META', updates: { messageReview: review } })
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
    // The review depends on the activity's identity and the key of its text, not on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activity.id, key, enabled, ready, runs])
}
