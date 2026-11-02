import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { handleChat } from '../api/chat.ts'
import { braintrustFromEnv } from '../server/braintrust.ts'
import { clearManagedPrompts } from '../server/prompts.ts'

const valid = { contents: [{ role: 'user', parts: [{ text: 'hi' }] }], systemInstruction: 'be brief', functionDeclarations: [] }
const config = braintrustFromEnv({ BRAINTRUST_API_KEY: 'k', BRAINTRUST_MODEL_LIGHT: 'light-model', BRAINTRUST_LOGS: 'off' })!
const ok = (json: unknown) => ({ ok: true, status: 200, json: async () => json, text: async () => '', headers: new Headers() }) as unknown as Response
const fail = (status: number) => ({ ok: false, status, json: async () => ({}), text: async () => '', headers: new Headers() }) as unknown as Response
const reply = (text: string) => ok({ choices: [{ message: { content: text } }] })

beforeEach(() => {
  clearManagedPrompts()
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
})
afterEach(() => vi.unstubAllGlobals())

describe('handleChat', () => {
  it('says it is not configured when the server has no Braintrust key, without calling anything', async () => {
    const f = vi.fn()
    vi.stubGlobal('fetch', f)
    expect(await handleChat(valid, undefined)).toEqual({ status: 503, body: { error: 'not_configured' } })
    expect(f).not.toHaveBeenCalled()
  })

  it('rejects malformed or oversized requests before using the key', async () => {
    const f = vi.fn()
    vi.stubGlobal('fetch', f)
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
      expect(await handleChat(bad, config)).toEqual({ status: 400, body: { error: 'bad_request' } })
    }
    expect(f).not.toHaveBeenCalled()
  })
})

describe('handleChat talking to Braintrust', () => {
  it('returns the reply of the model of its class', async () => {
    const f = vi.fn(async (url: string) => (String(url).includes('/v1/prompt') ? ok({ objects: [] }) : reply('ok')))
    vi.stubGlobal('fetch', f)
    const out = await handleChat(valid, config)
    expect(out).toMatchObject({ status: 200, body: { text: 'ok', provider: 'braintrust', model: 'light-model' } })
  })

  it('is busy when the model fails, and tries no other provider', async () => {
    const f = vi.fn(async (url: string) => (String(url).includes('/v1/prompt') ? ok({ objects: [] }) : fail(503)))
    vi.stubGlobal('fetch', f)
    expect(await handleChat(valid, config)).toEqual({ status: 503, body: { error: 'busy' } })
    expect(f.mock.calls.filter(([u]) => String(u).includes('/chat/completions'))).toHaveLength(1)
  })

  it('is not configured when no model is saved for the prompt or its class', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ok({ objects: [] })))
    const noModel = braintrustFromEnv({ BRAINTRUST_API_KEY: 'k', BRAINTRUST_LOGS: 'off' })!
    expect(await handleChat(valid, noModel)).toEqual({ status: 503, body: { error: 'not_configured' } })
  })

  it('sends an attached PDF to the model as a file, so a PDF no longer needs Gemini', async () => {
    const f = vi.fn(async (url: string, _init?: RequestInit) => (String(url).includes('/v1/prompt') ? ok({ objects: [] }) : reply('{"ok":true}')))
    vi.stubGlobal('fetch', f)
    const withPdf = { ...valid, contents: [{ role: 'user', parts: [{ text: 'build my study' }, { inlineData: { mimeType: 'application/pdf', data: 'AAAA' } }] }] }
    expect((await handleChat(withPdf, config)).status).toBe(200)
    const call = f.mock.calls.find(([u]) => String(u).includes('/chat/completions'))!
    const sent = JSON.parse(String(call[1]?.body))
    expect(sent.messages[1].content).toEqual([{ type: 'text', text: 'build my study' }, { type: 'file', file: { filename: 'attachment.pdf', file_data: 'data:application/pdf;base64,AAAA' } }])
  })

  it('does not send a file it cannot read, and says the AI is busy', async () => {
    const f = vi.fn(async (url: string) => (String(url).includes('/v1/prompt') ? ok({ objects: [] }) : reply('x')))
    vi.stubGlobal('fetch', f)
    const odd = { ...valid, contents: [{ role: 'user', parts: [{ inlineData: { mimeType: 'application/zip', data: 'AAAA' } }] }] }
    expect(await handleChat(odd, config)).toEqual({ status: 503, body: { error: 'busy' } })
    expect(f.mock.calls.some(([u]) => String(u).includes('/chat/completions'))).toBe(false)
  })
})
