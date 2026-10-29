import { AsyncLocalStorage } from 'node:async_hooks'
import fs from 'node:fs'
import { describe, expect, it } from 'vitest'
import { loadEnv } from 'vite'
import { toOpenAiMessages } from '../server/openrouter'
import { reviewBrief } from '../src/ai/brief'
import { improveContent } from '../src/ai/improve'
import { inferResearchType, nameStudy, proposeActivity, proposeOptions } from '../src/ai/intake'
import { writeObjectives } from '../src/ai/objectives'
import { populateFromType } from '../src/ai/populate'
import { reviewCoverage, reviewMessages, reviewRepeats, reviewWordingBatch } from '../src/ai/wording'
import { blankQuestion, seedActivity } from '../src/data/seed'
import { evaluate } from '../src/quality/evaluate'
import type { Activity, Question } from '../src/types'

/**
 * Runs the app's own AI functions against candidate models over Braintrust's proxy and scores each answer with a check the task can state (a planted problem found, a
 * rule the app's built-in checks enforce, a shape the parser needs). Does nothing unless EVAL_MODELS is set:
 *
 *   EVAL_MODELS=1 pnpm exec vitest run scripts/eval-models.test.ts
 *
 * Needs BRAINTRUST_API_KEY in .env.local. Results go to EVAL_OUT (default scripts/eval-models.result.json). Prices are per million tokens, from OpenAI's pricing page.
 */
const env = { ...loadEnv('development', process.cwd(), ''), ...process.env } as Record<string, string | undefined>
const PRICE: Record<string, { input: number; cached: number; output: number }> = {
  'gpt-6-luna': { input: 0.1, cached: 0.01, output: 0.5 },
  'gpt-6.1-terra': { input: 1, cached: 0.05, output: 5 },
  'gpt-6-sol': { input: 2, cached: 0.2, output: 10 },
}
const CONFIGS = [
  { id: 'luna-none', model: 'gpt-6-luna', effort: 'none' },
  { id: 'luna-low', model: 'gpt-6-luna', effort: 'low' },
  { id: 'terra-low', model: 'gpt-6.1-terra', effort: 'low' },
  { id: 'sol-low', model: 'gpt-6-sol', effort: 'low' },
]
const REPEATS = Number(env.EVAL_REPEATS || 2)

interface Tally { calls: number; ms: number; input: number; cached: number; output: number; errors: string[] }
const als = new AsyncLocalStorage<{ cfg: (typeof CONFIGS)[number]; tally: Tally }>()

const realFetch = globalThis.fetch
globalThis.fetch = (async (url: unknown, init?: RequestInit) => {
  const store = als.getStore()
  if (!store || !String(url).endsWith('/api/chat')) return realFetch(url as string, init)
  const { cfg, tally } = store
  const request = JSON.parse(String(init?.body))
  const messages = toOpenAiMessages(request.systemInstruction, request.contents)
  const ask = (effort: string | null) =>
    realFetch('https://api.braintrust.dev/v1/proxy/chat/completions', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${env.BRAINTRUST_API_KEY}` },
      body: JSON.stringify({ model: cfg.model, messages, ...(request.json ? { response_format: { type: 'json_object' } } : {}), ...(effort ? { reasoning_effort: effort } : {}) }),
    })
  const started = Date.now()
  let response = await ask(cfg.effort)
  if (response.status === 400) response = await ask(null)
  tally.ms += Date.now() - started
  tally.calls++
  const json = (await response.json().catch(() => ({}))) as { choices?: { message?: { content?: string } }[]; usage?: { prompt_tokens?: number; completion_tokens?: number; prompt_tokens_details?: { cached_tokens?: number } }; error?: { message?: string } }
  if (!response.ok) {
    tally.errors.push(`HTTP ${response.status} ${json.error?.message?.slice(0, 80) ?? ''}`)
    return new Response(JSON.stringify({ error: 'upstream_failed' }), { status: 502 })
  }
  const cached = json.usage?.prompt_tokens_details?.cached_tokens ?? 0
  tally.input += (json.usage?.prompt_tokens ?? 0) - cached
  tally.cached += cached
  tally.output += json.usage?.completion_tokens ?? 0
  return new Response(JSON.stringify({ text: json.choices?.[0]?.message?.content ?? '', functionCalls: [] }), { status: 200 })
}) as typeof fetch

const base: Activity = seedActivity()
const q = (text: string, extra: Partial<Question> = {}): Question => ({ ...blankQuestion('open-end'), id: `q-${text.slice(0, 8)}-${Math.random().toString(36).slice(2, 6)}`, text, ...extra })
const words = (s: string) => s.trim().split(/\s+/).filter(Boolean).length
const wordingRules = new Set(['QLT-7', 'QLT-L1', 'QLT-L2', 'QLT-L5', 'QLT-L6', 'QLT-L7', 'QLT-14', 'QLT-LONG', 'ERR-10'])
const objectives = ['Understand why subscribers join the meal kit service', 'Understand why subscribers cancel', 'Identify how price affects the decision to stay']

type Outcome = { ok: boolean; note: string }
const TASKS: { id: string; tier: string; run: () => Promise<Outcome> }[] = [
  { id: 'study-naming', tier: 'light', run: async () => {
    const n = await nameStudy({ goal: base.goal, audience: base.audienceDescription, objectives, questions: base.questions.slice(0, 4).map((x) => x.text) })
    return { ok: words(n) >= 3 && words(n) <= 5 && n.length <= 50 && !/^(research|study|survey)/i.test(n), note: n }
  } },
  { id: 'research-type-choice', tier: 'light', run: async () => {
    const t = await inferResearchType('Test how people use our checkout prototype: they share their screen while buying a pair of shoes and tell us where they get stuck.')
    return { ok: ['usability', 'website-journey', 'digital-shop-along'].includes(t), note: t }
  } },
  { id: 'answer-options', tier: 'light', run: async () => {
    const out = await proposeOptions([{ text: 'Which of these do you value most in a meal kit?', kind: 'select-one' }, { text: 'How often do you cook dinner at home?', kind: 'select-one' }], base.goal, base.audienceDescription)
    const good = out.length === 2 && out.every((l) => l.length >= 3 && l.length <= 6 && new Set(l.map((o) => o.toLowerCase())).size === l.length && !l.some((o) => /^other/i.test(o)))
    return { ok: good, note: out.map((l) => l.length).join('/') }
  } },
  { id: 'learning-objectives', tier: 'light', run: async () => {
    const w = await writeObjectives({ ...base, learningObjectives: [], questions: base.questions.map((x) => ({ ...x, objectiveId: undefined })) })
    const list = w?.objectives ?? []
    const verbs = list.every((o) => /^[A-Z][a-z]+ /.test(o) && !/^(The|How|What|Why|Whether)\b/.test(o))
    return { ok: list.length >= 2 && list.length <= 5 && verbs && !!w && w.links.length === base.questions.length, note: `${list.length} objectives, verbs ${verbs}, links ${w?.links.length}/${base.questions.length}` }
  } },
  { id: 'brief-review', tier: 'light', run: async () => {
    const r = await reviewBrief({ method: base.method, goal: 'We want to prove that our new meal kit is the best on the market and get feedback from everyone.', audienceDescription: 'Everyone who buys food.', audienceSelection: undefined })
    return { ok: !!r?.goal && !!r?.audience, note: `goal ${r?.goal?.practice ?? '-'}, audience ${r?.audience?.practice ?? '-'}` }
  } },
  { id: 'objective-coverage', tier: 'light', run: async () => {
    const qs = [q('What made you start a meal kit subscription?'), q('What made you decide to cancel?')]
    const r = await reviewCoverage({ goal: base.goal, learningObjectives: objectives.map((text, i) => ({ id: `o${i + 1}`, text })), questions: qs })
    return { ok: r.gaps.length === 1 && r.gaps[0].objectiveId === 'o3', note: `gaps: ${r.gaps.map((g) => g.objectiveId).join(',') || 'none'}` }
  } },
  { id: 'repeated-questions', tier: 'light', run: async () => {
    const qs = [q('What is the main reason you subscribed?'), q('Which of these matter most to you when deciding to subscribe?', { kind: 'select-multiple', options: ['Price', 'Recipes', 'Convenience'] }), q('How do you usually plan your weekly shop?')]
    const r = await reviewRepeats(qs, [1, 2], [])
    const hit = r.repeats.get(1)
    return { ok: hit?.id === qs[0].id && !r.repeats.has(2), note: hit ? 'Q2 repeats Q1' : 'none found' }
  } },
  { id: 'wording-review', tier: 'writing', run: async () => {
    const qs = [q('Which brand did you use for your last order?', { kind: 'select-one', options: ['Ours', 'A competitor'] }), q('What made you start ordering meal kits?')]
    const m = await reviewWordingBatch({ goal: base.goal, audience: base.audienceDescription }, qs, [{ index: 0 }, { index: 1 }])
    const first = m.get(0)
    const second = m.get(1)
    const caught = !!(first?.text || first?.options?.length)
    const falseAlarm = !!(second?.text || second?.options?.length)
    return { ok: caught && !falseAlarm, note: `planted ${caught ? 'caught' : 'missed'}, clean question ${falseAlarm ? 'flagged' : 'left alone'}` }
  } },
  { id: 'welcome-goodbye-review', tier: 'writing', run: async () => {
    const r = await reviewMessages({ ...base, welcome: 'Welcome! Please answer the following questions.', goodbye: 'Bye.' })
    const w = r.welcome?.suggestion ?? ''
    return { ok: !!w && w.length <= 500 && !/[[{]/.test(w), note: w ? `${w.length} chars` : 'no suggestion' }
  } },
  { id: 'questions-from-type', tier: 'writing', run: async () => {
    const blank: Activity = { ...base, questions: [], researchType: 'concept', learningObjectives: objectives.map((text, i) => ({ id: `o${i + 1}`, text })) }
    const made = await populateFromType(blank)
    const report = evaluate({ ...blank, questions: made })
    const marked = report.findings.filter((f) => wordingRules.has(f.rule)).length
    return { ok: made.length >= 3 && marked === 0, note: `${made.length} questions, ${marked} marked by the built-in checks` }
  } },
  { id: 'improve-content', tier: 'writing', run: async () => {
    const bad = q('Do you think meal kits are too expensive?')
    const out = await improveContent({ ...base, questions: [bad], learningObjectives: [] }, { record: [`q:${bad.id}`], silent: [] })
    const text = out.questions[0]?.text ?? ''
    return { ok: text !== bad.text && !/^(do|did|does|is|are|would|can|could|will|should|has|have)\b/i.test(text), note: text.slice(0, 70) }
  } },
  { id: 'new-activity-intake', tier: 'light', run: async () => {
    const p = await proposeActivity('I want to understand why subscribers cancel our meal kit. Questions: 1. Why did you cancel? 2. How satisfied were you with delivery? 3. What would bring you back?', null, null, 'review')
    const verbatim = ['Why did you cancel?', 'How satisfied were you with delivery?', 'What would bring you back?'].every((t, i) => p.questions[i]?.text.trim() === t)
    return { ok: !!p.name && !!p.goal && p.objectives.length >= 2 && p.questions.length === 3 && verbatim, note: `${p.questions.length} questions, ${p.objectives.length} objectives, ${verbatim ? 'verbatim' : 'reworded'}` }
  } },
]

const only = env.EVAL_TASKS ? env.EVAL_TASKS.split(',') : null
const HARD: typeof TASKS = [
  { id: 'wording-hard', tier: 'writing', run: async () => {
    const qs = [
      q('Which brand did you use for your last order?', { kind: 'select-one', options: ['Ours', 'A competitor'] }),
      q('How would you rate the UX of our PDP?'),
      q('What did you think of the delivery?', { aiContext: 'Understand why.' }),
      q('What made you start ordering meal kits?'),
      q('Tell me about the last time you cooked dinner on a weeknight.'),
      q('Which football team do you support?'),
    ]
    const m = await reviewWordingBatch({ goal: base.goal, audience: base.audienceDescription, objectives: objectives.map((text, i) => ({ id: 'o' + (i + 1), text })) }, qs, qs.map((x, index) => ({ index, probing: x.aiContext ? { aiContext: x.aiContext, followUps: 2 } : undefined })))
    const flagged = (i: number) => { const r = m.get(i); return !!(r?.text || r?.options?.length || r?.context || r?.scope) }
    const planted = [0, 1, 2, 5].filter(flagged).length
    const alarms = [3, 4].filter(flagged).length
    return { ok: planted === 4 && alarms === 0, note: `planted ${planted}/4, false alarms ${alarms}/2` }
  } },
  { id: 'improve-hard', tier: 'writing', run: async () => {
    const bad = [q('Do you like the recipes and is the delivery on time?'), q('If you answered yes to the last question, how often do you usually cancel?'), q('Why do you obviously prefer our cheaper plan, and why?')]
    const out = await improveContent({ ...base, questions: bad, learningObjectives: [] }, { record: bad.map((x) => `q:${x.id}` as const), silent: [] })
    const marked = evaluate({ ...base, questions: out.questions, learningObjectives: [] }).findings.filter((f) => wordingRules.has(f.rule)).length
    const changed = out.questions.filter((x, i) => x.text !== bad[i].text).length
    return { ok: changed === 3 && marked === 0, note: `${changed}/3 rewritten, ${marked} still marked` }
  } },
  { id: 'brief-good', tier: 'light', run: async () => {
    const r = await reviewBrief({ method: base.method, goal: 'Understand why subscribers of a weekly meal kit cancel within their first three months and which parts of the service (price, recipes, delivery) drive that choice, so we can decide what to improve first.', audienceDescription: 'US adults who subscribed to a weekly meal kit service in the last 12 months and cancelled it, split between those who cancelled within three months and those who stayed longer.', audienceSelection: undefined })
    return { ok: !r?.goal && !r?.audience, note: `false alarms: goal ${r?.goal?.practice ?? '-'}, audience ${r?.audience?.practice ?? '-'}` }
  } },
]
if (env.EVAL_HARD) TASKS.push(...HARD)

describe.skipIf(!env.EVAL_MODELS)('model evaluation', () => {
  it('runs every task on every candidate', async () => {
    expect(env.BRAINTRUST_API_KEY, 'BRAINTRUST_API_KEY is not set').toBeTruthy()
    const results: Record<string, unknown> = {}
    await Promise.all(
      CONFIGS.map(async (cfg) => {
        const tally: Tally = { calls: 0, ms: 0, input: 0, cached: 0, output: 0, errors: [] }
        const rows: Record<string, { pass: number; runs: number; notes: string[] }> = {}
        await als.run({ cfg, tally }, async () => {
          for (const task of TASKS.filter((x) => !only || only.includes(x.id))) {
            const row = (rows[task.id] = { pass: 0, runs: 0, notes: [] })
            for (let i = 0; i < REPEATS; i++) {
              row.runs++
              try {
                const out = await task.run()
                if (out.ok) row.pass++
                row.notes.push(`${out.ok ? 'pass' : 'FAIL'}: ${out.note}`)
              } catch (err) {
                row.notes.push(`FAIL: ${err instanceof Error ? err.message.slice(0, 80) : 'error'}`)
              }
            }
          }
        })
        const p = PRICE[cfg.model]
        const cost = (tally.input * p.input + tally.cached * p.cached + tally.output * p.output) / 1e6
        results[cfg.id] = { cfg, rows, tally: { ...tally, cost, avgSeconds: tally.calls ? tally.ms / tally.calls / 1000 : 0 } }
      }),
    )
    fs.writeFileSync(env.EVAL_OUT || 'scripts/eval-models.result.json', JSON.stringify(results, null, 1))
  }, 1_500_000)
})
