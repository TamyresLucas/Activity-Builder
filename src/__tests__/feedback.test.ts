import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { handleChat } from '../../api/chat'
import { handleFeedback, parseFeedback } from '../../api/feedback'
import { braintrustFromEnv } from '../../server/braintrust'
import { clearLogProjects } from '../../server/braintrustLog'
import { clearManagedPrompts } from '../../server/prompts'

const env = { BRAINTRUST_API_KEY: 'k', BRAINTRUST_MODEL_LIGHT: 'light-model' }
const ok = (json: unknown) => ({ ok: true, status: 200, json: async () => json, text: async () => '', headers: new Headers() }) as unknown as Response
const fail = (status: number) => ({ ok: false, status, json: async () => ({}), text: async () => '', headers: new Headers() }) as unknown as Response
const ID = '0b9e3a7c-5f1d-4c2a-9e8b-1a2b3c4d5e6f'

/** A fake Braintrust: records the log events and the feedback posted. */
const world = (feedback: () => Response = () => ok({})) => {
  const inserted: Record<string, unknown>[] = []
  const votes: Record<string, unknown>[] = []
  const f = vi.fn(async (url: string, init?: RequestInit) => {
    const u = String(url)
    if (u.includes('/v1/prompt')) return ok({ objects: [] })
    if (u.includes('/v1/project?')) return ok({ objects: [{ id: 'project-1' }] })
    if (u.includes('/v1/project_logs/project-1/insert')) {
      inserted.push(...(JSON.parse(String(init?.body)) as { events: Record<string, unknown>[] }).events)
      return ok({})
    }
    if (u.includes('/v1/project_logs/project-1/feedback')) {
      votes.push(...(JSON.parse(String(init?.body)) as { feedback: Record<string, unknown>[] }).feedback)
      return feedback()
    }
    return ok({ choices: [{ message: { content: 'Hello' } }] })
  })
  vi.stubGlobal('fetch', f)
  return { f, inserted, votes }
}

beforeEach(() => {
  clearManagedPrompts()
  clearLogProjects()
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('thumbs up and down on a reply, sent to Braintrust', () => {
  it('gives an answer the id of its log event, so a vote can be attached to it', async () => {
    const w = world()
    const out = await handleChat({ contents: [{ role: 'user', parts: [{ text: 'hi' }] }], systemInstruction: 'x', functionDeclarations: [], json: false }, braintrustFromEnv(env))
    expect(out.status).toBe(200)
    expect(out.body.logId).toMatch(/^[0-9a-f-]{36}$/)
    expect(w.inserted[0].id).toBe(out.body.logId)
  })

  it('gives no log id when nothing is logged', async () => {
    world()
    const out = await handleChat({ contents: [{ role: 'user', parts: [{ text: 'hi' }] }], systemInstruction: 'x', functionDeclarations: [], json: false }, braintrustFromEnv({ ...env, BRAINTRUST_LOGS: 'off' }))
    expect(out.body.logId).toBeUndefined()
  })

  it('posts a thumbs down as user_rating 0, with the reasons and the words as the comment', async () => {
    const w = world()
    const out = await handleFeedback({ logId: ID, rating: 0, surface: 'intake', reasons: ['Too long', 'Made up', 'Too long'], comment: ' Asked twice. ' }, braintrustFromEnv(env))
    expect(out).toEqual({ status: 200, body: { ok: true } })
    expect(w.votes).toEqual([{ id: ID, scores: { user_rating: 0 }, comment: 'Too long. Asked twice.', metadata: { surface: 'intake', reasons: ['Too long'] }, source: 'external' }])
  })

  it('posts a thumbs up as user_rating 1, with no reasons or comment', async () => {
    const w = world()
    await handleFeedback({ logId: ID, rating: 1, surface: 'chat', reasons: ['Too long'], comment: 'x' }, braintrustFromEnv(env))
    expect(w.votes).toEqual([{ id: ID, scores: { user_rating: 1 }, metadata: { surface: 'chat', reasons: [] }, source: 'external' }])
  })

  it('refuses a malformed vote', () => {
    expect(parseFeedback({ logId: 'not-an-id', rating: 1, surface: 'chat' })).toBeNull()
    expect(parseFeedback({ logId: ID, rating: 2, surface: 'chat' })).toBeNull()
    expect(parseFeedback({ logId: ID, rating: 1, surface: 'elsewhere' })).toBeNull()
    expect(parseFeedback({ logId: ID, rating: 0, surface: 'chat', comment: 'x'.repeat(1001) })).toBeNull()
  })

  it('answers 400 for a bad vote, 503 without logging, 502 when Braintrust refuses it', async () => {
    world(() => fail(500))
    expect((await handleFeedback({ rating: 1 }, braintrustFromEnv(env))).status).toBe(400)
    expect((await handleFeedback({ logId: ID, rating: 1, surface: 'chat' }, braintrustFromEnv({ ...env, BRAINTRUST_LOGS: 'off' }))).status).toBe(503)
    expect((await handleFeedback({ logId: ID, rating: 1, surface: 'chat' }, braintrustFromEnv(env))).status).toBe(502)
  })
})

describe('the vote from the browser', () => {
  it('offers the same reasons the server accepts', async () => {
    const client = await import('../ai/votes')
    const server = await import('../../api/feedback')
    expect([...client.FEEDBACK_REASONS]).toEqual([...server.FEEDBACK_REASONS])
  })

  it('posts the vote to /api/feedback and never throws', async () => {
    const { sendVote } = await import('../ai/votes')
    const f = vi.fn(async () => ok({ ok: true }))
    vi.stubGlobal('fetch', f)
    expect(await sendVote({ logId: ID, rating: 0, surface: 'chat', reasons: ['Too long'] })).toBe(true)
    expect(f).toHaveBeenCalledWith('/api/feedback', expect.objectContaining({ method: 'POST', body: JSON.stringify({ logId: ID, rating: 0, surface: 'chat', reasons: ['Too long'] }) }))
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('offline'))))
    expect(await sendVote({ logId: ID, rating: 1, surface: 'chat' })).toBe(false)
  })

  it('gives the New study reply the log id of the call that wrote it, once', async () => {
    const { noteIntakeLogId, takeIntakeLogId } = await import('../ai/votes')
    noteIntakeLogId(ID)
    expect(takeIntakeLogId()).toBe(ID)
    expect(takeIntakeLogId()).toBeUndefined()
  })
})
