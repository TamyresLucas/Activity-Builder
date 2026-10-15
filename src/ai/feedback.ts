/** A thumbs up or down the researcher gave to something the AI inferred (marked Inferred). It teaches the AI what to infer next time. */
export interface Feedback {
  /** What was inferred, in words ("Context for AI for the question “Why did you subscribe?”"). */
  subject: string
  value: string
  rating: 'up' | 'down'
  /** A thumbs down comes with what the researcher wanted instead. */
  wanted?: string
  at: number
}

const KEY = 'activity-builder:feedback:v1'
const MAX_STORED = 60
const HINTS_PER_RATING = 6

function load(): Feedback[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '[]') as Feedback[]
    return Array.isArray(raw) ? raw : []
  } catch {
    return []
  }
}

/** Remembers a rating (kept in this browser; storage can fail, then the rating just isn't remembered). */
export function recordFeedback(feedback: Omit<Feedback, 'at'>) {
  try {
    localStorage.setItem(KEY, JSON.stringify([...load(), { ...feedback, at: Date.now() }].slice(-MAX_STORED)))
  } catch {
    /* storage unavailable or full */
  }
}

const clip = (text: string, max = 140) => (text.length > max ? `${text.slice(0, max - 1)}…` : text)

/** What the researcher has confirmed and rejected lately, as a block the AI reads before it infers: empty when there is no feedback yet. */
export function feedbackHints(entries: Feedback[] = load()): string {
  const recent = (rating: Feedback['rating']) => entries.filter((f) => f.rating === rating).slice(-HINTS_PER_RATING)
  const line = (f: Feedback) => `- ${clip(f.subject, 90)}: ${clip(f.value)}${f.wanted ? ` (they wanted instead: ${clip(f.wanted)})` : ''}`
  const up = recent('up')
  const down = recent('down')
  if (!up.length && !down.length) return ''
  return [
    '',
    'What this researcher has told you about your earlier inferences (learn from it: infer more like the confirmed ones and less like the rejected ones):',
    ...(up.length ? ['Confirmed (thumbs up):', ...up.map(line)] : []),
    ...(down.length ? ['Rejected (thumbs down):', ...down.map(line)] : []),
  ].join('\n')
}
