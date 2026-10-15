import { useCallback, useState } from 'react'

const KEY = 'activity-builder:ai-review-auto:v1'

const load = () => {
  try {
    return localStorage.getItem(KEY) === 'on'
  } catch {
    return false
  }
}

/** Whether the AI reviews wording on its own as the researcher edits (off by default), and a counter the "Check wording with AI" button bumps to run a review once. */
export interface AiReviewMode {
  auto: boolean
  setAuto: (on: boolean) => void
  /** Bumped by each click on "Check wording with AI". */
  runs: number
  run: () => void
}

export function useAiReviewMode(): AiReviewMode {
  const [auto, setAutoState] = useState(load)
  const [runs, setRuns] = useState(0)
  const setAuto = useCallback((on: boolean) => {
    setAutoState(on)
    try {
      localStorage.setItem(KEY, on ? 'on' : 'off')
    } catch {
      /* storage unavailable */
    }
  }, [])
  const run = useCallback(() => setRuns((n) => n + 1), [])
  return { auto, setAuto, runs, run }
}
