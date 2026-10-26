import { describe, expect, it, vi } from 'vitest'
import { handleChat } from '../api/chat.js'
import { askFallbacks, fallbacksFromEnv, groqFromEnv } from '../server/openrouter.js'
import { groqDailyReset } from '../server/limits.js'

const request = { contents: [{ role: 'user', parts: [{ text: 'hi' }] }], systemInstruction: 's', functionDeclarations: [] }
const body = { contents: request.contents, systemInstruction: 's', functionDeclarations: [], json: true }
const groq = { apiKey: 'g', baseUrl: 'https://api.groq.com/openai/v1', models: ['openai/gpt-oss-120b'], name: 'groq' as const }
const router = { apiKey: 'o', baseUrl: 'https://openrouter.ai/api/v1', models: ['a:free'] }
const ok = () => ({ ok: true, status: 200, json: async () => ({ choices: [{ message: { content: '{"ok":true}' } }] }) }) as Response
const limited = (text: string, headers: Record<string, string> = {}) => ({ ok: false, status: 429, text: async () => text, headers: new Headers(headers) }) as Response
const urls = (f: { mock: { calls: unknown[][] } }) => f.mock.calls.map((c) => String(c[0]))
const bodyOf = (f: { mock: { calls: unknown[][] } }, n: number) => JSON.parse((f.mock.calls[n][1] as RequestInit).body as string)

describe('Groq as a second provider', () => {
  it('is on only with a key and at least one model, and goes first', () => {
    expect(groqFromEnv({ GROQ_API_KEY: 'k' })).toBeUndefined()
    expect(groqFromEnv({ GROQ_MODELS: 'm' })).toBeUndefined()
    expect(groqFromEnv({ GROQ_API_KEY: ' k ', GROQ_MODELS: 'a, b' })).toMatchObject({ apiKey: 'k', models: ['a', 'b'], name: 'groq', baseUrl: 'https://api.groq.com/openai/v1' })
    const both = fallbacksFromEnv({ GROQ_API_KEY: 'k', GROQ_MODELS: 'a', OPENROUTER_API_KEY: 'o', OPENROUTER_MODELS: 'x:free' })
    expect(both.map((c) => c.name ?? 'openrouter')).toEqual(['groq', 'openrouter'])
    expect(fallbacksFromEnv({})).toEqual([])
  })

  it('answers first, says so in the reply, and sends no reasoning switch', async () => {
    const f = vi.fn(async (..._args: unknown[]) => ok())
    const out = await askFallbacks(request, [groq, router], f as unknown as typeof fetch)
    expect(out.answer?.body.provider).toBe('groq')
    expect(urls(f)).toEqual(['https://api.groq.com/openai/v1/chat/completions'])
    expect(bodyOf(f, 0).reasoning).toBeUndefined()
  })

  it('asks Groq for a JSON reply on a JSON request, and OpenRouter and tool requests not', async () => {
    const f = vi.fn(async (..._args: unknown[]) => ok())
    await askFallbacks({ ...request, json: true }, [groq], f as unknown as typeof fetch)
    expect(bodyOf(f, 0).response_format).toEqual({ type: 'json_object' })
    await askFallbacks({ ...request, json: true }, [router], f as unknown as typeof fetch)
    expect(bodyOf(f, 1).response_format).toBeUndefined()
    await askFallbacks({ ...request, json: true, functionDeclarations: [{ name: 't', description: 'd' }] }, [groq], f as unknown as typeof fetch)
    expect(bodyOf(f, 2).response_format).toBeUndefined()
  })

  it('hands over to OpenRouter when Groq cannot answer', async () => {
    const f = vi.fn().mockResolvedValueOnce(limited('rate limit')).mockResolvedValueOnce(ok())
    const out = await askFallbacks(request, [groq, router], f as unknown as typeof fetch)
    expect(out.answer?.body.provider).toBe('openrouter')
    expect(urls(f)[1]).toContain('openrouter.ai')
  })

  it('reports the daily limit only when every provider is out for the day, with the earliest reset', async () => {
    const day = limited('Rate limit reached on requests per day (RPD)', { 'retry-after': '7200' })
    const orDay = limited(JSON.stringify({ error: { message: 'free-models-per-day' } }), { 'x-ratelimit-reset': String(Date.now() + 3 * 3600_000) })
    const both = await askFallbacks(request, [groq, router], vi.fn().mockResolvedValueOnce(day).mockResolvedValueOnce(orDay) as unknown as typeof fetch)
    expect(both.answer).toBeNull()
    expect(both.dailyResetAt).toBeLessThan(Date.now() + 2.1 * 3600_000)
    // One of them only busy: not a daily limit.
    const mixed = await askFallbacks(request, [groq, router], vi.fn().mockResolvedValueOnce(day).mockResolvedValueOnce(limited('busy')) as unknown as typeof fetch)
    expect(mixed.dailyResetAt).toBeNull()
  })

  it('handleChat uses the list when Gemini has no key', async () => {
    const f = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => ok())
    const out = await handleChat(body, undefined, [groq, router])
    expect(out.status).toBe(200)
    expect(out.body.provider).toBe('groq')
    f.mockRestore()
  })
})

describe('groqDailyReset', () => {
  it('knows a per-day limit from a per-minute one and when it resets', () => {
    const now = Date.UTC(2026, 9, 26, 12)
    const h = (v?: string) => ({ get: (n: string) => (n === 'retry-after' ? (v ?? null) : null) })
    expect(groqDailyReset('Rate limit reached ... tokens per minute (TPM)', h('20'), now)).toBeNull()
    expect(groqDailyReset('Rate limit reached ... on requests per day (RPD)', h('7200'), now)).toBe(now + 7_200_000)
    expect(groqDailyReset('... requests per day (RPD)', h('30'), now)).toBe(Date.UTC(2026, 9, 27))
    expect(groqDailyReset('... requests per day (RPD)', h(), now)).toBe(Date.UTC(2026, 9, 27))
  })
})
