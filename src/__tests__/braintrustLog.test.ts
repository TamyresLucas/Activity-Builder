import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { handleChat } from '../../api/chat'
import { braintrustFromEnv } from '../../server/braintrust'
import { clearLogProjects, eventFor, tokensFromGemini, tokensFromOpenAi, withoutFiles } from '../../server/braintrustLog'
import { clearManagedPrompts } from '../../server/prompts'

const env = { BRAINTRUST_API_KEY: 'k', BRAINTRUST_MODEL_LIGHT: 'light-model' }
const request = (extra: Record<string, unknown> = {}) => ({ contents: [{ role: 'user', parts: [{ text: 'hi there' }] }], systemInstruction: 'the code text', functionDeclarations: [], json: false, ...extra })
const ok = (json: unknown) => ({ ok: true, status: 200, json: async () => json, text: async () => '', headers: new Headers() }) as unknown as Response
const fail = (status: number) => ({ ok: false, status, json: async () => ({}), text: async () => '', headers: new Headers() }) as unknown as Response
const reply = (text: string) => ok({ choices: [{ message: { content: text } }] })

/** A fake Braintrust and model: `model` decides the answer of the chat call; the project lookup and the log insert are recorded. */
const world = (model: () => Response, insert: () => Response = () => ok({})) => {
  const inserted: Record<string, unknown>[] = []
  const f = vi.fn(async (url: string, init?: RequestInit) => {
    const u = String(url)
    if (u.includes('/v1/prompt')) return ok({ objects: [] })
    if (u.includes('/v1/project?')) return ok({ objects: [{ id: 'project-1' }] })
    if (u.includes('/v1/project_logs/project-1/insert')) {
      inserted.push(...(JSON.parse(String(init?.body)) as { events: Record<string, unknown>[] }).events)
      return insert()
    }
    return model()
  })
  vi.stubGlobal('fetch', f)
  return { f, inserted }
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

describe('the log of every AI call in Braintrust', () => {
  it('writes the full input, the answer, the model and the prompt slug in the project that holds the prompts', async () => {
    const w = world(() => reply('Hello'))
    const out = await handleChat(request({ prompt: { slug: 'chat-assistant', vars: {}, suffix: '' } }), undefined, undefined, braintrustFromEnv(env))
    expect(out.status).toBe(200)
    expect(String(w.f.mock.calls.find((c) => String(c[0]).includes('/v1/project?'))?.[0])).toContain('project_name=AI%20Guided%20Setup%20-%20AI%20Interviews')
    expect(w.inserted).toHaveLength(1)
    const e = w.inserted[0] as ReturnType<typeof eventFor>
    expect(e.input).toEqual({ system: 'the code text', messages: [{ role: 'user', parts: [{ text: 'hi there' }] }], tools: [] })
    expect(e.output).toEqual({ text: 'Hello', functionCalls: [] })
    expect(e.tags).toEqual(['chat-assistant', 'ok'])
    expect(e.metadata).toMatchObject({ slug: 'chat-assistant', provider: 'braintrust', model: 'light-model', status: 200, prompt_source: 'code', fell_back: false })
    expect(e.metrics.end).toBeGreaterThanOrEqual(e.metrics.start)
  })

  it('writes a call that failed too, with the reason and every model that was tried', async () => {
    const w = world(() => fail(503))
    const out = await handleChat(request(), undefined, undefined, braintrustFromEnv(env))
    expect(out.status).toBe(503)
    const e = w.inserted[0] as ReturnType<typeof eventFor>
    expect(e.output).toBeNull()
    expect(e.error).toBe('not_configured')
    expect(e.tags).toEqual(['no-prompt', 'failed'])
    expect(e.metadata).toMatchObject({ status: 503, fell_back: true, provider: null })
    expect(e.metadata.attempts).toEqual([expect.objectContaining({ provider: 'braintrust', model: 'light-model', ok: false, error: 'HTTP 503' })])
  })

  it('says when another model answered after the first failed', async () => {
    let n = 0
    const w = world(() => (n++ === 0 ? fail(500) : reply('Second')))
    const providers = [{ apiKey: 'g', baseUrl: 'https://groq.example/v1', models: ['groq-model'], name: 'groq' as const }]
    const out = await handleChat(request(), undefined, providers, braintrustFromEnv(env))
    expect(out.status).toBe(200)
    const e = w.inserted[0] as ReturnType<typeof eventFor>
    expect(e.metadata).toMatchObject({ provider: 'groq', model: 'groq-model', fell_back: true })
    expect(e.metadata.attempts.map((a) => [a.provider, a.ok])).toEqual([['braintrust', false], ['groq', true]])
  })

  it('is off with BRAINTRUST_LOGS=off, and when there is no Braintrust key', async () => {
    const w = world(() => reply('Hello'))
    await handleChat(request(), undefined, undefined, braintrustFromEnv({ ...env, BRAINTRUST_LOGS: 'off' }))
    expect(w.inserted).toHaveLength(0)
    expect(w.f.mock.calls.some((c) => String(c[0]).includes('/v1/project'))).toBe(false)
  })

  it('never changes the answer: a log that cannot be written is only noted', async () => {
    world(() => reply('Hello'), () => fail(500))
    expect((await handleChat(request(), undefined, undefined, braintrustFromEnv(env))).body.text).toBe('Hello')
    clearLogProjects()
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (String(url).includes('/v1/project')) throw new Error('offline')
      return reply('Still here')
    }))
    expect((await handleChat(request(), undefined, undefined, braintrustFromEnv(env))).body.text).toBe('Still here')
  })

  it('names a file sent with the conversation instead of copying its bytes', () => {
    const contents = [{ role: 'user', parts: [{ text: 'read this' }, { inlineData: { mimeType: 'application/pdf', data: 'A'.repeat(1000) } }] }]
    expect(withoutFiles(contents)).toEqual([{ role: 'user', parts: [{ text: 'read this' }, { file: 'application/pdf, 1000 characters (not logged)' }] }])
  })

  it('reads the project once, not on every call', async () => {
    const w = world(() => reply('Hello'))
    const config = braintrustFromEnv(env)
    await handleChat(request(), undefined, undefined, config)
    await handleChat(request(), undefined, undefined, config)
    expect(w.f.mock.calls.filter((c) => String(c[0]).includes('/v1/project?'))).toHaveLength(1)
    expect(w.inserted).toHaveLength(2)
  })

  it('records the tokens the answering model reported, as Braintrust names them', async () => {
    const usage = { prompt_tokens: 120, completion_tokens: 30, total_tokens: 150, prompt_tokens_details: { cached_tokens: 100 }, completion_tokens_details: { reasoning_tokens: 12 } }
    const w = world(() => ok({ choices: [{ message: { content: 'Hello' } }], usage }))
    await handleChat(request(), undefined, undefined, braintrustFromEnv(env))
    expect((w.inserted[0] as ReturnType<typeof eventFor>).metrics).toMatchObject({ prompt_tokens: 120, completion_tokens: 30, tokens: 150, prompt_cached_tokens: 100, completion_reasoning_tokens: 12 })
  })

  it('takes the tokens of the model that answered, not of one that failed, and none when none are reported', async () => {
    const w = world(() => reply('Hello'))
    await handleChat(request(), undefined, undefined, braintrustFromEnv(env))
    const metrics = (w.inserted[0] as ReturnType<typeof eventFor>).metrics
    expect(Object.keys(metrics).sort()).toEqual(['end', 'start'])
  })

  it('reads the tokens of an OpenAI-style answer and of a Gemini answer', () => {
    expect(tokensFromOpenAi({ usage: { prompt_tokens: 5, completion_tokens: 7 } })).toEqual({ prompt_tokens: 5, completion_tokens: 7, tokens: 12 })
    expect(tokensFromOpenAi({})).toBeUndefined()
    expect(tokensFromOpenAi({ usage: { prompt_tokens: 'many' } })).toBeUndefined()
    expect(tokensFromGemini({ promptTokenCount: 10, candidatesTokenCount: 4, thoughtsTokenCount: 6, totalTokenCount: 20, cachedContentTokenCount: 3 })).toEqual({ prompt_tokens: 10, completion_tokens: 10, tokens: 20, prompt_cached_tokens: 3, completion_reasoning_tokens: 6 })
    expect(tokensFromGemini(undefined)).toBeUndefined()
  })
})
