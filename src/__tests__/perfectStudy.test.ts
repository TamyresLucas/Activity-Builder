import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../ai/askJson', () => ({ askJson: vi.fn() }))
// A failed call pauses every review for a while: nothing waits in these tests.
vi.mock('../ai/cooldown', () => ({ waitForReviews: async () => undefined, pauseAfter: () => undefined, pauseReviews: () => undefined, sleep: async () => undefined }))
import { askJson } from '../ai/askJson'
import { buildActivity, withMessagesFor } from '../ai/intake'
import { perfectStudy } from '../ai/perfect'
import { unaddressedObjectives } from '../ai/review'
import { coverageKey, messagesKey } from '../ai/wording'
import { blankQuestion } from '../data/seed'
import { evaluate } from '../quality/evaluate'
import { objectivesOf, type Activity, type Question } from '../types'

// What a model would answer to the prompts for this study, written by hand (nothing calls an API): the pre-landing pass is tested, not how well a model finds things.
const proposal: any = {
  name: 'Campus facilities satisfaction',
  goal: 'I want to understand how satisfied university students are with the new campus facilities, so the university can decide what to improve next.',
  audience: 'US undergraduate students who have used at least one of the new campus facilities this semester.',
  objectives: ['Understand how satisfied students are with each of the new facilities.', 'Identify what students like and dislike about the facilities.', 'Learn which improvements students would prioritize for future renovations.'],
  questions: [],
  settings: {},
  intro: '',
  outro: '',
  clarifications: [],
}

const q = (id: string, text: string, objective: number, over: Partial<Question> = {}): Question => ({
  ...blankQuestion('open-end'),
  id,
  text,
  label: '',
  aiContext: 'Listen for the specific facility, why they went and how it went; if the answer is vague, probe for a concrete example.',
  followUps: 2,
  inferred: ['label', 'kind', 'followUps', 'aiContext'],
  objectiveId: objective ? `obj-${objective}` : undefined,
  ...over,
})

/** A blank study filled from its research method, as the builder gets it: two objectives covered, the third with no question, a repeat and a question a model would reword. */
const filled = (): Activity => {
  let a = buildActivity(proposal, 'ai-interview', 'P', { language: 'English', recordVideo: false } as any, 'as-written')
  a = { ...a, researchType: 'jobs-to-be-done' as any }
  const ids = objectivesOf(a).map((o) => o.id)
  const link = (n: number) => ids[n - 1]
  a = {
    ...a,
    questions: [
      q('q1', 'Tell me about the last time you used one of the new campus facilities.', 1, { objectiveId: link(1) }),
      q('q2', 'What do you like most about the facility you use most?', 2, { objectiveId: link(2) }),
      q('q3', 'What frustrates you when you use these facilities?', 2, { objectiveId: link(2) }),
      q('q4', 'What do you like best about the facility you use the most?', 2, { objectiveId: link(2) }),
      q('q5', 'How would you describe your overall experience with the new classrooms?', 0),
    ],
  }
  return withMessagesFor(a, {})
}

type Call = { slug: string; n: number; contents?: unknown }
/** The model's answers, by prompt; `seen` counts the calls to each, so the second reading of the wording is the clean one. */
function play(over: Partial<Record<string, (call: Call) => unknown>> = {}) {
  const seen = new Map<string, number>()
  const reviews = (count: number, special: Record<number, unknown> = {}) => ({ reviews: Array.from({ length: count }, (_, i) => ({ number: i + 1, text: null, options: [], scope: null, focus: null, context: null, ...(special[i + 1] as object) })) })
  const answers: Record<string, (call: Call) => unknown> = {
    'wording-review': ({ n }) => reviews(8, n === 1 ? { 3: { text: { note: 'Add ‘if anything’ so it does not assume a frustration.', title: 'Do not assume a frustration.', suggestion: 'What, if anything, frustrates you when you use these facilities?', kind: 'confusing' } } } : {}),
    'repeated-questions': ({ n }) => (n === 1 ? { repeats: [{ number: 4, of: 2, note: 'This asks the same thing as Question 2.', combined: 'What do you like most about the facility you use the most?' }], topics: [] } : { repeats: [], topics: [] }),
    'objective-coverage': ({ n }) => ({ coverage: [{ objective: 1, covered: true }, { objective: 2, covered: true }, { objective: 3, covered: n > 1 }].map((c) => (c.covered ? c : { ...c, note: 'No question asks which improvements students would prioritize.', question: 'Which improvement to the new facilities would matter most to you, and why?' })), assign: [] }),
    'chat-quality-review': () => ({ issues: [], recommendations: [{ objective: 3, text: 'Which improvement to the new facilities would matter most to you, and why?', kind: 'open-end', label: 'Top improvement', context: 'Listen for the improvement they would make first and why it matters to them; if the answer is vague, probe for a concrete example.', followUps: 2 }] }),
    'welcome-goodbye-review': () => ({ welcomeTitle: null, welcome: null, goodbyeTitle: null, goodbye: null }),
    // The repair request lists the questions the built-in checks still mark: "and why" is the second question in one, so it goes.
    'populate-repair': ({ contents }) => ({ fixes: (JSON.parse(((contents as any)[0].parts[0] as { text: string }).text) as { n: number; text: string }[]).map((x) => ({ n: x.n, text: x.text.replace(', and why?', '?') })) }),
    ...over,
  }
  vi.mocked(askJson).mockImplementation((async (_system: string, contents: unknown, _json: boolean, _tier: string, opts?: { slug?: string }) => {
    const slug = opts?.slug ?? ''
    const n = (seen.get(slug) ?? 0) + 1
    seen.set(slug, n)
    if (!answers[slug]) throw new Error(`unexpected prompt: ${slug}`)
    return answers[slug]({ slug, n, contents })
  }) as never)
  return seen
}

beforeEach(() => {
  vi.mocked(askJson).mockReset()
  try {
    localStorage.clear()
  } catch {
    /* no storage in this environment */
  }
})

describe('a blank study lands with nothing left to fix', () => {
  it('rewrites what the review offers, merges the repeat, covers the objective with a question linked to it, and leaves no finding', async () => {
    const seen = play()
    const start = filled()
    const out = await perfectStudy(start, { refresh: (a) => withMessagesFor(a, {}) })
    const texts = out.questions.map((x) => x.text)
    // The review's rewording was applied, and the repeat went into the earlier question.
    expect(texts).toContain('What, if anything, frustrates you when you use these facilities?')
    expect(texts).not.toContain('What frustrates you when you use these facilities?')
    expect(texts).not.toContain('What do you like best about the facility you use the most?')
    expect(out.questions.find((x) => x.id === 'q2')!.text).toBe('What do you like most about the facility you use the most?')
    // The objective with no question has one, linked to it and tagged Inferred like the other questions the AI wrote.
    const third = objectivesOf(out)[2]
    const added = out.questions.find((x) => x.objectiveId === third.id)!
    expect(added.text).toBe('Which improvement to the new facilities would matter most to you?')
    expect(added.inferred).toContain('aiContext')
    expect(unaddressedObjectives(out)).toEqual([])
    // The questions changed after the coverage was read, so it is not kept (Run quality check reads it again); the message review had nothing to offer, so it is kept.
    expect(out.coverageReview).toBeUndefined()
    expect(out.messageReview?.key).toBe(messagesKey(out))
    expect(evaluate(out).findings.map((f) => `${f.rule} ${f.target} ${f.summary}`)).toEqual([])
    // Each review is read once (Zolin's log review, 2026-11-19).
    for (const slug of ['objective-coverage', 'chat-quality-review', 'wording-review', 'repeated-questions', 'welcome-goodbye-review']) expect(seen.get(slug)).toBe(1)
  })

  it('leaves a clean study as it is, and asks for no more than one reading of each thing', async () => {
    const seen = play({ 'wording-review': () => ({ reviews: Array.from({ length: 8 }, (_, i) => ({ number: i + 1, text: null, options: [], scope: null, focus: null, context: null })) }), 'repeated-questions': () => ({ repeats: [], topics: [] }), 'objective-coverage': () => ({ coverage: [1, 2, 3].map((objective) => ({ objective, covered: true })), assign: [] }) })
    const base = filled()
    const kept = base.questions.filter((x) => x.id !== 'q4')
    const start = { ...base, questions: kept.map((x, i) => ({ ...x, objectiveId: objectivesOf(base)[[0, 1, 2, 1][i]].id })) }
    const out = await perfectStudy(start)
    expect(out.questions.map((x) => x.text)).toEqual(start.questions.map((x) => x.text))
    expect(seen.get('wording-review')).toBe(1)
    expect(seen.get('chat-quality-review')).toBe(1)
    // Nothing changed after the coverage was read: it is kept, by the key the builder's review reads.
    expect(out.coverageReview?.key).toBe(coverageKey(out))
    expect(out.coverageReview?.gaps).toEqual([])
  })

  it('a same-topic overlap is not a reason to reword a question before landing (it shows when the researcher runs the quality check)', async () => {
    const overlap = { 'wording-review': () => ({ reviews: Array.from({ length: 8 }, (_, i) => ({ number: i + 1, text: null, options: [], scope: null, focus: null, context: null })) }), 'repeated-questions': () => ({ repeats: [], topics: [{ number: 2, of: 1, note: 'Using a facility may shape what they like.', suggestion: 'What would make the facility you use most even better for you?' }] }), 'objective-coverage': () => ({ coverage: [1, 2, 3].map((objective) => ({ objective, covered: true })), assign: [] }) }
    const base = filled()
    const kept = base.questions.filter((x) => x.id !== 'q4')
    const start = { ...base, questions: kept.map((x, i) => ({ ...x, objectiveId: objectivesOf(base)[[0, 1, 2, 1][i]].id })) }
    play(overlap)
    const out = await perfectStudy(start, { messages: false })
    expect(out.questions.find((x) => x.id === 'q2')!.text).toBe('What do you like most about the facility you use most?')
  })

  it('never combines away the only question for a learning objective', async () => {
    // Question 4 repeats question 2, but it is the only question for the third objective: it stays (Zolin's log review, 2026-11-19).
    const seen = play({ 'objective-coverage': () => ({ coverage: [1, 2, 3].map((objective) => ({ objective, covered: true })), assign: [] }) })
    const base = filled()
    const ids = objectivesOf(base).map((o) => o.id)
    const start = { ...base, questions: base.questions.map((x) => (x.id === 'q4' ? { ...x, objectiveId: ids[2] } : x.id === 'q5' ? { ...x, objectiveId: ids[0] } : x)) }
    const out = await perfectStudy(start, { messages: false })
    expect(out.questions.some((x) => x.id === 'q4')).toBe(true)
    expect(unaddressedObjectives(out)).toEqual([])
    expect(seen.get('repeated-questions')).toBe(1)
  })

  it('degrades: when no model answers the study lands as it is', async () => {
    vi.mocked(askJson).mockRejectedValue(new Error('busy'))
    const start = filled()
    const out = await perfectStudy(start)
    // Nothing the AI offers is applied, and nothing is remembered as read; the built-in checks' own fixes still are (a repeated question is dropped).
    expect(out.questions.every((x) => start.questions.some((y) => y.text === x.text))).toBe(true)
    expect(out.coverageReview).toBeUndefined()
    expect(out.messageReview).toBeUndefined()
  })

  it('degrades: an answer that cannot be read changes nothing', async () => {
    play({ 'wording-review': () => 'not json', 'objective-coverage': () => ({}), 'repeated-questions': () => ({}), 'welcome-goodbye-review': () => ({}) })
    const start = filled()
    const out = await perfectStudy(start)
    // Its own questions stay; an objective still without a question gets the chat check's recommendation, and nothing is remembered as read by the AI.
    expect(start.questions.map((x) => x.text).filter((t) => !out.questions.some((x) => x.text === t))).toEqual(['What do you like best about the facility you use the most?'])
    expect(out.coverageReview).toBeUndefined()
  })

  it('does nothing for a study with no questions', async () => {
    play()
    const blank = { ...filled(), questions: [] }
    expect(await perfectStudy(blank)).toBe(blank)
    expect(askJson).not.toHaveBeenCalled()
  })
})

// Tamy, 2026-11-12: the welcome and goodbye the app wrote land passing the quality checks; the researcher's own are never touched.
import { reviewWrittenMessages } from '../ai/perfect'
describe('the welcome and goodbye the app wrote are reviewed before landing', () => {
  it('takes the review’s rewording for a field the app wrote, reading it once', async () => {
    const a = filled()
    const better = a.welcome!.replace('We take the topics one at a time.', 'We take the topics one at a time, and there are no right or wrong answers.')
    play({ 'welcome-goodbye-review': ({ n }) => (n === 1 ? { welcomeTitle: null, welcome: { note: 'Say how the interview is structured.', suggestion: better }, goodbyeTitle: null, goodbye: { note: 'Shorter.', suggestion: 'Thank you for your time! Your answers will help the university decide what to improve next.' } } : { welcomeTitle: null, welcome: null, goodbyeTitle: null, goodbye: null }) })
    const out = await reviewWrittenMessages(a, ['welcomeTitle', 'welcome'])
    expect(out.welcome).toBe(better)
    // The goodbye was not the app's to change here.
    expect(out.goodbye).toBe(a.goodbye)
    // The review read the old welcome: it is not kept, and it is not read again.
    expect(out.messageReview).toBeUndefined()
    expect(vi.mocked(askJson).mock.calls.filter((c) => (c[4] as { slug?: string } | undefined)?.slug === 'welcome-goodbye-review')).toHaveLength(1)
    expect(evaluate(out).findings.filter((f) => f.target === 'welcome').length).toBeLessThanOrEqual(evaluate(a).findings.filter((f) => f.target === 'welcome').length)
  })
  it('does not take a rewording that the built-in checks would mark', async () => {
    const a = filled()
    play({ 'welcome-goodbye-review': () => ({ welcomeTitle: null, welcome: { note: 'Shorter.', suggestion: 'Thanks for joining! Let’s talk about the new campus facilities and what you think of them.' }, goodbyeTitle: null, goodbye: null }) })
    const out = await reviewWrittenMessages(a, ['welcome'])
    expect(out.welcome).toBe(a.welcome)
  })
  it('leaves the messages as they are when no model answers', async () => {
    const a = filled()
    vi.mocked(askJson).mockRejectedValue(new Error('offline'))
    const out = await reviewWrittenMessages(a, ['welcome', 'goodbye'])
    expect(out.welcome).toBe(a.welcome)
    expect(out.goodbye).toBe(a.goodbye)
  })
})

// QA, 2026-11-12: a re-review after the chat changed one drafted question changes only that one; the questions the last review passed keep their wording.
describe('a re-review limited to the changed questions', () => {
  it('leaves the other questions as they are', async () => {
    const a = filled()
    play()
    const out = await perfectStudy(a, { messages: false, only: new Set(['q1']) })
    // The model would reword question 3 ("What frustrates you…"), but it is not one of the changed questions.
    expect(out.questions.find((q) => q.id === 'q3')?.text).toBe('What frustrates you when you use these facilities?')
  })
})
