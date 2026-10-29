import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { handleChat } from '../../api/chat'
import { braintrustFor, braintrustFromEnv } from '../../server/braintrust'
import { clearManagedPrompts, managedFromResponse } from '../../server/prompts'

const env = { BRAINTRUST_API_KEY: 'k', BRAINTRUST_MODEL_LIGHT: 'light-model', BRAINTRUST_MODEL_WRITING: 'writing-model', BRAINTRUST_REASONING_WRITING: 'medium' }
const body = (extra: Record<string, unknown> = {}) => ({ contents: [{ role: 'user', parts: [{ text: 'hi' }] }], systemInstruction: 'the code text', functionDeclarations: [], json: true, ...extra })
const answer = () => ({ ok: true, status: 200, json: async () => ({ choices: [{ message: { content: '{"ok":true}' } }] }) }) as Response
const saved = (over: Record<string, unknown> = {}) => ({ ok: true, status: 200, json: async () => ({ objects: [{ prompt_data: { prompt: { type: 'chat', messages: [{ role: 'system', content: 'Saved: {{{kinds}}}{{#extra}} and more{{/extra}}.' }] }, options: { model: 'saved-model', params: { temperature: 0.2 } }, ...over } }] }) }) as Response
const empty = () => ({ ok: true, status: 200, json: async () => ({ objects: [] }) }) as Response
const parsed = (f: ReturnType<typeof vi.fn>, n: number) => JSON.parse((f.mock.calls[n][1] as RequestInit).body as string)
const urls = (f: ReturnType<typeof vi.fn>) => (f.mock.calls as unknown[][]).map((c) => String(c[0]))

beforeEach(() => clearManagedPrompts())
afterEach(() => vi.unstubAllGlobals())

describe('Braintrust config', () => {
  it('is on with the key alone, and has no default model', () => {
    expect(braintrustFromEnv({})).toBeUndefined()
    const config = braintrustFromEnv({ BRAINTRUST_API_KEY: 'k' })!
    expect(config.project).toBe('AI Guided Setup - AI Interviews')
    expect(braintrustFor(config, 'light')).toBeUndefined()
  })

  it('takes the model saved with a prompt over the model of its class', () => {
    const config = braintrustFromEnv(env)!
    expect(braintrustFor(config, 'light')?.models).toEqual(['light-model'])
    expect(braintrustFor(config, 'writing')).toMatchObject({ models: ['writing-model'], reasoningEffort: 'medium' })
    expect(braintrustFor(config, 'writing', { template: 't', model: 'saved-model', temperature: 0.3, reasoningEffort: 'low' })).toMatchObject({ models: ['saved-model'], reasoningEffort: 'low', temperature: 0.3 })
  })

  it('ignores a reasoning effort it does not know', () => {
    expect(braintrustFromEnv({ ...env, BRAINTRUST_REASONING_LIGHT: 'huge' })?.reasoning.light).toBeUndefined()
  })
})

describe('a prompt saved in Braintrust', () => {
  it('is read from the answer of the API: its system text, model and settings', () => {
    expect(managedFromResponse(JSON.parse(JSON.stringify({ objects: [{ prompt_data: { prompt: { type: 'chat', messages: [{ role: 'system', content: 'S' }, { role: 'user', content: 'U' }] }, options: { model: 'm', params: { temperature: 0, reasoning_effort: 'low' } } } }] })))).toEqual({ template: 'S', model: 'm', temperature: 0, reasoningEffort: 'low' })
    expect(managedFromResponse({ objects: [] })).toBeNull()
    expect(managedFromResponse({ objects: [{ prompt_data: { prompt: { type: 'chat', messages: [{ role: 'system', content: [{ type: 'text', text: 'A' }, { type: 'text', text: 'B' }] }] } } }] })?.template).toBe('AB')
  })

  it('replaces the text in the code, and its saved model answers', async () => {
    const f = vi.fn(async (url: string) => (String(url).includes('/v1/prompt') ? saved() : answer()))
    vi.stubGlobal('fetch', f)
    const out = await handleChat(body({ prompt: { slug: 'x', vars: { kinds: 'open-end, rating', extra: true }, suffix: ' [hints]' } }), undefined, undefined, braintrustFromEnv({ BRAINTRUST_API_KEY: 'k' }))
    expect(out.status).toBe(200)
    expect(out.body.provider).toBe('braintrust')
    expect(urls(f)[0]).toBe('https://api.braintrust.dev/v1/prompt?project_name=AI%20Guided%20Setup%20-%20AI%20Interviews&slug=x&limit=1')
    const sent = parsed(f, 1)
    expect(sent.model).toBe('saved-model')
    expect(sent.temperature).toBe(0.2)
    expect(sent.messages[0]).toEqual({ role: 'system', content: 'Saved: open-end, rating and more. [hints]' })
    expect(urls(f)[1]).toBe('https://api.braintrust.dev/v1/proxy/chat/completions')
  })

  it('is read once a minute, not on every request', async () => {
    const f = vi.fn(async (url: string) => (String(url).includes('/v1/prompt') ? saved() : answer()))
    vi.stubGlobal('fetch', f)
    const config = braintrustFromEnv({ BRAINTRUST_API_KEY: 'k' })
    await handleChat(body({ prompt: { slug: 'y', vars: {} } }), undefined, undefined, config)
    await handleChat(body({ prompt: { slug: 'y', vars: {} } }), undefined, undefined, config)
    expect(urls(f).filter((u) => u.includes('/v1/prompt'))).toHaveLength(1)
  })

  it('leaves the text in the code when Braintrust has no such prompt, and asks the model of its class', async () => {
    const f = vi.fn(async (url: string) => (String(url).includes('/v1/prompt') ? empty() : answer()))
    vi.stubGlobal('fetch', f)
    const out = await handleChat(body({ tier: 'writing', prompt: { slug: 'missing', vars: {} } }), undefined, undefined, braintrustFromEnv(env))
    expect(out.status).toBe(200)
    const sent = parsed(f, 1)
    expect(sent.model).toBe('writing-model')
    expect(sent.messages[0].content).toBe('the code text')
  })

  it('is skipped, as before, when Braintrust has no such prompt and no model is set', async () => {
    const f = vi.fn(async () => empty())
    vi.stubGlobal('fetch', f)
    const out = await handleChat(body({ prompt: { slug: 'missing', vars: {} } }), undefined, undefined, braintrustFromEnv({ BRAINTRUST_API_KEY: 'k' }))
    expect(out.body.error).toBe('not_configured')
  })

  it('leaves everything as it was when Braintrust cannot be reached', async () => {
    const f = vi.fn(async () => {
      throw new Error('down')
    })
    vi.stubGlobal('fetch', f)
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const out = await handleChat(body({ prompt: { slug: 'z', vars: {} } }), undefined, undefined, braintrustFromEnv(env))
    expect(out.body.error).toBe('not_configured')
  })

  it('is not used when Braintrust is not set up', async () => {
    const f = vi.fn(async () => answer())
    vi.stubGlobal('fetch', f)
    expect((await handleChat(body({ prompt: { slug: 'x', vars: {} } }), undefined)).body.error).toBe('not_configured')
    expect(f).not.toHaveBeenCalled()
  })
})
