import { beforeEach, describe, expect, it, vi } from 'vitest'
import { askJson } from '../ai/askJson'
import { localWordingReview } from '../ai/localWording'
import { MAX_PROMPT_TEXT, reviewRepeats, reviewWordingBatch, wordingKey } from '../ai/wording'
import { MAX_BATCH, MAX_STORED, STORE_KEY, loadStore, runWordingReview } from '../ai/wordingRun'
import { blankQuestion, seedActivity } from '../data/seed'
import type { Activity, Question } from '../types'

vi.mock('../ai/askJson', () => ({ askJson: vi.fn() }))
vi.mock('../ai/localWording', () => ({ localWordingReview: vi.fn(async () => null) }))

const ask = vi.mocked(askJson)
const local = vi.mocked(localWordingReview)

const question = (n: number, over: Partial<Question> = {}): Question => ({ ...blankQuestion('open-end'), id: `q${n}`, text: `Tell me about the topic number ${n} in your own words?`, followUps: 0, ...over })
const study = (count: number): Activity => ({ ...seedActivity(), goal: 'Learn why people stay subscribed', audienceDescription: 'Meal kit subscribers', questions: Array.from({ length: count }, (_, i) => question(i + 1)) })

/** The repeats request has its own system prompt: the mock answers it apart from the wording batches. */
const isRepeats = (system: unknown) => String(system).includes('numbers of the questions to check')
type Reply = unknown | Error | (() => unknown)
let batches: Reply[]
let repeatsReply: Reply
const answer = (r: Reply) => {
  const v = typeof r === 'function' ? (r as () => unknown)() : r
  if (v instanceof Error) throw v
  return v
}
/** Queues the next answer to a wording batch. */
const batch = (...replies: Reply[]) => void batches.push(...replies)
const batchCalls = () => ask.mock.calls.filter((c) => !isRepeats(c[0]))
const repeatCalls = () => ask.mock.calls.filter((c) => isRepeats(c[0]))
const textOf = (call: unknown[]) => ((call[1] as { parts: { text: string }[] }[])[0].parts[0].text)
/** The prompt the nth wording batch sent. */
const promptOf = (n: number) => textOf(batchCalls()[n])
const reviewed = (prompt: string) => [...prompt.matchAll(/^(\d+)\. REVIEW/gm)].map((m) => Number(m[1]))
/** A reply with a note on each of the numbered questions. */
const reply = (numbers: number[], extra: Record<number, object> = {}) => ({ reviews: numbers.map((number) => ({ number, text: { note: `Ask question ${number} in plainer words.`, kind: 'engagement' }, options: [], ...extra[number] })) })

let activity: Activity
let store: Map<string, string>
const dispatch = vi.fn()
const run = (ids = activity.questions.map((q) => q.id), cache = loadStore()) => runWordingReview({ ids, current: () => true, latest: () => activity, cache, dispatch, handled: () => {} })
const noted = () => dispatch.mock.calls.map((c) => c[0].id as string)
const updates = (id: string) => dispatch.mock.calls.find((c) => c[0].id === id)![0].updates
const stored = () => Object.keys(JSON.parse(store.get(STORE_KEY) ?? '{}'))

beforeEach(() => {
  vi.clearAllMocks()
  store = new Map()
  batches = []
  repeatsReply = { repeats: [] }
  ask.mockImplementation((async (system: string) => (isRepeats(system) ? answer(repeatsReply) : answer(batches.shift()))) as never)
  vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) })
  vi.stubGlobal('window', { setTimeout })
  console.error = () => {}
  activity = study(4)
})

describe('wording review in one request', () => {
  it('sends every uncached question in a single call and applies each result', async () => {
    batch(reply([1, 2, 3, 4]))
    await run()
    expect(batchCalls()).toHaveLength(1)
    expect(reviewed(promptOf(0))).toEqual([1, 2, 3, 4])
    // thinkingBudget stays 0 (json) and the researcher's feedback still applies (learn).
    expect(batchCalls()[0][2]).toBe(true)
    expect(noted().sort()).toEqual(['q1', 'q2', 'q3', 'q4'])
    expect(stored()).toHaveLength(4)
  })

  it('makes no call when every question is remembered, and still applies the remembered reviews', async () => {
    batch(reply([1, 2, 3, 4]))
    await run()
    dispatch.mockClear()
    ask.mockClear()
    // An activity with the same wording (and no notes yet) gets the remembered notes without a call.
    activity = study(4)
    await run(undefined, loadStore())
    expect(ask).not.toHaveBeenCalled()
    expect(noted()).toHaveLength(4)
  })

  it('sends only the questions that are not remembered, but lists the whole study', async () => {
    batch(reply([1, 2, 3, 4]))
    await run()
    activity = { ...activity, questions: activity.questions.map((q, i) => (i === 3 ? { ...q, text: 'A reworded last question about your weekly shop?' } : q)) }
    batch(reply([4]))
    await run()
    expect(batchCalls()).toHaveLength(2)
    expect(reviewed(promptOf(1))).toEqual([4])
    for (const q of activity.questions) expect(promptOf(1)).toContain(q.text)
  })

  it('reads the goal, audience and welcome once, with options and Context for AI under the questions to review', async () => {
    const choice = question(2, { kind: 'select-one', options: ['Price', 'Taste'] })
    const probed = question(3, { followUps: 2, aiContext: 'Listen for the main trigger.' })
    activity = { ...study(3), welcomeTitle: '', welcome: 'Welcome to the study', questions: [question(1, { kind: 'select-one', options: ['Yes', 'No'] }), choice, probed] }
    batch(reply([2, 3]))
    await run(['q2', 'q3'])
    const p = promptOf(0)
    expect(p.match(/Research goal:/g)).toHaveLength(1)
    expect(p.match(/Audience profile:/g)).toHaveLength(1)
    expect(p).toContain('Welcome message shown first: Welcome to the study')
    // The earlier choice question is context: its options are inline. The marked one has them numbered.
    expect(p).toContain('(options: Yes | No)')
    expect(p).toContain('   Answer options:\n   1. Price\n   2. Taste')
    expect(p).toContain('Context for AI (the moderator may ask up to 2 follow-up questions): Listen for the main trigger.')
    expect(p.match(/Context for AI/g)).toHaveLength(1)
  })

  it('caches the valid items of a reply that skips a question and asks again only for the skipped one', async () => {
    batch(reply([1, 2, 4]), reply([3]))
    await run()
    expect(batchCalls()).toHaveLength(2)
    expect(reviewed(promptOf(1))).toEqual([3])
    expect(stored()).toHaveLength(4)
    expect(noted().sort()).toEqual(['q1', 'q2', 'q3', 'q4'])
  })

  it('falls back to the local model for a question still missing after the second call, and does not remember that as the AI’s', async () => {
    batch(reply([1, 2, 4]), { reviews: [{ note: 'no number' }, null, 'junk'] })
    local.mockResolvedValueOnce({ options: [], scope: { note: 'Reword or remove it.' } })
    await run()
    expect(batchCalls()).toHaveLength(2)
    expect(local).toHaveBeenCalledTimes(1)
    expect(local.mock.calls[0][1].text).toBe(activity.questions[2].text)
    expect(stored()).toHaveLength(3)
    expect(updates('q3').scopeNote).toBe('Reword or remove it.')
  })

  it('treats a reply without a reviews list as unreadable, and an unknown or repeated number as nothing reviewed', async () => {
    const qs = activity.questions
    batch({ text: 'x' }, reply([9, 2, 2]))
    await expect(reviewWordingBatch({ goal: '', audience: '' }, qs, [{ index: 0 }])).rejects.toBeInstanceOf(SyntaxError)
    const got = await reviewWordingBatch({ goal: '', audience: '' }, qs, [{ index: 0 }, { index: 1 }])
    expect([...got.keys()]).toEqual([1])
  })

  it('accepts an empty item as "nothing to report": no retry, no local review, remembered', async () => {
    batch({ reviews: [1, 2, 3, 4].map((number) => ({ number, text: null, options: [], scope: null, context: null })) })
    await run()
    expect(batchCalls()).toHaveLength(1)
    expect(local).not.toHaveBeenCalled()
    expect(stored()).toHaveLength(4)
    // Nothing to put on a question that has no notes.
    expect(dispatch).not.toHaveBeenCalled()
  })

  it('reads a truncated reply again as two half batches, not the whole batch', async () => {
    batch(new SyntaxError('Unexpected end of JSON input'), reply([1, 2]), reply([3, 4]))
    await run()
    expect(batchCalls()).toHaveLength(3)
    expect(reviewed(promptOf(0))).toEqual([1, 2, 3, 4])
    expect(reviewed(promptOf(1))).toEqual([1, 2])
    expect(reviewed(promptOf(2))).toEqual([3, 4])
    expect(noted().sort()).toEqual(['q1', 'q2', 'q3', 'q4'])
  })

  it('splits a half that is cut off again, down to single questions', async () => {
    batch(new SyntaxError('cut'), new SyntaxError('cut'), reply([1]), reply([2]), reply([3, 4]))
    await run()
    expect(batchCalls()).toHaveLength(5)
    expect(reviewed(promptOf(2))).toEqual([1])
    expect(reviewed(promptOf(3))).toEqual([2])
    expect(noted().sort()).toEqual(['q1', 'q2', 'q3', 'q4'])
  })

  it('drops a result for a question that was reworded while the AI was reading, but still remembers it', async () => {
    batch(() => {
      activity = { ...activity, questions: activity.questions.map((q) => (q.id === 'q3' ? { ...q, text: 'Something else entirely, said differently?' } : q)) }
      return reply([1, 2, 3, 4])
    })
    await run()
    expect(noted()).not.toContain('q3')
    // q4's key depends on q3's wording, so it is stale too; q1 and q2 stand.
    expect(noted().sort()).toEqual(['q1', 'q2'])
    expect(stored()).toHaveLength(4)
  })

  it('keeps no more than the last 400 reviews', async () => {
    store.set(STORE_KEY, JSON.stringify(Object.fromEntries(Array.from({ length: MAX_STORED }, (_, i) => [`old-${i}`, { options: [] }]))))
    batch(reply([1, 2, 3, 4]))
    await run()
    const kept = stored()
    expect(kept).toHaveLength(MAX_STORED)
    expect(kept).not.toContain('old-0')
    expect(kept.filter((k) => !k.startsWith('old-'))).toHaveLength(4)
  })

  it('splits more than 8 questions into several requests, each with the whole study', async () => {
    activity = study(MAX_BATCH + 5)
    batch(reply(Array.from({ length: MAX_BATCH }, (_, i) => i + 1)), reply([9, 10, 11, 12, 13]))
    await run()
    expect(batchCalls()).toHaveLength(2)
    expect(reviewed(promptOf(0))).toHaveLength(MAX_BATCH)
    expect(reviewed(promptOf(1))).toEqual([9, 10, 11, 12, 13])
    expect(promptOf(1)).toContain(activity.questions[0].text)
    // The repeats are asked once for all of them, not once per batch.
    expect(repeatCalls()).toHaveLength(1)
  })

  it('cuts a very long text, option or Context for AI in the prompt only', async () => {
    const long = 'x'.repeat(5000)
    activity = { ...study(2), questions: [question(1, { kind: 'select-one', options: [long, 'Short'] }), question(2, { text: `${long}?`, followUps: 2, aiContext: long })] }
    batch(reply([1, 2]))
    await run()
    expect(promptOf(0).length).toBeLessThan(MAX_PROMPT_TEXT * 4 + 8000)
    expect(promptOf(0)).not.toContain('x'.repeat(MAX_PROMPT_TEXT + 1))
    expect(textOf(repeatCalls()[0])).not.toContain('x'.repeat(MAX_PROMPT_TEXT + 1))
    expect(activity.questions[1].aiContext).toHaveLength(5000)
  })

  it('skips questions that are too short and makes no call for them', async () => {
    activity = { ...activity, questions: [question(1, { text: 'Too short' })] }
    await run()
    expect(ask).not.toHaveBeenCalled()
  })
})

describe('repeated questions are asked for apart from the wording review', () => {
  it('keeps the repeat out of the wording batch prompt and asks for it once, with the whole study', async () => {
    batch(reply([1, 2, 3, 4]))
    await run()
    expect(repeatCalls()).toHaveLength(1)
    const system = String(batchCalls()[0][0])
    expect(system).not.toContain('"repeats"')
    expect(system).not.toContain('same information')
    expect(String(repeatCalls()[0][0])).toContain('same information')
    for (const q of activity.questions) expect(textOf(repeatCalls()[0])).toContain(q.text)
    expect(textOf(repeatCalls()[0])).toContain('Questions to check: 2, 3, 4')
  })

  it('puts the repeat on the later question and remembers it with the review', async () => {
    batch(reply([1, 2, 3, 4]))
    repeatsReply = { repeats: [{ number: 3, of: 1, note: 'both ask what drives the decision' }] }
    await run()
    expect(updates('q3').repeatOf).toEqual({ id: 'q1', key: wordingKey(activity.questions[0]), note: 'both ask what drives the decision' })
    expect(updates('q2').repeatOf).toBeUndefined()
    // Remembered: the next run asks for nothing.
    ask.mockClear()
    dispatch.mockClear()
    await run(undefined, loadStore())
    expect(ask).not.toHaveBeenCalled()
    expect(updates('q3').repeatOf).toMatchObject({ id: 'q1' })
  })

  it('ignores a repeat that points to a later question, to itself, or to nothing', async () => {
    const got = await (async () => {
      repeatsReply = { repeats: [{ number: 1, of: 2, note: 'later' }, { number: 3, of: 3, note: 'itself' }, { number: 3, of: 9, note: 'nothing' }, { number: 4, of: 2, note: '' }, { number: 4, of: 2, note: 'fine' }, { number: 4, of: 1, note: 'second finding' }] }
      return reviewRepeats(activity.questions, [0, 1, 2, 3])
    })()
    expect([...got.repeats.entries()].map(([i, r]) => [i, r.id, r.note])).toEqual([[3, 'q2', 'fine']])
  })

  it('treats a reply without a list as unreadable', async () => {
    repeatsReply = { text: 'x' }
    await expect(reviewRepeats(activity.questions, [1])).rejects.toBeInstanceOf(SyntaxError)
  })

  it('asks again once at once when the reply can not be read, then goes on without repeats', async () => {
    batch(reply([1, 2, 3, 4]))
    repeatsReply = new SyntaxError('cut')
    await run()
    expect(repeatCalls()).toHaveLength(2)
    // The wording reviews are applied, but not remembered without their repeat check: the next run asks again.
    expect(noted().sort()).toEqual(['q1', 'q2', 'q3', 'q4'])
    expect(stored()).toHaveLength(0)
  })

  it('asks for nothing when the only question to read is the first', async () => {
    batch(reply([1]))
    await run(['q1'])
    expect(repeatCalls()).toHaveLength(0)
    expect(batchCalls()).toHaveLength(1)
  })
})
