import { useCallback, useEffect, useReducer } from 'react'
import { seedActivity } from '../data/seed'
import { activityReducer, type ActivityAction, type ActivityState } from './activityReducer'
import type { Activity } from '../types'

const STORAGE_KEY = 'activity-builder:activity:v1'

function load(): ActivityState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const saved = JSON.parse(raw) as Activity
      // Activities saved before the goodbye message or the message headers existed get the defaults.
      const seed = seedActivity()
      return {
        activity: {
          ...saved,
          goodbye: saved.goodbye ?? seed.goodbye,
          welcomeTitle: saved.welcomeTitle ?? seed.welcomeTitle,
          goodbyeTitle: saved.goodbyeTitle ?? seed.goodbyeTitle,
        },
        past: [],
      }
    }
  } catch {
    /* storage unavailable or corrupt — fall back to seed */
  }
  return { activity: seedActivity(), past: [] }
}

export function useActivity() {
  const [state, dispatch] = useReducer(activityReducer, undefined, load)

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state.activity))
    } catch {
      /* ignore quota / private-mode errors */
    }
  }, [state.activity])

  const reset = useCallback(() => {
    try {
      localStorage.removeItem(STORAGE_KEY)
    } catch {
      /* ignore */
    }
    window.location.reload()
  }, [])

  return {
    activity: state.activity,
    canUndo: state.past.length > 0,
    dispatch: dispatch as (action: ActivityAction) => void,
    reset,
  }
}
