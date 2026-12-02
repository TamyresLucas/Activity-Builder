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

/**
 * Runs first turns of the New study chat (`runIntakeAgent`, the intake-agent prompt as saved in Braintrust, gpt-6.1-terra low) on briefs that give the purpose and briefs that don't, and
 * reports whether the assistant asked and about what, or wrote the plan (Tamy, 2026-11-30: ask only for what is missing). Spends API credit; does nothing unless EVAL_PURPOSE is set:
 *
 *   EVAL_PURPOSE=1 [EVAL_REPEATS=2] pnpm exec vitest run scripts/eval-purpose.test.ts --silent=false
 *
 * EVAL_FILE=/path/file.json ({"name": …, "text": …}) runs only a first turn with that file attached and no message, to read the reply to a file.
 */
const env = { ...loadEnv('development', process.cwd(), ''), ...process.env } as Record<string, string | undefined>

const BRIEFS: { id: string; purpose: boolean; text: string }[] = [
  // Says neither the product nor what the company does: the subject is asked first (Tamy, 2026-12-02).
  { id: 'support', purpose: false, text: 'I want a customer support study' },
  { id: 'cases', purpose: false, text: 'I want to discover how my customers feel about my new line of products: new unique design case set so customers can have the same case design for all of their apple products for an affordable bundled price' },
  { id: 'first-year', purpose: false, text: 'Why do customers stop ordering after their first year?' },
  { id: 'gym-no-why', purpose: false, text: 'I want to learn why gym members stop going in their first two months' },
  { id: 'gym-why', purpose: true, text: 'We want to learn why US gym members stop going within their first 2 months, so we can decide which onboarding changes to make. Audience: US adults who joined a gym in the last 6 months and stopped going.' },
  { id: 'protein', purpose: true, text: 'I want to learn what would make our new protein add-on worth paying for, so we can set its price before launch' },
  { id: 'skips', purpose: true, text: 'I want to understand why subscribers skip weeks in their first two months, so we can decide whether to change the default delivery frequency' },
]

describe.skipIf(!env.EVAL_PURPOSE)('the purpose is asked for only when it is missing', () => {
  it('runs first turns', async () => {
    const braintrust = braintrustFromEnv(env)
    const saved = (await lookupManagedPrompt(braintrust!, 'intake-agent')).value
    expect(saved).toBeTruthy()
    const ask: AskAgent = async (contents, mode) => {
      const messages = toOpenAiMessages(render(saved!.template, intakeAgentVars(mode)).trimEnd() + ENGLISH_ONLY, contents)
      const response = await fetch(`${braintrust!.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${braintrust!.apiKey}` },
        body: JSON.stringify({ model: 'gpt-6.1-terra', messages, tools: toOpenAiTools(AGENT_TOOLS), tool_choice: 'auto', reasoning_effort: 'low' }),
      })
      const body = fromOpenAiResponse(await response.json(), 'gpt-6.1-terra')?.body as { content: Content; text?: string; functionCalls?: AgentReply['functionCalls'] } | undefined
      if (!body) throw new Error(`no answer (HTTP ${response.status})`)
      return { content: body.content, text: body.text, functionCalls: body.functionCalls }
    }
    const repeats = Number(env.EVAL_REPEATS || 2)
    if (env.EVAL_FILE) {
      const file = JSON.parse((await import('node:fs')).readFileSync(env.EVAL_FILE, 'utf8')) as { name: string; text: string }
      for (let r = 0; r < repeats; r++) {
        const out = await runIntakeAgent({ text: '', previous: null, pending: null, mode: 'as-written', source: file.text, planShown: true, attached: file.name, files: [file] }, [], ask)
        console.log(`file run ${r + 1}\n  reply: ${(out.proposal.intro ?? '').replace(/\s+/g, ' ')}\n  asks: ${out.pending?.clarification.question ?? 'nothing'} ${(out.pending?.clarification.choices ?? []).map((c) => c.label).join(' | ')}`)
      }
      return
    }
    for (const b of BRIEFS) {
      for (let r = 0; r < repeats; r++) {
        const out = await runIntakeAgent({ text: b.text, previous: null, pending: null, mode: 'as-written', source: b.text, planShown: true }, [], ask)
        const asked = out.pending?.clarification.question
        const verdict = asked ? `ASKED: ${asked}` : out.proposal.goal ? `WROTE THE PLAN: ${out.proposal.goal}` : 'neither'
        console.log(`${b.id.padEnd(11)} purpose ${b.purpose ? 'given  ' : 'missing'} | ${verdict.slice(0, 150)}\n            reply: ${(out.proposal.intro ?? '').replace(/\s+/g, ' ').slice(0, 220)}`)
      }
    }
  }, 900_000)
})
