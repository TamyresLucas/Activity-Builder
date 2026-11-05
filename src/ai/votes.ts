/**
 * Thumbs up and down on an AI reply (decided with Zolin, 2026-11-05): each reply from /api/chat carries the id of its log event in Braintrust (`logId`), and a vote is posted to
 * /api/feedback with it, so Braintrust shows the researcher's rating next to the call that wrote the reply.
 */

/** The reasons offered with a thumbs down; the same list as `FEEDBACK_REASONS` in api/feedback.ts (a test keeps them equal). */
export const FEEDBACK_REASONS = ['Misunderstood my goal', 'Wrong questions', 'Too long'] as const
export type FeedbackSurface = 'intake' | 'chat'

export interface Vote {
  logId: string
  rating: 0 | 1
  surface: FeedbackSurface
  reasons?: string[]
  comment?: string
}

/** Posts the vote. Never throws: a vote that cannot be saved is only noted in the console. */
export async function sendVote(vote: Vote): Promise<boolean> {
  try {
    const response = await fetch('/api/feedback', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(vote) })
    return response.ok
  } catch {
    console.error('The vote could not be sent.')
    return false
  }
}

/**
 * The log id of the New study assistant's last model call. The intake reply is assembled far from the call (src/intake/flow.ts), so the call notes its id here and the message takes it;
 * taking clears it, so a later message written by rules never gets an earlier call's id.
 */
let intakeLogId: string | undefined
export const noteIntakeLogId = (id: unknown) => {
  if (typeof id === 'string' && id) intakeLogId = id
}
export const takeIntakeLogId = () => {
  const id = intakeLogId
  intakeLogId = undefined
  return id
}
