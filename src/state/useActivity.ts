import { useCallback, useEffect, useReducer } from 'react'
import { seedActivity } from '../data/seed'
import { DEFAULT_CAPTION } from '../lib'
import { DEFAULT_QUESTION_MINUTES } from '../methods'
import { activityReducer, type ActivityAction, type ActivityState } from './activityReducer'
import type { Activity, Question, Stimulus } from '../types'

const STORAGE_KEY = 'activity-builder:activity:v1'

/** Stimuli saved before they carried a file get a kind from their name; a video's object URL doesn't outlive the session. */
function restoreStimulus(q: Question): Question {
  const s = q.stimulus as Partial<Stimulus> | undefined
  if (!s?.name) return q.stimulus ? { ...q, stimulus: undefined } : q
  const kind = s.kind ?? (/\.(mp4|mov|webm)$/i.test(s.name) ? 'video' : 'image')
  const url = s.url?.startsWith('blob:') ? undefined : s.url
  return { ...q, stimulus: { name: s.name, size: s.size ?? '', kind, url, caption: s.caption ?? DEFAULT_CAPTION[kind] } }
}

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
          questions: saved.questions.map((q) => restoreStimulus({ ...q, minutes: q.minutes ?? DEFAULT_QUESTION_MINUTES })),
          goodbye: saved.goodbye ?? seed.goodbye,
          method: saved.method ?? seed.method,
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
