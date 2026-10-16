import { beforeEach, describe, expect, it, vi } from 'vitest'

const generateContent = vi.fn()
vi.mock('@google/genai', () => ({
  GoogleGenAI: class {
    models = { generateContent }
  },
}))

import { handleChat } from '../api/chat.ts'
import { fallbackFromEnv, fromOpenAiResponse, isFreeModel, toOpenAiMessages, toOpenAiTools } from '../server/openrouter.ts'

const config = { apiKey: 'or-key', baseUrl: 'https://fallback.example/v1', models: ['qwen/test:free'] }
const valid = { contents: [{ role: 'user', parts: [{ text: 'hi' }] }], systemInstruction: 'be brief', functionDeclarations: [] }
const upstream = (status: number) => Object.assign(new Error(`status ${status}`), { status })
const qwenReply = (message: Record<string, unknown>) => ({ ok: true, status: 200, json: async () => ({ choices: [{ message }] }) }) as Response

describe('fallbackFromEnv', () => {
  beforeEach(() => vi.spyOn(console, 'warn').mockImplementation(() => undefined))

  it('is on only with a key and a model, and defaults the address to OpenRouter', () => {
    expect(fallbackFromEnv({})).toBeUndefined()
    expect(fallbackFromEnv({ OPENROUTER_API_KEY: 'k' })).toBeUndefined()
    expect(fallbackFromEnv({ OPENROUTER_MODELS: 'a:free' })).toBeUndefined()
    expect(fallbackFromEnv({ OPENROUTER_API_KEY: ' k ', OPENROUTER_MODELS: ' a:free , b:free ' })).toEqual({ apiKey: 'k', models: ['a:free', 'b:free'], baseUrl: 'https://openrouter.ai/api/v1' })
  })

  it('still reads the older Qwen names', () => {
    expect(fallbackFromEnv({ QWEN_API_KEY: 'k', QWEN_MODEL: 'qwen/x:free' })).toEqual({ apiKey: 'k', models: ['qwen/x:free'], baseUrl: 'https://openrouter.ai/api/v1' })
  })

  it('calls only free models on OpenRouter: a paid one is dropped, and with none left the fallback stays off', () => {
    expect(isFreeModel('qwen/qwen3-coder:free')).toBe(true)
    expect(isFreeModel('openrouter/free')).toBe(true)
    expect(isFreeModel('anthropic/claude-sonnet-4')).toBe(false)
    expect(fallbackFromEnv({ OPENROUTER_API_KEY: 'k', OPENROUTER_MODELS: 'anthropic/claude-sonnet-4,qwen/x:free' })?.models).toEqual(['qwen/x:free'])
    expect(fallbackFromEnv({ OPENROUTER_API_KEY: 'k', OPENROUTER_MODELS: 'openai/gpt-5' })).toBeUndefined()
  })

  it('leaves the model names alone on another service, whose pricing is not OpenRouter\'s', () => {
    expect(fallbackFromEnv({ OPENROUTER_API_KEY: 'k', OPENROUTER_MODELS: 'qwen-plus', OPENROUTER_BASE_URL: 'https://x.test/v1/' })).toEqual({ apiKey: 'k', models: ['qwen-plus'], baseUrl: 'https://x.test/v1' })
  })
})

describe('the request in OpenAI format', () => {
  it('writes the tools with lower-case schema types', () => {
    const tools = toOpenAiTools([{ name: 'add_question', description: 'Add one.', parameters: { type: 'OBJECT', properties: { text: { type: 'STRING' }, options: { type: 'ARRAY', items: { type: 'STRING' } } }, required: ['text'] } }] as never)
    expect(tools[0]).toEqual({ type: 'function', function: { name: 'add_question', description: 'Add one.', parameters: { type: 'object', properties: { text: { type: 'string' }, options: { type: 'array', items: { type: 'string' } } }, required: ['text'] } } })
  })

  it('turns the conversation into messages, pairing each function response with its call', () => {
    const messages = toOpenAiMessages('system text', [
      { role: 'user', parts: [{ text: 'Add a question' }] },
      { role: 'model', parts: [{ text: 'Sure.' }, { functionCall: { name: 'add_question', args: { text: 'Why?' } } }, { functionCall: { name: 'add_question', args: { text: 'How?' } } }] },
      { role: 'user', parts: [{ functionResponse: { name: 'add_question', response: { ok: 1 } } }, { functionResponse: { name: 'add_question', response: { ok: 2 } } }] },
      { role: 'user', parts: [{ text: 'Thanks' }] },
    ])!
    expect(messages.map((m) => m.role)).toEqual(['system', 'user', 'assistant', 'tool', 'tool', 'user'])
    const calls = messages[2].tool_calls!
    expect(calls.map((c) => [c.id, c.function.name, c.function.arguments])).toEqual([['call_0', 'add_question', '{"text":"Why?"}'], ['call_1', 'add_question', '{"text":"How?"}']])
    expect(messages.slice(3, 5).map((m) => [m.tool_call_id, m.content])).toEqual([['call_0', '{"ok":1}'], ['call_1', '{"ok":2}']])
  })

  it('gives up on a conversation with an attached file, which the fallback cannot read', () => {
    expect(toOpenAiMessages('s', [{ role: 'user', parts: [{ inlineData: { mimeType: 'application/pdf', data: 'AAA' } }] }])).toBeNull()
  })
})

describe('the answer back in the app\'s format', () => {
  it('reads the text and the tool calls, and builds the model turn for the history', () => {
    const result = fromOpenAiResponse({ choices: [{ message: { content: 'Done.', tool_calls: [{ function: { name: 'add_question', arguments: '{"text":"Why?"}' } }] } }] })!
    expect(result.status).toBe(200)
    expect(result.body).toEqual({
      content: { role: 'model', parts: [{ text: 'Done.' }, { functionCall: { name: 'add_question', args: { text: 'Why?' } } }] },
      text: 'Done.',
      functionCalls: [{ name: 'add_question', args: { text: 'Why?' } }],
      provider: 'openrouter',
    })
    expect(fromOpenAiResponse({ choices: [{ message: { content: 'ok' } }] }, 'a:free')?.body.model).toBe('a:free')
  })

  it('drops the reasoning some models print first, and refuses an empty answer', () => {
    expect(fromOpenAiResponse({ choices: [{ message: { content: '<think>hmm\nlet me see</think>{"ok":true}' } }] })?.body.text).toBe('{"ok":true}')
    expect(fromOpenAiResponse({ choices: [{ message: { content: '  ' } }] })).toBeNull()
    expect(fromOpenAiResponse({})).toBeNull()
  })
})

describe('the fallback rule', () => {
  beforeEach(() => {
    generateContent.mockReset()
    vi.restoreAllMocks()
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
  })

  it('does not touch the fallback while Gemini answers', async () => {
    generateContent.mockResolvedValue({ candidates: [], text: 'gemini', functionCalls: undefined })
    const fetchMock = vi.spyOn(globalThis, 'fetch')
    const result = await handleChat(valid, 'g-key', config)
    expect(result.body.text).toBe('gemini')
    expect(result.body.provider).toBeUndefined()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('uses the free models when Gemini is rate limited, busy, or rejects the key', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(qwenReply({ content: 'from qwen' }))
    for (const status of [429, 503, 403, 500]) {
      generateContent.mockReset()
      generateContent.mockRejectedValue(upstream(status))
      const result = await handleChat(valid, 'g-key', config)
      expect(result, String(status)).toMatchObject({ status: 200, body: { text: 'from qwen', provider: 'openrouter', model: 'qwen/test:free' } })
    }
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('https://fallback.example/v1/chat/completions')
    expect((init!.headers as Record<string, string>).authorization).toBe('Bearer or-key')
    expect(JSON.parse(String(init!.body)).model).toBe('qwen/test:free')
  })

  it('uses the free models straight away when there is no Gemini key', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(qwenReply({ content: 'from qwen' }))
    expect(await handleChat(valid, undefined, config)).toMatchObject({ status: 200, body: { provider: 'openrouter' } })
    expect(generateContent).not.toHaveBeenCalled()
  })

  it('reports Gemini\'s own reason when the fallback is off, fails or is rate limited too', async () => {
    generateContent.mockRejectedValue(upstream(429))
    expect(await handleChat(valid, 'g-key')).toEqual({ status: 429, body: { error: 'rate_limited' } })
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({ ok: false, status: 429 } as Response)
    expect(await handleChat(valid, 'g-key', config)).toEqual({ status: 429, body: { error: 'rate_limited' } })
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('network'))
    expect(await handleChat(valid, 'g-key', config)).toEqual({ status: 429, body: { error: 'rate_limited' } })
  })

  it('tries the next free model when one is busy, in the order listed, and stops at the first answer', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce({ ok: false, status: 429 } as Response)
      .mockResolvedValueOnce(qwenReply({ content: '  ' }))
      .mockResolvedValueOnce(qwenReply({ content: 'third answered' }))
    generateContent.mockRejectedValue(upstream(429))
    const result = await handleChat(valid, 'g-key', { ...config, models: ['a:free', 'b:free', 'c:free', 'd:free'] })
    expect(result).toMatchObject({ status: 200, body: { text: 'third answered', model: 'c:free' } })
    expect(fetchMock.mock.calls.map(([, init]) => JSON.parse(String(init!.body)).model)).toEqual(['a:free', 'b:free', 'c:free'])
  })

  it('says when AI is available again only when Gemini and the free models are all out for the day', async () => {
    const dailyGemini = Object.assign(new Error('Quota exceeded: limit: 20\nPlease retry in 6h57m36s.'), { status: 429 })
    const dailyOpenRouter = (reset: number) =>
      ({ ok: false, status: 429, headers: { get: (n: string) => (n === 'x-ratelimit-reset' ? String(reset) : null) }, text: async () => '{"error":{"message":"Rate limit exceeded: free-models-per-day."}}' }) as unknown as Response
    const geminiReset = Date.now() + (6 * 3600 + 57 * 60 + 36) * 1000
    generateContent.mockRejectedValue(dailyGemini)

    // Free models out for the day too: the earlier of the two resets is when something is available again.
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(dailyOpenRouter(Date.now() + 3 * 3600 * 1000))
    const both = await handleChat(valid, 'g-key', config)
    expect(both.status).toBe(429)
    expect(both.body.error).toBe('daily_limit')
    expect(Math.abs(Number(both.body.resetAt) - (Date.now() + 3 * 3600 * 1000))).toBeLessThan(5000)

    // A daily 429 from OpenRouter ends the attempt (the free models share one allowance): the other models are not tried.
    expect(vi.mocked(globalThis.fetch)).toHaveBeenCalledTimes(1)

    // Free models only busy: not a daily limit.
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({ ok: false, status: 429, headers: { get: () => null }, text: async () => '{"error":{"message":"busy"}}' } as unknown as Response)
    expect(await handleChat(valid, 'g-key', config)).toEqual({ status: 429, body: { error: 'rate_limited' } })

    // No fallback set up: Gemini's own daily limit is enough, once every Gemini model is out.
    const alone = await handleChat(valid, 'g-key')
    expect(alone.body.error).toBe('daily_limit')
    expect(Math.abs(Number(alone.body.resetAt) - geminiReset)).toBeLessThan(5000)

    // One Gemini model out for a short while only: not a daily limit.
    generateContent.mockRejectedValueOnce(dailyGemini).mockRejectedValue(Object.assign(new Error('Please retry in 12s.'), { status: 429 }))
    expect((await handleChat(valid, 'g-key')).body.error).toBe('rate_limited')
  })

  it('does not forward a malformed request to the fallback', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch')
    expect(await handleChat({ nope: true }, 'g-key', config)).toEqual({ status: 400, body: { error: 'bad_request' } })
    expect(await handleChat({ nope: true }, undefined, config)).toEqual({ status: 400, body: { error: 'bad_request' } })
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
