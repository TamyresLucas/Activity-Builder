import { describe, expect, it } from 'vitest'
import { loadEnv } from 'vite'
import { braintrustFromEnv } from '../server/braintrust'
import { VOICE_RULES, voiceBreaks } from '../src/ai/chatVoice'

/**
 * Reads the chat replies in the Braintrust logs through the voice checks (`src/ai/chatVoice.ts`): how many replies broke each rule, with examples. Read-only, no model call.
 * It does nothing unless VOICE_CHECK is set:
 *
 *   VOICE_CHECK=1 [VOICE_SINCE=2026-11-28T00:53] [VOICE_EXAMPLES=3] pnpm exec vitest run scripts/chat-voice-check.test.ts
 *
 * VOICE_SINCE defaults to 7 days ago; set it to the time of a prompt edit to see the replies written since.
 */
const env = { ...loadEnv('development', process.cwd(), ''), ...process.env } as Record<string, string | undefined>

interface LogEvent {
  created: string
  output?: { text?: string; functionCalls?: { name: string; args?: { reply?: string } }[] }
  metadata?: { slug?: string }
}

/** The replies a logged call shows the researcher: the text, and the `reply` its tool calls carry (intake-agent). JSON answers are not replies. */
const repliesOf = (e: LogEvent): string[] => {
  const out = [...(e.output?.functionCalls ?? []).map((c) => c.args?.reply ?? ''), e.output?.text ?? ''].map((t) => t.trim())
  return out.filter((t) => t && !t.startsWith('{'))
}

describe.skipIf(!env.VOICE_CHECK)('chat voice in the Braintrust logs', () => {
  it('reports how often each rule is broken', async () => {
    const config = braintrustFromEnv(env)
    expect(config, 'BRAINTRUST_API_KEY is not set (put it in .env.local)').toBeTruthy()
    const headers = { authorization: `Bearer ${config!.apiKey}`, 'content-type': 'application/json' }
    const project = (await (await fetch(`${config!.apiUrl}/v1/project?project_name=${encodeURIComponent(config!.project)}&limit=1`, { headers })).json()) as { objects: { id: string }[] }
    // A full ISO time: BTQL refuses a date and time with no seconds. A time with no zone is read as UTC.
    const given = env.VOICE_SINCE?.trim()
    const since = (given ? new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(given) || !given.includes('T') ? given : `${given}Z`) : new Date(Date.now() - 7 * 86_400_000)).toISOString()
    const query = `select created, output, metadata from project_logs('${project.objects[0].id}') where metadata.slug IN ('intake-agent', 'chat-assistant') and created > '${since}' order by created desc limit 1000`
    const response = await fetch(`${config!.apiUrl}/btql`, { method: 'POST', headers, body: JSON.stringify({ query, fmt: 'json' }) })
    expect(response.ok, await response.clone().text()).toBe(true)
    const events = ((await response.json()) as { data: LogEvent[] }).data
    const shown = Number(env.VOICE_EXAMPLES ?? 3)

    for (const [slug, assistant] of [['intake-agent', 'intake'], ['chat-assistant', 'builder']] as const) {
      const replies = [...new Set(events.filter((e) => e.metadata?.slug === slug).flatMap(repliesOf))]
      const broken = new Map<string, string[]>()
      for (const reply of replies) for (const id of voiceBreaks(reply, assistant)) broken.set(id, [...(broken.get(id) ?? []), reply])
      console.log(`\n${slug}: ${replies.length} distinct replies since ${since}`)
      for (const rule of VOICE_RULES) {
        const hits = broken.get(rule.id)
        if (!hits) continue
        console.log(`  ${rule.id.padEnd(18)} ${String(hits.length).padStart(3)} (${Math.round((hits.length / replies.length) * 100)}%)  ${rule.rule}`)
        for (const h of hits.slice(0, shown)) console.log(`      - ${h.replace(/\s+/g, ' ').slice(0, 160)}`)
      }
    }
  }, 60_000)
})
