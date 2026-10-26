import { describe, expect, it, vi } from 'vitest'
import { askFallback } from '../../server/openrouter'

const config = { apiKey: 'k', baseUrl: 'https://openrouter.ai/api/v1', models: ['a:free', 'b:free'] }
const request = { contents: [{ role: 'user', parts: [{ text: 'hi' }] }], systemInstruction: 's', functionDeclarations: [] }
const ok = () => ({ ok: true, status: 200, json: async () => ({ choices: [{ message: { content: '{"ok":true}' } }] }) }) as Response
const sent = (f: ReturnType<typeof vi.fn>, n: number) => JSON.parse((f.mock.calls[n][1] as RequestInit).body as string)

describe('fallback reasoning', () => {
  it('asks a model for no reasoning on a plain JSON request', async () => {
    const f = vi.fn(async () => ok())
    await askFallback(request, config, f as unknown as typeof fetch)
    expect(sent(f, 0).reasoning).toEqual({ enabled: false })
  })

  it('asks again without it when the model insists on reasoning', async () => {
    const f = vi.fn().mockResolvedValueOnce({ ok: false, status: 400, text: async () => '', headers: new Headers() }).mockResolvedValueOnce(ok())
    const out = await askFallback(request, config, f as unknown as typeof fetch)
    expect(out.answer?.status).toBe(200)
    expect(f).toHaveBeenCalledTimes(2)
    expect(sent(f, 1).reasoning).toBeUndefined()
    expect(sent(f, 1).model).toBe('a:free')
  })

  it('leaves reasoning alone when tools are offered (the chat)', async () => {
    const f = vi.fn(async () => ok())
    await askFallback({ ...request, functionDeclarations: [{ name: 't', description: 'd' }] }, config, f as unknown as typeof fetch)
    expect(sent(f, 0).reasoning).toBeUndefined()
  })
})
