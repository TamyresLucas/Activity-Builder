import { beforeEach, describe, expect, it, vi } from 'vitest'

const generateContent = vi.fn()
vi.mock('@google/genai', () => ({
  GoogleGenAI: class {
    models = { generateContent }
  },
}))

import { handleChat } from '../api/chat.ts'
import { fallbackFromEnv, fromOpenAiResponse, toOpenAiMessages, toOpenAiTools } from '../server/qwen.ts'

const config = { apiKey: 'qwen-key', baseUrl: 'https://qwen.example/v1', model: 'qwen/test:free' }
const valid = { contents: [{ role: 'user', parts: [{ text: 'hi' }] }], systemInstruction: 'be brief', functionDeclarations: [] }
const upstream = (status: number) => Object.assign(new Error(`status ${status}`), { status })
const qwenReply = (message: Record<string, unknown>) => ({ ok: true, status: 200, json: async () => ({ choices: [{ message }] }) }) as Response

describe('fallbackFromEnv', () => {
  it('is on only with a key and a model, and defaults the address to OpenRouter', () => {
    expect(fallbackFromEnv({})).toBeUndefined()
    expect(fallbackFromEnv({ QWEN_API_KEY: 'k' })).toBeUndefined()
    expect(fallbackFromEnv({ QWEN_MODEL: 'm' })).toBeUndefined()
    expect(fallbackFromEnv({ QWEN_API_KEY: ' k ', QWEN_MODEL: ' m ' })).toEqual({ apiKey: 'k', model: 'm', baseUrl: 'https://openrouter.ai/api/v1' })
    expect(fallbackFromEnv({ QWEN_API_KEY: 'k', QWEN_MODEL: 'm', QWEN_BASE_URL: 'https://x.test/v1/' })?.baseUrl).toBe('https://x.test/v1')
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
      provider: 'qwen',
    })
  })

  it('drops the reasoning some Qwen models print first, and refuses an empty answer', () => {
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

  it('uses Qwen when Gemini is rate limited, busy, or rejects the key', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(qwenReply({ content: 'from qwen' }))
    for (const status of [429, 503, 403, 500]) {
      generateContent.mockReset()
      generateContent.mockRejectedValue(upstream(status))
      const result = await handleChat(valid, 'g-key', config)
      expect(result, String(status)).toMatchObject({ status: 200, body: { text: 'from qwen', provider: 'qwen' } })
    }
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('https://qwen.example/v1/chat/completions')
    expect((init!.headers as Record<string, string>).authorization).toBe('Bearer qwen-key')
    expect(JSON.parse(String(init!.body)).model).toBe('qwen/test:free')
  })

  it('uses Qwen straight away when there is no Gemini key', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(qwenReply({ content: 'from qwen' }))
    expect(await handleChat(valid, undefined, config)).toMatchObject({ status: 200, body: { provider: 'qwen' } })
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

  it('does not forward a malformed request to the fallback', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch')
    expect(await handleChat({ nope: true }, 'g-key', config)).toEqual({ status: 400, body: { error: 'bad_request' } })
    expect(await handleChat({ nope: true }, undefined, config)).toEqual({ status: 400, body: { error: 'bad_request' } })
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
