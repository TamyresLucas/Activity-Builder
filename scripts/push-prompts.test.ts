import { describe, expect, it } from 'vitest'
import { loadEnv } from 'vite'
import { DEFAULT_PROJECT } from '../server/braintrust'
import { managedFromResponse } from '../server/prompts'
import { MODEL_SETTINGS, PROMPTS, promptVars } from '../src/ai/promptRegistry'

/**
 * Pushes every prompt of the app to Braintrust, where they are managed from then on (see src/ai/promptRegistry.ts). It is a test file only because that is how this
 * project runs TypeScript with its own imports; it does nothing unless PUSH_PROMPTS is set:
 *
 *   PUSH_PROMPTS=1 pnpm exec vitest run scripts/push-prompts.test.ts          pushes (BRAINTRUST_API_KEY from .env.local)
 *   PUSH_PROMPTS=dry pnpm exec vitest run scripts/push-prompts.test.ts        shows what would be pushed, no network
 *
 * A prompt whose saved text already equals the code's is left alone (no new version); one that differs gets a new version, so what was edited in Braintrust since is not
 * overwritten unless you push again on purpose. Each prompt is saved with the model and reasoning effort of `MODEL_SETTINGS` (src/ai/promptRegistry.ts); one saved with a different
 * model or effort counts as changed. Set BRAINTRUST_PROJECT_NAME to push to another project (default: the guided setup one). No temperature is saved: the reasoning models
 * reject it.
 */
const mode = process.env.PUSH_PROMPTS
const env = { ...loadEnv('development', process.cwd(), ''), ...process.env } as Record<string, string | undefined>

describe.skipIf(!mode)('push prompts to Braintrust', () => {
  it('creates or versions each prompt', async () => {
    const apiUrl = (env.BRAINTRUST_API_URL?.trim() || 'https://api.braintrust.dev').replace(/\/+$/, '')
    const project = env.BRAINTRUST_PROJECT_NAME?.trim() || DEFAULT_PROJECT
    const key = env.BRAINTRUST_API_KEY?.trim()

    if (mode === 'dry') {
      for (const p of PROMPTS) console.log(`${p.slug.padEnd(26)} ${p.tier.padEnd(8)} ${String(p.template.length).padStart(5)} chars  values: ${promptVars(p).join(', ') || '(none)'}`)
      return
    }
    expect(key, 'BRAINTRUST_API_KEY is not set (put it in .env.local)').toBeTruthy()
    const call = async (method: string, path: string, body?: unknown) => {
      const response = await fetch(`${apiUrl}${path}`, { method, headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) })
      const text = await response.text()
      if (!response.ok) throw new Error(`${method} ${path}: HTTP ${response.status} ${text.slice(0, 300)}`)
      return JSON.parse(text) as unknown
    }

    // POST /v1/project returns the project when the name already exists.
    const { id: projectId } = (await call('POST', '/v1/project', { name: project })) as { id: string }
    console.log(`Project "${project}"`)
    for (const p of PROMPTS) {
      const saved = managedFromResponse(await call('GET', `/v1/prompt?project_name=${encodeURIComponent(project)}&slug=${p.slug}&limit=1`))
      const settings = MODEL_SETTINGS[p.slug]
      if (saved && saved.template === p.template && saved.model === settings?.model && saved.reasoningEffort === settings?.effort) {
        console.log(`= ${p.slug}: already saved, unchanged`)
        continue
      }
      const model = settings?.model
      await call('POST', '/v1/prompt', {
        project_id: projectId,
        name: p.name,
        slug: p.slug,
        description: p.description,
        function_type: 'llm',
        tags: ['activity-builder'],
        prompt_data: {
          prompt: { type: 'chat', messages: [{ role: 'system', content: p.template }] },
          options: { ...(model ? { model } : {}), params: { ...(settings ? { reasoning_effort: settings.effort } : {}) } },
        },
      })
      console.log(`${saved ? '~' : '+'} ${p.slug}: ${saved ? 'new version' : 'created'}${model ? ` (${model}, ${settings.effort})` : ' (no model saved: choose it in Braintrust)'}`)
    }

    // The app reads prompts back the same way: check every one comes back as it was pushed.
    for (const p of PROMPTS) {
      const back = managedFromResponse(await call('GET', `/v1/prompt?project_name=${encodeURIComponent(project)}&slug=${p.slug}&limit=1`))
      expect(back?.template, p.slug).toBe(p.template)
    }
    console.log(`${PROMPTS.length} prompts are in Braintrust and read back as the code has them.`)
  }, 120_000)
})
