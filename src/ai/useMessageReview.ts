import { useEffect, useRef } from 'react'
import type { ActivityAction } from '../state/activityReducer'
import type { Activity } from '../types'
import { pauseAfter, waitForReviews } from './cooldown'
import { messagesKey, reviewMessages } from './wording'

const SETTLE_MS = 3000
const RETRIES = 2

/**
 * Asks the AI how the welcome and goodbye messages (headers and paragraphs) could better suit the research goal and the target audience.
 * It reads them when an activity is opened and again once their wording or the goal has been saved differently; the result is kept on the
 * activity, so reopening it costs nothing. Nothing is changed without the researcher.
 */
export function useMessageReview(activity: Activity, dispatch: (action: ActivityAction) => void, enabled: boolean) {
  const latest = useRef(activity)
  latest.current = activity
  const generation = useRef(0)
  const key = messagesKey(activity)
  const ready = activity.goal.trim() !== '' && activity.audienceDescription.trim() !== ''

  useEffect(() => {
    if (!enabled || !ready || activity.messageReview?.key === key) return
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
    }, SETTLE_MS)
    return () => window.clearTimeout(timer)
    // The review depends on the activity's identity and the key of its text, not on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activity.id, key, enabled, ready])
}
