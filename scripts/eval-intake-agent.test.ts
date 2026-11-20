import fs from 'node:fs'
import { describe, expect, it } from 'vitest'
import { loadEnv } from 'vite'
import type { Content } from '@google/genai'
import { fromOpenAiResponse, toOpenAiMessages, toOpenAiTools } from '../server/openrouter'
import { render } from '../server/template'
import { ENGLISH_ONLY } from '../api/chat'
import { lookupManagedPrompt } from '../server/prompts'
import { braintrustFromEnv } from '../server/braintrust'
import { intakeAgentVars, runIntakeAgent, type AgentReply, type AskAgent } from '../src/ai/intakeAgent'
import { AGENT_TOOLS } from '../src/intake/agent'
import type { Proposal } from '../src/ai/intake'

/**
 * Runs real New study chat turns (`runIntakeAgent`, with the intake-agent prompt as saved in Braintrust) on candidate models, to see which writes its reply in the same answer as its tool
 * calls (Zolin's log review, 2026-11-19: 99 turns needed a second call only to write the reply). Spends API credit; does nothing unless EVAL_INTAKE is set:
 *
 *   EVAL_INTAKE=1 EVAL_REPEATS=2 pnpm exec vitest run scripts/eval-intake-agent.test.ts
 *
 * Results go to EVAL_OUT (default scripts/eval-intake-agent.result.json).
 */
const env = { ...loadEnv('development', process.cwd(), ''), ...process.env } as Record<string, string | undefined>
const PRICE: Record<string, { input: number; cached: number; output: number }> = {
  'gpt-6-luna': { input: 0.1, cached: 0.01, output: 0.5 },
  'gpt-6.1-terra': { input: 1, cached: 0.05, output: 5 },
  'gpt-6-sol': { input: 2, cached: 0.2, output: 10 },
}
const CONFIGS = (env.EVAL_CONFIGS ?? 'terra-low,terra-none,luna-low,luna-none,sol-low').split(',').map((id) => {
  const [m, effort] = id.split('-')
  return { id, model: m === 'terra' ? 'gpt-6.1-terra' : `gpt-6-${m}`, effort }
})
const REPEATS = Number(env.EVAL_REPEATS || 2)
/** EVAL_REPLY_ARG=1: each plan tool also takes the reply to the researcher as an argument, so the reply can come with the call. */
const REPLY_ARG = !!env.EVAL_REPLY_ARG
const REPLY_PROP = { type: 'STRING', description: 'Your reply to the researcher for this turn, written now, following HOW TO REPLY. Give it on one of your calls.' }
const TOOLS = REPLY_ARG ? AGENT_TOOLS.map((t) => (['update_plan', 'add_questions', 'update_question', 'remove_questions'].includes(t.name ?? '') ? { ...t, parameters: { ...t.parameters, properties: { ...(t.parameters?.properties ?? {}), reply: REPLY_PROP } } } : t)) as typeof AGENT_TOOLS : AGENT_TOOLS

interface Call { ms: number; text: boolean; tools: string[]; input: number; cached: number; output: number; error?: string }

const BRIEF = 'We want to learn why US gym members stop going within their first 2 months, so we can decide which onboarding changes to make. Audience: US adults who joined a gym in the last 6 months and stopped going.'
const TURNS: { id: string; text: string; after?: boolean }[] = [
  { id: 'brief', text: BRIEF },
  { id: 'edit-audience', text: 'Make the audience US adults aged 25 to 45 who joined a gym in the last 6 months and stopped going.', after: true },
  { id: 'add-question', text: 'Add a question asking what would have made them keep going.', after: true },
  { id: 'vague', text: 'I want to do some research about coffee.' },
]

describe.skipIf(!env.EVAL_INTAKE)('intake-agent on candidate models', () => {
  it('runs the turns', async () => {
    const braintrust = braintrustFromEnv(env)
    expect(braintrust).toBeTruthy()
    const saved = (await lookupManagedPrompt(braintrust!, 'intake-agent')).value
    expect(saved).toBeTruthy()
    const results: Record<string, { turns: { id: string; calls: Call[]; reply: string; ok: boolean }[] }> = {}
    for (const cfg of CONFIGS) {
      results[cfg.id] = { turns: [] }
      for (let r = 0; r < REPEATS; r++) {
        let previous: Proposal | null = null
        let history: Content[] = []
        let source = ''
        for (const turn of TURNS) {
          if (!turn.after) {
            previous = null
            history = []
            source = ''
          }
          const calls: Call[] = []
          const ask: AskAgent = async (contents, mode) => {
            const system = render(saved!.template, intakeAgentVars(mode)).trimEnd() + ENGLISH_ONLY
            const messages = toOpenAiMessages(system, contents)
            const send = (effort: string | null) =>
              fetch('https://api.braintrust.dev/v1/proxy/chat/completions', {
                method: 'POST',
                headers: { 'content-type': 'application/json', authorization: `Bearer ${env.BRAINTRUST_API_KEY}` },
                body: JSON.stringify({ model: cfg.model, messages, tools: toOpenAiTools(TOOLS), tool_choice: 'auto', ...(effort ? { reasoning_effort: effort } : {}) }),
              })
            const started = Date.now()
            let response = await send(cfg.effort)
            if (response.status === 400) response = await send(null)
            const json = (await response.json().catch(() => ({}))) as { usage?: { prompt_tokens?: number; completion_tokens?: number; prompt_tokens_details?: { cached_tokens?: number } }; error?: { message?: string } }
            const answer = response.ok ? fromOpenAiResponse(json, cfg.model) : null
            const body = (answer?.body ?? {}) as AgentReply
            // The reply given as a tool argument is the turn's text, as the app would read it.
            const given = (body.functionCalls ?? []).map((c) => (c.args as { reply?: unknown } | undefined)?.reply).find((x): x is string => typeof x === 'string' && !!x.trim())
            if (REPLY_ARG && !body.text?.trim() && given) body.text = given
            const cached = json.usage?.prompt_tokens_details?.cached_tokens ?? 0
            calls.push({ ms: Date.now() - started, text: !!body.text?.trim(), tools: (body.functionCalls ?? []).map((c) => c.name ?? ''), input: (json.usage?.prompt_tokens ?? 0) - cached, cached, output: json.usage?.completion_tokens ?? 0, ...(answer ? {} : { error: json.error?.message ?? `HTTP ${response.status}` }) })
            if (!answer) throw new Error('busy')
            return body
          }
          source = [source, turn.text].filter(Boolean).join('\n')
          try {
            const out = await runIntakeAgent({ text: turn.text, previous, pending: null, mode: 'as-written', source, planShown: !!previous }, history, ask, async () => ({ status: 'cannot_confirm', answer: '' }) as never)
            previous = out.proposal
            results[cfg.id].turns.push({ id: turn.id, calls, reply: out.proposal.intro, ok: true })
          } catch (err) {
            results[cfg.id].turns.push({ id: turn.id, calls, reply: String(err), ok: false })
          }
        }
      }
    }
    const summary = Object.fromEntries(
      Object.entries(results).map(([id, { turns }]) => {
        const model = CONFIGS.find((c) => c.id === id)!.model
        const calls = turns.flatMap((t) => t.calls)
        const price = PRICE[model]
        const cost = calls.reduce((s, c) => s + (c.input * price.input + c.cached * price.cached + c.output * price.output) / 1e6, 0)
        const toolTurns = turns.filter((t) => t.calls[0]?.tools.length)
        return [id, { turns: turns.length, failed: turns.filter((t) => !t.ok).length, callsPerTurn: +(calls.length / turns.length).toFixed(2), toolTurnsReplyingInOne: `${toolTurns.filter((t) => t.calls[0].text).length}/${toolTurns.length}`, secondsPerTurn: +(calls.reduce((s, c) => s + c.ms, 0) / 1000 / turns.length).toFixed(1), costPerTurnCents: +((cost / turns.length) * 100).toFixed(3) }]
      }),
    )
    console.table(summary)
    fs.writeFileSync(env.EVAL_OUT || 'scripts/eval-intake-agent.result.json', JSON.stringify({ summary, results }, null, 1))
  }, 900_000)
})
