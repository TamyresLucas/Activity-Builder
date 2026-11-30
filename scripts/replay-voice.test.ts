import fs from 'node:fs'
import { describe, expect, it } from 'vitest'
import { loadEnv } from 'vite'
import type { Content } from '@google/genai'
import { fromOpenAiResponse, toOpenAiMessages, toOpenAiTools } from '../server/openrouter'
import { braintrustFromEnv } from '../server/braintrust'
import { AGENT_TOOLS } from '../src/intake/agent'
import { toolDeclarationsFor } from '../src/ai/tools'
import { voiceBreaks } from '../src/ai/chatVoice'

/**
 * Replays chat turns from the Braintrust logs whose reply broke a voice rule (`src/ai/chatVoice.ts`), with the same conversation and tools, after applying a list of text edits to the
 * system prompt and the turn notes (the old and new wording of a prompt or note change), and grades the old and new replies. A before-and-after check of a wording change on real
 * turns. Spends API credit (one call per turn, on the model the turn was logged with); does nothing unless REPLAY_EDITS is set:
 *
 *   REPLAY_EDITS=/path/edits.json [REPLAY_SLUG=intake-agent|chat-assistant] [REPLAY_SINCE=2026-11-28T00:53:00Z] [REPLAY_LIMIT=12] pnpm exec vitest run scripts/replay-voice.test.ts --silent=false
 *
 * edits.json is [[old text, new text], ...]; each is replaced wherever it appears. REPLAY_ALL=1 replays every turn, not only those that broke a rule. A turn the edits do not touch is still replayed (the model may answer differently by chance).
 */
const env = { ...loadEnv('development', process.cwd(), ''), ...process.env } as Record<string, string | undefined>

interface LogEvent {
  created: string
  input: { system: string; messages: Content[] }
  output?: { text?: string; functionCalls?: { name: string; args?: { reply?: string; question?: string } }[] }
  metadata: { slug: string; model?: string }
}

const repliesOf = (o: LogEvent['output']) => [...(o?.functionCalls ?? []).map((c) => c.args?.reply ?? ''), o?.text ?? ''].map((t) => t.trim()).filter(Boolean)

describe.skipIf(!env.REPLAY_EDITS)('replay logged chat turns with edited wording', () => {
  it('grades the old and new replies', async () => {
    const config = braintrustFromEnv(env)
    expect(config, 'BRAINTRUST_API_KEY is not set').toBeTruthy()
    const edits = JSON.parse(fs.readFileSync(env.REPLAY_EDITS!, 'utf8')) as [string, string][]
    const slug = env.REPLAY_SLUG || 'intake-agent'
    const assistant = slug === 'chat-assistant' ? 'builder' : 'intake'
    const since = new Date(env.REPLAY_SINCE || Date.now() - 7 * 86_400_000).toISOString()
    const headers = { authorization: `Bearer ${config!.apiKey}`, 'content-type': 'application/json' }
    const project = (await (await fetch(`${config!.apiUrl}/v1/project?project_name=${encodeURIComponent(config!.project)}&limit=1`, { headers })).json()) as { objects: { id: string }[] }
    const query = `select created, input, output, metadata from project_logs('${project.objects[0].id}') where metadata.slug = '${slug}' and created > '${since}'${env.REPLAY_UNTIL ? ` and created < '${new Date(env.REPLAY_UNTIL).toISOString()}'` : ''} order by created desc limit 500`
    const events = ((await (await fetch(`${config!.apiUrl}/btql`, { method: 'POST', headers, body: JSON.stringify({ query, fmt: 'json' }) })).json()) as { data: LogEvent[] }).data
    const seen = new Set<string>()
    const picked = events.filter((e) => {
      const replies = repliesOf(e.output)
      const key = JSON.stringify(e.input?.messages ?? '').slice(-400)
      if ((!env.REPLAY_ALL && !replies.some((r) => voiceBreaks(r, assistant).length)) || seen.has(key)) return false
      seen.add(key)
      return true
    }).slice(0, Number(env.REPLAY_LIMIT || 12))

    const edit = (t: string) => edits.reduce((s, [a, b]) => s.split(a).join(b), t)
    const tools = toOpenAiTools(slug === 'chat-assistant' ? toolDeclarationsFor('ai-interview') : AGENT_TOOLS)
    let before = 0
    let after = 0
    for (const e of picked) {
      const contents = e.input.messages.map((c) => ({ ...c, parts: (c.parts ?? []).map((p) => (p.text ? { ...p, text: edit(p.text) } : p)) }))
      const messages = toOpenAiMessages(edit(e.input.system), contents)
      if (!messages) continue
      const model = e.metadata.model ?? 'gpt-6.1-terra'
      const response = await fetch(`${config!.baseUrl}/chat/completions`, { method: 'POST', headers, body: JSON.stringify({ model, messages, tools, tool_choice: 'auto', reasoning_effort: 'low' }) })
      const answer = response.ok ? (fromOpenAiResponse(await response.json(), model)?.body as { text?: string; functionCalls?: { name: string; args?: Record<string, unknown> }[] } | undefined) : undefined
      if (!answer) console.log(`  FAILED HTTP ${response.status} ${response.ok ? "" : (await response.text()).slice(0, 300)}`)
      const old = repliesOf(e.output)
      const now = repliesOf({ text: answer?.text, functionCalls: (answer?.functionCalls ?? []) as NonNullable<LogEvent['output']>['functionCalls'] })
      const oldBreaks = old.flatMap((r) => voiceBreaks(r, assistant))
      const newBreaks = now.flatMap((r) => voiceBreaks(r, assistant))
      before += oldBreaks.length
      after += newBreaks.length
      console.log(`\n[${e.created.slice(5, 16)}] calls now: ${(answer?.functionCalls ?? []).map((c) => (c.args?.kind ? `${c.name}(${String(c.args.kind)}: ${String(c.args.text ?? "").slice(0, 90)})` : c.name)).join(', ') || 'none'}`)
      for (const r of old) console.log(`  BEFORE ${JSON.stringify(voiceBreaks(r, assistant))} ${r.replace(/\s+/g, ' ')}`)
      for (const r of now) console.log(`  AFTER  ${JSON.stringify(voiceBreaks(r, assistant))} ${r.replace(/\s+/g, ' ')}`)
      for (const c of answer?.functionCalls ?? []) if ((c.args as { question?: string })?.question) console.log(`  ASKS   ${(c.args as { question: string }).question} ${JSON.stringify((c.args as { choices?: unknown }).choices ?? '')}`)
    }
    console.log(`\n${picked.length} turns replayed: ${before} rule breaks before, ${after} after`)
  }, 600_000)
})
