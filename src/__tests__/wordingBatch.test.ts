import { beforeEach, describe, expect, it, vi } from 'vitest'
import { askJson } from '../ai/askJson'
import { localWordingReview } from '../ai/localWording'
import { reviewWordingBatch, wordingKey } from '../ai/wording'
import { BATCH_SIZE, MAX_STORED, STORE_KEY, loadStore, runWordingReview } from '../ai/wordingRun'
import { blankQuestion, seedActivity } from '../data/seed'
import type { Activity, Question } from '../types'

vi.mock('../ai/askJson', () => ({ askJson: vi.fn() }))
vi.mock('../ai/localWording', () => ({ localWordingReview: vi.fn(async () => null) }))

const ask = vi.mocked(askJson)
const local = vi.mocked(localWordingReview)

const question = (n: number, over: Partial<Question> = {}): Question => ({ ...blankQuestion('open-end'), id: `q${n}`, text: `Tell me about the topic number ${n} in your own words?`, followUps: 0, ...over })
const study = (count: number): Activity => ({ ...seedActivity(), goal: 'Learn why people stay subscribed', audienceDescription: 'Meal kit subscribers', questions: Array.from({ length: count }, (_, i) => question(i + 1)) })
/** The prompt a call sent. */
const promptOf = (call: number) => (ask.mock.calls[call][1][0].parts![0] as { text: string }).text
const reviewed = (prompt: string) => [...prompt.matchAll(/^(\d+)\. REVIEW/gm)].map((m) => Number(m[1]))
/** A reply with a note on each of the numbered questions. */
const reply = (numbers: number[], extra: Record<number, object> = {}) => ({ reviews: numbers.map((number) => ({ number, text: { note: `Ask question ${number} in plainer words.`, kind: 'engagement' }, options: [], ...extra[number] })) })

let activity: Activity
let store: Map<string, string>
const dispatch = vi.fn()
const run = (ids = activity.questions.map((q) => q.id), cache = loadStore()) => runWordingReview({ ids, current: () => true, latest: () => activity, cache, dispatch, handled: () => {} })
const noted = () => dispatch.mock.calls.map((c) => c[0].id as string)

beforeEach(() => {
  vi.clearAllMocks()
  store = new Map()
  vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) })
  vi.stubGlobal('window', { setTimeout })
  console.error = () => {}
  activity = study(4)
})

describe('wording review in one request', () => {
  it('sends every uncached question in a single call and applies each result', async () => {
    ask.mockResolvedValueOnce(reply([1, 2, 3, 4]))
    await run()
    expect(ask).toHaveBeenCalledTimes(1)
    expect(reviewed(promptOf(0))).toEqual([1, 2, 3, 4])
    // thinkingBudget stays 0 (json) and the researcher's feedback still applies (learn).
    expect(ask.mock.calls[0][2]).toBe(true)
    expect(noted().sort()).toEqual(['q1', 'q2', 'q3', 'q4'])
    expect(JSON.parse(store.get(STORE_KEY)!)).toBeTypeOf('object')
    expect(Object.keys(JSON.parse(store.get(STORE_KEY)!))).toHaveLength(4)
  })

  it('makes no call when every question is remembered, and still applies the remembered reviews', async () => {
    ask.mockResolvedValueOnce(reply([1, 2, 3, 4]))
    const cache = loadStore()
    await run(undefined, cache)
    dispatch.mockClear()
    // An activity with the same wording (and no notes yet) gets the remembered notes without a call.
    activity = study(4)
    await run(undefined, loadStore())
    expect(ask).toHaveBeenCalledTimes(1)
    expect(noted()).toHaveLength(4)
  })

  it('sends only the questions that are not remembered, but lists the whole study', async () => {
    ask.mockResolvedValueOnce(reply([1, 2, 3, 4]))
    await run()
    activity = { ...activity, questions: activity.questions.map((q, i) => (i === 3 ? { ...q, text: 'A reworded last question about your weekly shop?' } : q)) }
    ask.mockResolvedValueOnce(reply([4]))
    await run()
    expect(ask).toHaveBeenCalledTimes(2)
    expect(reviewed(promptOf(1))).toEqual([4])
    for (const q of activity.questions) expect(promptOf(1)).toContain(q.text)
  })

  it('reads the goal, audience and welcome once, with options and Context for AI under the questions to review', async () => {
    const choice = question(2, { kind: 'select-one', options: ['Price', 'Taste'] })
    const probed = question(3, { followUps: 2, aiContext: 'Listen for the main trigger.' })
    activity = { ...study(3), welcomeTitle: '', welcome: 'Welcome to the study', questions: [question(1, { kind: 'select-one', options: ['Yes', 'No'] }), choice, probed] }
    ask.mockResolvedValueOnce(reply([2, 3]))
    await run(['q2', 'q3'])
    const p = promptOf(0)
    expect(p.match(/Research goal:/g)).toHaveLength(1)
    expect(p.match(/Target audience:/g)).toHaveLength(1)
    expect(p).toContain('Welcome message shown first: Welcome to the study')
    // The earlier choice question is context: its options are inline. The marked one has them numbered.
    expect(p).toContain('(options: Yes | No)')
    expect(p).toContain('   Answer options:\n   1. Price\n   2. Taste')
    expect(p).toContain('Context for AI (the moderator may ask up to 2 follow-up questions): Listen for the main trigger.')
    expect(p.match(/Context for AI/g)).toHaveLength(1)
  })

  it('caches the valid items of a reply that skips a question and asks again only for the skipped one', async () => {
    ask.mockResolvedValueOnce(reply([1, 2, 4])).mockResolvedValueOnce(reply([3]))
    await run()
    expect(ask).toHaveBeenCalledTimes(2)
    expect(reviewed(promptOf(1))).toEqual([3])
    expect(Object.keys(JSON.parse(store.get(STORE_KEY)!))).toHaveLength(4)
    expect(noted().sort()).toEqual(['q1', 'q2', 'q3', 'q4'])
  })

  it('falls back to the local model for a question still missing after the second call, and does not remember that as the AI’s', async () => {
    ask.mockResolvedValueOnce(reply([1, 2, 4])).mockResolvedValueOnce({ reviews: [{ note: 'no number' }, null, 'junk'] })
    local.mockResolvedValueOnce({ options: [], scope: { note: 'Reword or remove it.' } })
    await run()
    expect(ask).toHaveBeenCalledTimes(2)
    expect(local).toHaveBeenCalledTimes(1)
    expect(local.mock.calls[0][1].text).toBe(activity.questions[2].text)
    expect(Object.keys(JSON.parse(store.get(STORE_KEY)!))).toHaveLength(3)
    expect(dispatch.mock.calls.find((c) => c[0].id === 'q3')![0].updates.scopeNote).toBe('Reword or remove it.')
  })

  it('treats a reply without a reviews list, or with an unknown or repeated number, as nothing reviewed', async () => {
    const qs = activity.questions
    ask.mockResolvedValueOnce({ text: 'x' })
    expect((await reviewWordingBatch({ goal: '', audience: '' }, qs, [{ index: 0 }])).size).toBe(0)
    ask.mockResolvedValueOnce(reply([9, 2, 2]))
    const got = await reviewWordingBatch({ goal: '', audience: '' }, qs, [{ index: 0 }, { index: 1 }])
    expect([...got.keys()]).toEqual([1])
  })

  it('ignores a repeat that points to a later question, keeps one that points to an earlier one', async () => {
    ask.mockResolvedValueOnce(reply([1, 2, 3, 4], { 1: { repeats: { number: 2, note: 'both ask the same' } }, 2: { repeats: { number: 1, note: 'both ask the same' } }, 3: { repeats: { number: 3, note: 'itself' } } }))
    await run()
    const updates = (id: string) => dispatch.mock.calls.find((c) => c[0].id === id)![0].updates
    expect(updates('q1').repeatOf).toBeUndefined()
    expect(updates('q2').repeatOf).toEqual({ id: 'q1', key: wordingKey(activity.questions[0]), note: 'both ask the same' })
    expect(updates('q3').repeatOf).toBeUndefined()
  })

  it('drops a result for a question that was reworded while the AI was reading, but still remembers it', async () => {
    ask.mockImplementationOnce(async () => {
      activity = { ...activity, questions: activity.questions.map((q) => (q.id === 'q3' ? { ...q, text: 'Something else entirely, said differently?' } : q)) }
      return reply([1, 2, 3, 4])
    })
    await run()
    expect(noted()).not.toContain('q3')
    // q4's key depends on q3's wording, so it is stale too; q1 and q2 stand.
    expect(noted().sort()).toEqual(['q1', 'q2'])
    expect(Object.keys(JSON.parse(store.get(STORE_KEY)!))).toHaveLength(4)
  })

  it('keeps no more than the last 400 reviews', async () => {
    store.set(STORE_KEY, JSON.stringify(Object.fromEntries(Array.from({ length: MAX_STORED }, (_, i) => [`old-${i}`, { options: [] }]))))
    ask.mockResolvedValueOnce(reply([1, 2, 3, 4]))
    await run()
    const kept = Object.keys(JSON.parse(store.get(STORE_KEY)!))
    expect(kept).toHaveLength(MAX_STORED)
    expect(kept).not.toContain('old-0')
    expect(kept.filter((k) => !k.startsWith('old-'))).toHaveLength(4)
  })

  it('splits more than 20 questions into several requests, each with the whole study', async () => {
    activity = study(BATCH_SIZE + 5)
    ask.mockResolvedValueOnce(reply(Array.from({ length: BATCH_SIZE }, (_, i) => i + 1))).mockResolvedValueOnce(reply([21, 22, 23, 24, 25]))
    await run()
    expect(ask).toHaveBeenCalledTimes(2)
    expect(reviewed(promptOf(0))).toHaveLength(BATCH_SIZE)
    expect(reviewed(promptOf(1))).toEqual([21, 22, 23, 24, 25])
    expect(promptOf(1)).toContain(activity.questions[0].text)
  })

  it('skips questions that are too short and makes no call for them', async () => {
    activity = { ...activity, questions: [question(1, { text: 'Too short' })] }
    await run()
    expect(ask).not.toHaveBeenCalled()
  })
})
