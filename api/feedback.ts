/// <reference types="node" />
import type { IncomingMessage, ServerResponse } from 'node:http'
import { sendFeedback } from '../server/braintrustLog.js'
import { braintrustFromEnv, type BraintrustConfig } from '../server/braintrust.js'

/**
 * POST /api/feedback: a researcher's thumbs up or down on one AI reply, attached in Braintrust to the logged call that wrote it (decided with Zolin, 2026-11-05). The browser sends the `logId`
 * that /api/chat returned with the reply; the score is `user_rating` (1 up, 0 down), with the reasons picked and the researcher's words as the comment.
 */

/** The reasons offered with a thumbs down (the chips under the reply). Anything else is dropped. */
export const FEEDBACK_REASONS = ['Misunderstood my goal', 'Wrong questions', 'Too long'] as const
export const MAX_FEEDBACK_COMMENT = 1000
const SURFACES = ['intake', 'chat']
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

export interface FeedbackResult {
  status: number
  body: Record<string, unknown>
}

export interface FeedbackRequest {
  logId: string
  rating: 0 | 1
  surface: string
  reasons: string[]
  comment: string
}

export function parseFeedback(input: unknown): FeedbackRequest | null {
  if (typeof input !== 'object' || input === null) return null
  const { logId, rating, surface, reasons, comment } = input as Record<string, unknown>
  if (typeof logId !== 'string' || !UUID.test(logId)) return null
  if (rating !== 0 && rating !== 1) return null
  if (typeof surface !== 'string' || !SURFACES.includes(surface)) return null
  if (comment !== undefined && (typeof comment !== 'string' || comment.length > MAX_FEEDBACK_COMMENT)) return null
  const picked = Array.isArray(reasons) ? reasons.filter((r): r is string => (FEEDBACK_REASONS as readonly unknown[]).includes(r)) : []
  return { logId, rating, surface, reasons: rating === 0 ? [...new Set(picked)] : [], comment: rating === 0 && typeof comment === 'string' ? comment.trim() : '' }
}

export async function handleFeedback(input: unknown, braintrust?: BraintrustConfig, fetchImpl: typeof fetch = fetch): Promise<FeedbackResult> {
  const vote = parseFeedback(input)
  if (!vote) return { status: 400, body: { error: 'bad_request' } }
  if (!braintrust?.log) return { status: 503, body: { error: 'not_configured' } }
  const comment = [vote.reasons.join('; '), vote.comment].filter(Boolean).join('. ')
  const ok = await sendFeedback(braintrust, { id: vote.logId, rating: vote.rating, comment, metadata: { surface: vote.surface, reasons: vote.reasons } }, fetchImpl)
  return ok ? { status: 200, body: { ok: true } } : { status: 502, body: { error: 'not_saved' } }
}

function send(res: ServerResponse, { status, body }: FeedbackResult) {
  res.statusCode = status
  res.setHeader('content-type', 'application/json')
  res.setHeader('cache-control', 'no-store')
  res.end(JSON.stringify(body))
}

/** Vercel entry point: POST /api/feedback, from the app itself only. */
export default async function handler(req: IncomingMessage & { body?: unknown }, res: ServerResponse) {
  if (req.method !== 'POST') return send(res, { status: 405, body: { error: 'method_not_allowed' } })
  const origin = req.headers.origin
  if (origin && new URL(origin).host !== req.headers.host) return send(res, { status: 403, body: { error: 'forbidden' } })
  return send(res, await handleFeedback(req.body, braintrustFromEnv(process.env)))
}
