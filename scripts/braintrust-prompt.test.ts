import fs from 'node:fs'
import { describe, expect, it } from 'vitest'
import { loadEnv } from 'vite'
import { DEFAULT_PROJECT } from '../server/braintrust'
import { managedFromResponse } from '../server/prompts'
import { varsOf } from '../server/template'
import { PROMPTS } from '../src/ai/promptRegistry'

/**
 * Reads and changes the prompts where they are managed: in Braintrust. It does nothing unless PROMPT_ACTION is set (see .claude/skills/prompts-in-braintrust/SKILL.md):
 *
 *   PROMPT_ACTION=status pnpm exec vitest run scripts/braintrust-prompt.test.ts
 *       every prompt: its saved model, and whether its text is the code's, was edited in Braintrust, or is missing
 *   PROMPT_ACTION=show PROMPT_SLUG=wording-review pnpm exec vitest run scripts/braintrust-prompt.test.ts
 *       the saved text, model and reasoning effort of one prompt (the text goes to PROMPT_OUT when that is set)
 *   PROMPT_ACTION=set PROMPT_SLUG=wording-review PROMPT_FILE=/path/new.txt [PROMPT_MODEL=gpt-6.1-terra] [PROMPT_EFFORT=low] pnpm exec vitest run scripts/braintrust-prompt.test.ts
 *       saves a new version of the prompt (the text from the file; the model and effort given, else the ones it already has). An older version stays in Braintrust's history.
 *
 * `set` refuses a text that uses a value the code does not give (the code fills in only the values its template has), and a model or effort left as it was is not changed.
 */
const env = { ...loadEnv('development', process.cwd(), ''), ...process.env } as Record<string, string | undefined>
const action = env.PROMPT_ACTION

describe.skipIf(!action)('prompts in Braintrust', () => {
  it('runs the action', async () => {
    const apiUrl = (env.BRAINTRUST_API_URL?.trim() || 'https://api.braintrust.dev').replace(/\/+$/, '')
    const project = env.BRAINTRUST_PROJECT_NAME?.trim() || DEFAULT_PROJECT
    const key = env.BRAINTRUST_API_KEY?.trim()
    expect(key, 'BRAINTRUST_API_KEY is not set (put it in .env.local)').toBeTruthy()
    const call = async (method: string, path: string, body?: unknown) => {
      const response = await fetch(`${apiUrl}${path}`, { method, headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) })
      const text = await response.text()
      if (!response.ok) throw new Error(`${method} ${path}: HTTP ${response.status} ${text.slice(0, 300)}`)
      return JSON.parse(text) as unknown
    }
    const read = async (slug: string) => managedFromResponse(await call('GET', `/v1/prompt?project_name=${encodeURIComponent(project)}&slug=${slug}&limit=1`))

    if (action === 'status') {
      for (const p of PROMPTS) {
        const saved = await read(p.slug)
        const state = !saved ? 'MISSING in Braintrust' : saved.template === p.template ? 'same as the code' : 'EDITED in Braintrust (differs from the code)'
        const extra = saved ? varsOf(saved.template).filter((v) => !varsOf(p.template).includes(v)) : []
        console.log(`${p.slug.padEnd(24)} ${(saved?.model ?? 'no model').padEnd(14)} ${(saved?.reasoningEffort ?? '-').padEnd(7)} ${state}${extra.length ? `  USES VALUES THE CODE DOES NOT GIVE: ${extra.join(', ')}` : ''}`)
      }
      return
    }

    const slug = env.PROMPT_SLUG?.trim() ?? ''
    const entry = PROMPTS.find((p) => p.slug === slug)
    expect(entry, `PROMPT_SLUG must be one of: ${PROMPTS.map((p) => p.slug).join(', ')}`).toBeTruthy()
    const saved = await read(slug)

    if (action === 'show') {
      expect(saved, `${slug} is not in Braintrust`).toBeTruthy()
      console.log(`${slug}: model ${saved!.model ?? '(none)'}, reasoning ${saved!.reasoningEffort ?? '(none)'}, values: ${varsOf(saved!.template).join(', ') || '(none)'}`)
      if (env.PROMPT_OUT) {
        fs.writeFileSync(env.PROMPT_OUT, saved!.template)
        console.log(`text written to ${env.PROMPT_OUT}`)
      } else console.log(`\n${saved!.template}`)
      return
    }

    expect(action, 'PROMPT_ACTION is status, show or set').toBe('set')
    const file = env.PROMPT_FILE?.trim()
    const template = file ? fs.readFileSync(file, 'utf8').replace(/\n$/, '') : saved?.template
    expect(template?.trim(), 'PROMPT_FILE (the new text) is needed, or the prompt must already exist to change only its model').toBeTruthy()
    const allowed = varsOf(entry!.template)
    const unknown = varsOf(template!).filter((v) => !allowed.includes(v))
    expect(unknown, `the text uses values the code does not give (it gives: ${allowed.join(', ') || 'none'})`).toEqual([])
    const stripped = template!.replace(/\{\{\{[\w.-]+\}\}\}|\{\{[#^/][\w.-]+\}\}/g, '')
    expect(stripped, 'braces left in the text: Braintrust would read them as its own tags (only {{{value}}} and {{#section}} are used)').not.toMatch(/\{\{|\}\}/)
    const model = env.PROMPT_MODEL?.trim() || saved?.model
    const effort = env.PROMPT_EFFORT?.trim() || saved?.reasoningEffort
    const { id: projectId } = (await call('POST', '/v1/project', { name: project })) as { id: string }
    await call('POST', '/v1/prompt', {
      project_id: projectId,
      name: entry!.name,
      slug,
      description: entry!.description,
      function_type: 'llm',
      tags: ['activity-builder'],
      prompt_data: { prompt: { type: 'chat', messages: [{ role: 'system', content: template }] }, options: { ...(model ? { model } : {}), params: { ...(effort ? { reasoning_effort: effort } : {}) } } },
    })
    const back = await read(slug)
    expect(back?.template).toBe(template)
    console.log(`${slug}: new version saved (${back?.model ?? 'no model'}, ${back?.reasoningEffort ?? '-'}). The app reads it within a minute.`)
  }, 120_000)
})
