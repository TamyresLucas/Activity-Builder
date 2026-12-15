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

/**
 * A message asking for the questions to be reviewed or checked ("review my questions", "can you check the questions?", "run a quality check"), or just "review" (first release has no
 * Review study button, so the researcher replies "review"; Tamy, 2026-12-15): read by rules, no model call.
 */
export const isReviewRequest = (text: string): boolean => {
  const t = text.trim().toLowerCase()
  if (/^(?:please\s+)?(?:(?:run|do|start)\s+(?:a\s+)?)?review(?:\s+(?:it|this|please|now))?\s*[.!]*$/.test(t)) return true
  return t.length <= 120 && (/\b(review|check|audit|look over|go over)\b.{0,40}\b(questions?|study|guide|interview)\b/.test(t) || /\bquality check\b/.test(t))
}

