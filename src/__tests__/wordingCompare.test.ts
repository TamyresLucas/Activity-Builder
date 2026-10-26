import { describe, it, vi } from 'vitest'
import { loadEnv } from 'vite'
import { handleChat } from '../../api/chat'
import { fallbacksFromEnv } from '../../server/openrouter'
import { reviewRepeats, reviewWording, reviewWordingBatch, type WordingReview } from '../ai/wording'
import { blankQuestion, seedActivity } from '../data/seed'
import type { Question } from '../types'

/**
 * Opt-in, not part of `pnpm test`: calls the real model (key from .env.local) with the per-question path and the batched path on the same study and prints the notes side by side.
 * Run: `pnpm compare:wording` (add FORCE_FALLBACK=1 to skip Gemini and use the OpenRouter models)
 */
const q = (kind: Question['kind'], text: string, over: Partial<Question> = {}): Question => ({ ...blankQuestion(kind), id: `c${text.length}-${Math.random().toString(36).slice(2, 6)}`, text, ...over })
const GOAL = 'Understand why subscribers stay with a meal kit service instead of switching to a competitor, and which factors matter most.'
const AUDIENCE = 'Adults in the United States who have subscribed to a meal kit service for at least three months.'
const CASES: { issue: string; question: Question }[] = [
  { issue: 'generic Context for AI', question: q('open-end', 'What made you start using a meal kit subscription?', { followUps: 2, aiContext: 'Understand why.' }) },
  { issue: 'ambiguous options', question: q('select-one', 'Which meal kit do you prefer?', { options: ['Ours', 'A competitor'] }) },
  { issue: '(clean)', question: q('select-one', 'What is the main reason you subscribed?', { options: ['Price', 'Recipe variety', 'Ingredient quality', 'Convenience'] }) },
  { issue: 'semantic repeat of Q3', question: q('select-multiple', 'Which of these matter most to you when choosing a service?', { options: ['Cost', 'Variety of recipes', 'Freshness of ingredients', 'Easy to use'] }) },
  { issue: '(clean)', question: q('rating', 'How important is price when you decide to keep your subscription?', { rating: { max: 5, lowLabel: 'Not important', highLabel: 'Very important' } }) },
  { issue: 'off topic', question: q('open-end', 'Which football team do you support and why do you support them?', { followUps: 0 }) },
  { issue: 'jargon', question: q('select-one', 'How would you rate the UX of our onboarding funnel?', { options: ['Good', 'Neutral', 'Bad'] }) },
  { issue: '(clean)', question: q('open-end', 'Describe the last time you skipped a delivery.', { followUps: 2, aiContext: 'Listen for what made them skip and what they did instead; if the answer is vague, probe for a concrete example.' }) },
  { issue: 'overlapping options', question: q('select-one', 'What do you value most in a subscription?', { options: ['Cost', 'Price', 'Taste', 'Speed of delivery'] }) },
  { issue: 'context as a script', question: q('open-end', 'How could we improve the service for you?', { followUps: 2, aiContext: 'First ask what they would change. Then ask what else. Then ask how much they would pay.' }) },
]

/** The free tier is rate limited: wait out a rate limit or a busy answer and try again. */
const patiently = async <T>(call: () => Promise<T>): Promise<T> => {
  for (let attempt = 0; ; attempt++) {
    try {
      return await call()
    } catch (e) {
      const m = (e as Error).message
      // `not_configured` is what the server says when every fallback model was out for the minute.
      if (attempt >= 4 || (m !== 'rate_limited' && m !== 'busy' && m !== 'not_configured')) throw e
      await new Promise((r) => setTimeout(r, m === 'busy' ? 20_000 : 65_000))
    }
  }
}

const cut = (t: string, n = 110) => (t.length > n ? `${t.slice(0, n - 1)}…` : t)
const notes = (r: WordingReview | string) =>
  typeof r === 'string'
    ? r
    : [
        r.text && `text: ${cut(r.text.note)}`,
        ...r.options.map((o) => `opt ${o.index + 1}: ${cut(o.note)}`),
        r.repeatOf && `repeat: ${cut(r.repeatOf.note)}`,
        r.scope && `scope: ${cut(r.scope.note)}`,
        r.focus && `focus: ${cut(r.focus.note)}`,
        r.topicOverlap && `topic: ${cut(r.topicOverlap.note)}`,
        r.context && `context: ${cut(r.context.note)}`,
      ]
        .filter(Boolean)
        .join('<br>') || '—'

describe.skipIf(!process.env.COMPARE_WORDING)('per-question vs batched wording review (live model)', () => {
  it('prints the notes of both paths side by side', { timeout: 1_800_000 }, async () => {
    const env = loadEnv('development', process.cwd(), '')
    // Only the app's own /api/chat is answered here; the Gemini SDK behind it keeps using the real fetch.
    const realFetch = globalThis.fetch
    vi.stubGlobal('fetch', async (url: string, init: { body: string }) => {
      if (url !== '/api/chat') return realFetch(url, init as RequestInit)
      const r = await handleChat(JSON.parse(init.body), process.env.FORCE_FALLBACK ? undefined : env.GEMINI_API_KEY, fallbacksFromEnv(env))
      return { ok: r.status < 400, status: r.status, json: async () => r.body }
    })
    vi.stubGlobal('window', { setTimeout, clearTimeout, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => true })
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} })
    const study = { ...seedActivity(), goal: GOAL, audienceDescription: AUDIENCE }
    const questions = CASES.map((c) => c.question)
    const ctx = { goal: GOAL, audience: AUDIENCE, welcome: '' }
    const probing = (x: Question) => (x.kind === 'open-end' && x.followUps > 0 ? { aiContext: x.aiContext, followUps: x.followUps } : undefined)
    void study

    const single: (WordingReview | string)[] = []
    for (const [i, x] of questions.entries()) single.push(await patiently(() => reviewWording({ ...ctx, later: questions.slice(i + 1), probing: probing(x) }, x, questions.slice(0, i))).catch((e: Error) => `error: ${e.message}`))
    // A minute's rest, so the second path starts with a fresh rate limit.
    await new Promise((r) => setTimeout(r, 65_000))
    const batched: (WordingReview | string)[] = questions.map(() => 'no item')
    // The same handling as the app: 8 per request, and a reply that can't be read is read again as two halves.
    const readBatch = async (items: { index: number; probing?: ReturnType<typeof probing> }[]): Promise<void> => {
      try {
        const got = await patiently(() => reviewWordingBatch(ctx, questions, items))
        for (const it of items) batched[it.index] = got.get(it.index) ?? 'no item'
      } catch (e) {
        if (e instanceof SyntaxError && items.length > 1) {
          const half = Math.ceil(items.length / 2)
          await readBatch(items.slice(0, half))
          return readBatch(items.slice(half))
        }
        for (const it of items) batched[it.index] = `error: ${(e as Error).message}`
      }
    }
    for (let from = 0; from < questions.length; from += 8) await readBatch(questions.slice(from, from + 8).map((x, k) => ({ index: from + k, probing: probing(x) })))
    // Repeats are asked for apart from the batches, once for the whole study, as the app does.
    let repeatsNote = ''
    const found = await patiently(() => reviewRepeats(questions, questions.map((_, i) => i))).catch((e: Error) => {
      repeatsNote = `\nThe repeats call failed, so the batched column has no repeat or topic notes: ${e.message}`
      return { repeats: new Map(), topics: new Map() }
    })
    const repeats = found.repeats
    for (const [i, r] of repeats) if (typeof batched[i] !== 'string') batched[i] = { ...(batched[i] as WordingReview), repeatOf: r }
    for (const [i, t] of found.topics) if (typeof batched[i] !== 'string') batched[i] = { ...(batched[i] as WordingReview), topicOverlap: t }
    const rows = CASES.map((c, i) => `| ${i + 1} | ${c.issue} | ${notes(single[i])} | ${notes(batched[i])} |`)
    process.stdout.write(`\n| # | planted issue | per question | batched |\n|---|---|---|---|\n${rows.join('\n')}\n${repeatsNote}${repeats.size ? '' : '\nThe repeats call found no repeats.'}\n`)
  })
})
