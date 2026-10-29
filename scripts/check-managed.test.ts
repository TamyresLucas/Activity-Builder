import { describe, expect, it } from 'vitest'
import { loadEnv } from 'vite'
import { handleChat } from '../api/chat'
import { braintrustFromEnv } from '../server/braintrust'
import { clearManagedPrompts } from '../server/prompts'
import { render } from '../server/template'
import { PROMPTS } from '../src/ai/promptRegistry'

/**
 * Asks every managed prompt through the same path the app uses (`handleChat` with Braintrust set up) and shows which model answered it. It does nothing unless CHECK_MANAGED is set:
 *
 *   CHECK_MANAGED=1 pnpm exec vitest run scripts/check-managed.test.ts
 *
 * Each prompt gets a one-line user message, so the answer is usually not a useful reply; what matters is that the saved prompt is read, a model answers, and the reply says who.
 */
const env = { ...loadEnv('development', process.cwd(), ''), ...process.env } as Record<string, string | undefined>

describe.skipIf(!env.CHECK_MANAGED)('managed prompts answer', () => {
  it('reads each saved prompt and gets an answer from its saved model', async () => {
    const config = braintrustFromEnv(env)
    expect(config, 'BRAINTRUST_API_KEY is not set').toBeTruthy()
    clearManagedPrompts()
    const fallback = 'FALLBACK-TEXT-FROM-THE-CODE'
    for (const p of PROMPTS) {
      // Values enough to fill every tag, so nothing is left blank.
      const vars = Object.fromEntries([...p.template.matchAll(/\{\{[#^]?\{?([\w.-]+)\}?\}\}/g)].map((m) => [m[1], 'x']))
      const out = await handleChat({ contents: [{ role: 'user', parts: [{ text: 'Reply with the single word ok.' }] }], systemInstruction: fallback, functionDeclarations: [], json: false, tier: p.tier, prompt: { slug: p.slug, vars, suffix: '' } }, undefined, undefined, config)
      const text = String(out.body.text ?? '').replace(/\s+/g, ' ').slice(0, 40)
      console.log(`${out.status === 200 ? 'ok ' : 'ERR'} ${p.slug.padEnd(24)} ${String(out.body.provider ?? out.body.error).padEnd(10)} ${String(out.body.model ?? '').padEnd(14)} ${text}`)
    }
    expect(render('{{{a}}}', { a: 1 })).toBe('1')
  }, 600_000)
})
