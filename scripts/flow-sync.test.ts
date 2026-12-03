import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { loadEnv } from 'vite'
import { DEFAULT_PROJECT } from '../server/braintrust'
import { managedFromResponse } from '../server/prompts'
import { PROMPTS } from '../src/ai/promptRegistry'
import { problemsWith, promptFingerprint } from '../src/ai/promptChecks'

/**
 * The check behind the weekday sync of the Claude doc with Braintrust (see the sync-flow-from-braintrust skill, plugin braintrust-prompts; settings .claude/braintrust.json). It does nothing unless FLOW_SYNC is set:
 *
 *   FLOW_SYNC=check pnpm exec vitest run scripts/flow-sync.test.ts
 *       reads every saved prompt in Braintrust (text, model, reasoning effort), compares its fingerprint with the one in docs/ai-flow-sync.json (the state the Claude doc was last
 *       brought up to date with) and prints CHANGED, NEW or REMOVED for each difference, or "no change", with who saved it when it was saved through the prompts script and WARNING lines for
 *       what an edit in Braintrust can break (a value the code does not give, braces, a reply field no longer mentioned; shown for every prompt, every run, until fixed). The text, model and effort of what changed are written to FLOW_SYNC_DIR
 *       (default: the system temp folder, flow-sync) as <slug>.txt and <slug>.json, for the AI that updates the doc.
 *   FLOW_SYNC=record [FLOW_SLUGS=slug,slug] pnpm exec vitest run scripts/flow-sync.test.ts
 *       writes the current fingerprints (all prompts, or the ones named) to docs/ai-flow-sync.json: run it once the doc matches Braintrust for them.
 */
const env = { ...loadEnv('development', process.cwd(), ''), ...process.env } as Record<string, string | undefined>
const mode = env.FLOW_SYNC
const FILE = path.resolve('docs/ai-flow-sync.json')

const fingerprint = promptFingerprint

describe.skipIf(!mode)('Claude doc and Braintrust', () => {
  it('compares or records the prompts', async () => {
    const apiUrl = (env.BRAINTRUST_API_URL?.trim() || 'https://api.braintrust.dev').replace(/\/+$/, '')
    const project = env.BRAINTRUST_PROJECT_NAME?.trim() || DEFAULT_PROJECT
    const key = env.BRAINTRUST_API_KEY?.trim()
    expect(key, 'BRAINTRUST_API_KEY is not set (put it in .env.local)').toBeTruthy()
    const saved = new Map<string, NonNullable<ReturnType<typeof managedFromResponse>>>()
    const by = new Map<string, string>()
    for (const p of PROMPTS) {
      const response = await fetch(`${apiUrl}/v1/prompt?project_name=${encodeURIComponent(project)}&slug=${p.slug}&limit=1`, { headers: { authorization: `Bearer ${key}` } })
      expect(response.ok, `${p.slug}: HTTP ${response.status}`).toBe(true)
      const json = await response.json()
      const managed = managedFromResponse(json)
      if (managed) saved.set(p.slug, managed)
      // Who saved it, when it was saved through the prompts script: trusted only while the note still matches the text.
      const o = (json as { objects?: { created?: string; metadata?: Record<string, unknown> | null }[] }).objects?.[0]
      if (managed && o?.metadata && o.metadata.fingerprint === fingerprint(managed)) by.set(p.slug, `${String(o.metadata.edited_by ?? 'unknown')} on ${String(o.metadata.edited_at ?? '?')}${o.metadata.note ? `: ${String(o.metadata.note)}` : ''}`)
      else if (managed) by.set(p.slug, `${env.FLOW_UI_EDITOR?.trim() || 'Zolin'} (saved in Braintrust, not through the prompts script; Tamy saves only through it) at ${o?.created ?? '?'}`)
    }
    const synced = (fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, 'utf8')) : { prompts: {} }) as { syncedAt?: string; prompts: Record<string, string> }

    if (mode === 'record') {
      const only = env.FLOW_SLUGS?.split(',').map((s) => s.trim()).filter(Boolean)
      for (const p of PROMPTS) {
        if (only && !only.includes(p.slug)) continue
        const s = saved.get(p.slug)
        if (s) synced.prompts[p.slug] = fingerprint(s)
        else delete synced.prompts[p.slug]
      }
      fs.writeFileSync(FILE, `${JSON.stringify({ syncedAt: new Date().toISOString().slice(0, 10), prompts: Object.fromEntries(Object.entries(synced.prompts).sort()) }, null, 2)}\n`)
      console.log(`recorded ${only?.length ?? PROMPTS.length} prompt(s) in docs/ai-flow-sync.json`)
      return
    }

    expect(mode, 'FLOW_SYNC is check or record').toBe('check')
    const out = env.FLOW_SYNC_DIR?.trim() || path.join(process.env.TMPDIR || '/tmp', 'flow-sync')
    fs.rmSync(out, { recursive: true, force: true })
    fs.mkdirSync(out, { recursive: true })
    const lines: string[] = []
    for (const p of PROMPTS) {
      const s = saved.get(p.slug)
      const before = synced.prompts[p.slug]
      if (!s) {
        if (before) lines.push(`REMOVED ${p.slug} (saved before, not in Braintrust now)`)
        continue
      }
      const now = fingerprint(s)
      if (before === now) continue
      lines.push(`${before ? 'CHANGED' : 'NEW'} ${p.slug} (model ${s.model ?? 'none'}, effort ${s.reasoningEffort ?? 'none'}), saved by ${by.get(p.slug)}`)
      fs.writeFileSync(path.join(out, `${p.slug}.txt`), s.template)
      fs.writeFileSync(path.join(out, `${p.slug}.json`), JSON.stringify({ slug: p.slug, savedBy: by.get(p.slug) ?? null, model: s.model ?? null, reasoningEffort: s.reasoningEffort ?? null, fingerprint: now, previous: before ?? null }, null, 2))
    }
    const warnings = PROMPTS.flatMap((p) => {
      const s = saved.get(p.slug)
      return s ? problemsWith(p.template, s.template, p.alsoReads).map((w) => `WARNING ${p.slug}: ${w}`) : []
    })
    console.log([lines.length ? `${lines.join('\n')}\nwritten to ${out}` : `no change since ${synced.syncedAt ?? 'never'}`, ...warnings].join('\n'))
  }, 120_000)
})
