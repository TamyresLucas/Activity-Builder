import { useEffect, useRef } from 'react'
import type { ActivityAction } from '../state/activityReducer'
import type { Activity } from '../types'
import { loadStore, runWordingReview } from './wordingRun'
import type { WordingReview } from './wording'

/**
 * Asks the AI whether a question's text or options are confusing or badly written, and whether the question repeats an earlier one.
 * Nothing is read on its own: `runs` going up (an activity just created, or the researcher's click on Run quality check) reads every question once, all the ones not
 * remembered in a single request. Reviews are remembered by wording (also across visits), so a question whose wording was already reviewed costs nothing, and a busy service is retried.
 * Notes land on the question and the quality rules show them; nothing is changed without the researcher.
 */
export function useWordingCheck(activity: Activity, dispatch: (action: ActivityAction) => void, enabled: boolean, runs = 0) {
  /** The wording each question had when last handled (opened with, or checked). */
  const handled = useRef(new Map<string, string>())
  const cache = useRef<Map<string, WordingReview> | null>(null)
  const queue = useRef<string[]>([])
  const running = useRef(false)
  /** Bumped when another activity is opened: work for the previous one stops. */
  const generation = useRef(0)
  const latest = useRef(activity)
  latest.current = activity
  const openedId = useRef<string | null>(null)

  const runQueue = async (gen: number) => {
    if (running.current) return
    running.current = true
    try {
      while (queue.current.length && gen === generation.current) {
        cache.current ??= loadStore()
        await runWordingReview({ ids: queue.current.splice(0), current: () => gen === generation.current, latest: () => latest.current, cache: cache.current, dispatch, handled: (id, watched) => handled.current.set(id, watched) })
      }
    } finally {
      running.current = false
    }
  }
  // Another activity was opened: work for the previous one stops.
  useEffect(() => {
    if (openedId.current === activity.id) return
    openedId.current = activity.id
    generation.current += 1
    running.current = false
    queue.current = []
    handled.current.clear()
  }, [activity.id])

  // The button (or a new activity): every question is read once.
  const lastRun = useRef(runs)
  useEffect(() => {
    if (!enabled || runs === lastRun.current) return
    lastRun.current = runs
    // All of them are queued before the run starts, so they go out together.
    for (const q of latest.current.questions) if (!queue.current.includes(q.id)) queue.current.push(q.id)
    void runQueue(generation.current)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runs, enabled])
}
