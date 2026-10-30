import { describe, expect, it } from 'vitest'
import { loadEnv } from 'vite'
import { handleChat } from '../api/chat'
import { braintrustFromEnv } from '../server/braintrust'

/**
 * Makes one real call through the app's path (`handleChat`, Braintrust set up) and reads the project's logs back to see that the call was recorded with its input, output
 * and model. It does nothing unless CHECK_LOGGING is set, and it costs one call:
 *
 *   CHECK_LOGGING=1 pnpm exec vitest run scripts/check-logging.test.ts
 */
const env = { ...loadEnv('development', process.cwd(), ''), ...process.env } as Record<string, string | undefined>

describe.skipIf(!env.CHECK_LOGGING)('the call is logged in Braintrust', () => {
  it('writes the log event and can be read back', async () => {
    const config = braintrustFromEnv(env)
    expect(config, 'BRAINTRUST_API_KEY is not set').toBeTruthy()
    const marker = `logging-check-${Date.now()}`
    const out = await handleChat({ contents: [{ role: 'user', parts: [{ text: `Reply with the single word ok. (${marker})` }] }], systemInstruction: 'Reply briefly.', functionDeclarations: [], json: false, tier: 'light', prompt: { slug: 'study-naming', vars: {}, suffix: '' } }, env.GEMINI_API_KEY, undefined, config)
    console.log('answer', out.status, out.body.provider ?? '', out.body.model ?? '', String(out.body.text ?? '').slice(0, 40))
    const headers = { authorization: `Bearer ${config!.apiKey}`, 'content-type': 'application/json' }
    const project = (await (await fetch(`${config!.apiUrl}/v1/project?project_name=${encodeURIComponent(config!.project)}&limit=1`, { headers })).json()) as { objects: { id: string }[] }
    let found: { input?: unknown; output?: unknown; metadata?: Record<string, unknown>; tags?: string[] } | undefined
    for (let i = 0; i < 10 && !found; i++) {
      await new Promise((r) => setTimeout(r, 2000))
      const logs = (await (await fetch(`${config!.apiUrl}/v1/project_logs/${project.objects[0].id}/fetch`, { method: 'POST', headers, body: JSON.stringify({ limit: 20 }) })).json()) as { events?: (typeof found)[] }
      found = logs.events?.find((e) => JSON.stringify(e?.input ?? '').includes(marker)) ?? undefined
    }
    console.log('logged', JSON.stringify({ tags: found?.tags, metadata: found?.metadata, output: found?.output }).slice(0, 600))
    expect(found, 'the call is not in the project logs').toBeTruthy()
  }, 90_000)
})
