import { afterEach, describe, expect, it, vi } from 'vitest'
import { handleChat } from '../../api/chat'
import { braintrustFor, braintrustFromEnv } from '../../server/braintrust'

const env = { BRAINTRUST_API_KEY: 'k', BRAINTRUST_MODEL_LIGHT: 'light-model', BRAINTRUST_MODEL_WRITING: 'writing-model', BRAINTRUST_REASONING_WRITING: 'medium' }
const body = (tier?: string) => ({ contents: [{ role: 'user', parts: [{ text: 'hi' }] }], systemInstruction: 's', functionDeclarations: [], json: true, ...(tier ? { tier } : {}) })
const answer = () => ({ ok: true, status: 200, json: async () => ({ choices: [{ message: { content: '{"ok":true}' } }] }) }) as Response
const sent = (f: ReturnType<typeof vi.fn>, n = 0) => JSON.parse((f.mock.calls[n][1] as RequestInit).body as string)

afterEach(() => vi.unstubAllGlobals())

describe('Braintrust models', () => {
  it('is off unless the key and both models are set', () => {
    expect(braintrustFromEnv({})).toBeUndefined()
    expect(braintrustFromEnv({ BRAINTRUST_API_KEY: 'k', BRAINTRUST_MODEL_LIGHT: 'a' })).toBeUndefined()
    expect(braintrustFromEnv(env)).toMatchObject({ baseUrl: 'https://api.braintrust.dev/v1/proxy', models: { light: 'light-model', writing: 'writing-model' } })
  })

  it('ignores a reasoning effort it does not know', () => {
    expect(braintrustFromEnv({ ...env, BRAINTRUST_REASONING_LIGHT: 'huge' })?.reasoning.light).toBeUndefined()
    expect(braintrustFromEnv(env)?.reasoning.writing).toBe('medium')
  })

  it('asks the light model for a plain request and the writing model for a writing one, over the proxy', async () => {
    const f = vi.fn(async () => answer())
    vi.stubGlobal('fetch', f)
    const config = braintrustFromEnv(env)!
    const light = await handleChat(body(), undefined, undefined, config)
    expect(light.status).toBe(200)
    expect(light.body.provider).toBe('braintrust')
    expect(sent(f, 0).model).toBe('light-model')
    expect(sent(f, 0).reasoning_effort).toBeUndefined()
    expect(sent(f, 0).response_format).toEqual({ type: 'json_object' })
    expect(String((f.mock.calls as unknown[][])[0][0])).toBe('https://api.braintrust.dev/v1/proxy/chat/completions')
    await handleChat(body('writing'), undefined, undefined, config)
    expect(sent(f, 1).model).toBe('writing-model')
    expect(sent(f, 1).reasoning_effort).toBe('medium')
  })

  it('gives each class its own model', () => {
    const config = braintrustFromEnv(env)!
    expect(braintrustFor(config, 'light').models).toEqual(['light-model'])
    expect(braintrustFor(config, 'writing').models).toEqual(['writing-model'])
  })

  it('leaves everything as it was when Braintrust is not set up, and when it cannot answer', async () => {
    const f = vi.fn(async () => ({ ok: false, status: 500, text: async () => '', headers: new Headers() }) as Response)
    vi.stubGlobal('fetch', f)
    expect((await handleChat(body(), undefined)).body.error).toBe('not_configured')
    expect(f).not.toHaveBeenCalled()
    const failed = await handleChat(body(), undefined, undefined, braintrustFromEnv(env))
    expect(failed.body.error).toBe('not_configured')
    expect(f).toHaveBeenCalledTimes(1)
  })
})
