import { beforeEach, describe, expect, it, vi } from 'vitest'

const generateContent = vi.fn()
vi.mock('@google/genai', () => ({
  GoogleGenAI: class {
    models = { generateContent }
  },
}))

import { handleChat } from '../api/chat.ts'

const valid = { contents: [{ role: 'user', parts: [{ text: 'hi' }] }], systemInstruction: 'be brief', functionDeclarations: [] }

describe('handleChat', () => {
  it('says it is not configured when the server has no key, without calling Google', async () => {
    expect(await handleChat(valid, undefined)).toEqual({ status: 503, body: { error: 'not_configured' } })
    expect(await handleChat(valid, '')).toEqual({ status: 503, body: { error: 'not_configured' } })
  })

  it('rejects malformed or oversized requests before using the key', async () => {
    for (const bad of [
      null,
      'text',
      {},
      { ...valid, contents: [] },
      { ...valid, contents: 'x' },
      { ...valid, systemInstruction: 5 },
      { ...valid, systemInstruction: 'x'.repeat(20_001) },
      { ...valid, functionDeclarations: new Array(21).fill({}) },
      { ...valid, contents: new Array(101).fill({ role: 'user', parts: [] }) },
      { ...valid, contents: [{ role: 'user', parts: [{ text: 'x'.repeat(4_300_000) }] }] },
    ]) {
      expect(await handleChat(bad, 'test-key')).toEqual({ status: 400, body: { error: 'bad_request' } })
    }
  })
})

describe('handleChat talking to Google', () => {
  const upstream = (status: number) => Object.assign(new Error(`status ${status}`), { status })
  beforeEach(() => {
    generateContent.mockReset()
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    vi.useFakeTimers({ shouldAdvanceTime: true })
  })

  it('returns the reply', async () => {
    generateContent.mockResolvedValue({ candidates: [{ content: { role: 'model', parts: [{ text: 'ok' }] } }], text: 'ok', functionCalls: undefined })
    const result = await handleChat(valid, 'test-key')
    expect(result).toEqual({ status: 200, body: { content: { role: 'model', parts: [{ text: 'ok' }] }, text: 'ok', functionCalls: [] } })
    expect(generateContent.mock.calls[0][0].model).toBe('gemini-3.8-flash')
  })

  it('moves to the next model when one is overloaded or too slow, and then succeeds', async () => {
    generateContent.mockRejectedValueOnce(upstream(503)).mockRejectedValueOnce(Object.assign(new Error('timed out'), { name: 'TimeoutError' })).mockResolvedValue({ candidates: [], text: 'ok' })
    expect((await handleChat(valid, 'test-key')).status).toBe(200)
    expect(generateContent.mock.calls.map((c) => c[0].model)).toEqual(['gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.5-flash'])
  })

  it('gives up with a coarse reason when every model is busy, and stops at once for a rejected key or an unknown failure', async () => {
    generateContent.mockRejectedValue(upstream(503))
    expect(await handleChat(valid, 'test-key')).toEqual({ status: 503, body: { error: 'busy' } })
    expect(generateContent).toHaveBeenCalledTimes(3)

    generateContent.mockReset().mockRejectedValue(upstream(429))
    expect((await handleChat(valid, 'test-key')).body).toEqual({ error: 'rate_limited' })
    expect(generateContent).toHaveBeenCalledTimes(3)

    for (const [status, error] of [[403, 'key_rejected'], [418, 'upstream_failed']] as const) {
      generateContent.mockReset().mockRejectedValue(upstream(status))
      expect((await handleChat(valid, 'test-key')).body).toEqual({ error })
      expect(generateContent).toHaveBeenCalledTimes(1)
    }
  })
})
