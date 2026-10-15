import { useCallback, useState } from 'react'

/**
 * The AI wording review never runs on its own while the researcher edits. It runs once when an activity is first created, and each time the researcher
 * clicks Run quality check: `run` bumps `runs`, which the review hooks watch.
 */
export interface AiReviewMode {
  runs: number
  run: () => void
}

export function useAiReviewMode(): AiReviewMode {
  const [runs, setRuns] = useState(0)
  const run = useCallback(() => setRuns((n) => n + 1), [])
  return { runs, run }
}
