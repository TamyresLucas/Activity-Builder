import { beforeEach, describe, expect, it, vi, beforeAll, afterAll } from 'vitest'

const askJson = vi.fn()
vi.mock('../ai/askJson', () => ({ askJson: (...args: unknown[]) => askJson(...args) }))

import { inferFromDocument, inferredBriefOf, type Proposal } from '../ai/intake'
import { seedActivityFor } from '../data/seed'
import { advanceIntake, type IntakeAi } from '../intake/flow'
import { activityReducer } from '../state/activityReducer'
import { restore } from '../state/useActivity'
import type { Activity } from '../types'
import { enableAllFeatures, restoreFeatures } from '../features'

// These tests cover the parts switched off in the prototype (2026-11-13): they run with them on, so the behaviour is kept for when they come back.
beforeAll(enableAllFeatures)
afterAll(restoreFeatures)

const GOAL = 'I want to understand why our subscribers stay with us instead of switching to a competing meal kit service'
const file = { name: 'brief.docx', type: 'DOCX', text: 'We run a meal kit service. We want to know why people stay.' }

describe('the model says which fields it worked out itself (its `inferred` list)', () => {
  beforeEach(() => askJson.mockReset())

  it('reads the list from the document read and ignores names that are not fields', async () => {
    askJson.mockResolvedValue({ name: 'n', goal: 'g', audience: 'a', inferred: ['audience', 'goal', 'colour'] })
    expect((await inferFromDocument(file, '')).inferred).toEqual(['audience', 'goal'])
  })
  it('keeps an empty list (nothing inferred) apart from a reply with no list', async () => {
    askJson.mockResolvedValue({ name: 'n', goal: 'g', audience: 'a', inferred: [] })
    expect((await inferFromDocument(file, '')).inferred).toEqual([])
    askJson.mockResolvedValue({ name: 'n', goal: 'g', audience: 'a' })
    expect((await inferFromDocument(file, '')).inferred).toBeUndefined()
  })
})

describe('what the chat tags Inferred follows the model’s list', () => {
  const ai = (inferred: ('goal' | 'audience' | 'objectives')[] | undefined): IntakeAi => ({
    fromDocument: vi.fn(async () => ({ name: 'Meal kit retention', goal: '', audience: 'US adults who subscribed in the last year.', objectives: ['Understand why subscribers stay.', 'Identify what they value most.'], links: [], inferred })),
    options: vi.fn(async () => []),
    full: vi.fn(async () => {
      throw new Error('not called')
    }),
  })
  const first = (a: IntakeAi) => advanceIntake({ text: GOAL, file: null, previous: null, pending: null, mode: 'review' }, a).then((r) => r.proposal)

  it('tags the audience when the model says it proposed it, and the objectives it wrote', async () => {
    const p = await first(ai(['audience', 'objectives']))
    expect(p.inferredAudience).toBe(true)
    expect(p.inferredBrief).toBe(true)
    expect(p.inferredFields).toEqual(['objectives'])
  })
  it('tags an audience the AI wrote even when its list leaves it out (no project settings to take it from yet), and keeps the list for the goal and objectives', async () => {
    const p = await first(ai(['objectives']))
    expect(p.inferredAudience).toBe(true)
    expect(p.inferredFields).toEqual(['objectives'])
  })
  it('tags no goal or objectives when the list is empty (the researcher gave the goal), and everything it wrote when there is no list', async () => {
    const none = await first(ai([]))
    expect(none.inferredBrief).toBeUndefined()
    expect(none.inferredAudience).toBe(true)
    const rules = await first(ai(undefined))
    expect(rules.inferredBrief).toBe(true)
    expect(rules.inferredAudience).toBe(true)
  })
})

describe('the built study tags the audience profile too', () => {
  const proposal = (extra: Partial<Proposal>): Pick<Proposal, 'inferredBrief' | 'inferredFields' | 'inferredAudience' | 'questions' | 'audience'> => ({
    audience: 'US adults',
    questions: [{ text: 'Why did you subscribe?', kind: 'open-end' }],
    ...extra,
  })
  it('tags it in Auto when the questions came with the researcher and the AI wrote the audience', () => {
    expect(inferredBriefOf(proposal({ inferredAudience: true, inferredBrief: true, inferredFields: ['objectives'] }), 'review', true)).toEqual(['objectives', 'audience'])
    expect(inferredBriefOf(proposal({ inferredAudience: true }), 'review', true)).toEqual(['audience'])
  })
  it('does not tag it when the researcher gave it, or when nothing was shown silently', () => {
    expect(inferredBriefOf(proposal({}), 'review', true)).toBeUndefined()
    expect(inferredBriefOf(proposal({ inferredAudience: true, questions: [] }), 'review', true)).toBeUndefined()
    expect(inferredBriefOf(proposal({ inferredAudience: true }), 'as-written', true)).toBeUndefined()
  })
})

describe('the tag in a saved or edited study', () => {
  it('survives a reload', () => {
    const saved = { ...seedActivityFor('ai-interview'), inferred: ['audience' as const] }
    expect(restore(saved).inferred).toEqual(['audience'])
  })
  it('is read from the name older saves used (`inferredBrief`), and the old key is dropped', () => {
    const { inferred: _none, ...base } = seedActivityFor('ai-interview')
    const saved = { ...base, inferredBrief: ['goal', 'audience'] } as unknown as Activity
    const loaded = restore(saved)
    expect(loaded.inferred).toEqual(['goal', 'audience'])
    expect(loaded).not.toHaveProperty('inferredBrief')
  })
  it('goes when the researcher changes the audience profile, and stays for what they did not touch', () => {
    const activity = { ...seedActivityFor('ai-interview'), inferred: ['goal' as const, 'audience' as const] }
    const next = activityReducer({ activity, past: [] }, { type: 'UPDATE_META', updates: { audienceDescription: 'Adults who cancelled in the last month' } }).activity
    expect(next.inferred).toEqual(['goal'])
  })
})

describe('an audience the AI read from a file the system cannot check', () => {
  const read = (audience: string) =>
    ({
      fromDocument: vi.fn(async () => ({ name: 'n', goal: 'g', audience: 'unused', objectives: [], links: [] })),
      options: vi.fn(async () => []),
      full: vi.fn(async () => ({ name: 'Campus facilities', goal: 'Understand how satisfied people are with the renovated classrooms.', audience, objectives: ['Understand satisfaction.', 'Identify improvements.'], intro: '', outro: '', clarifications: [], settings: {}, questions: [] })),
    }) as IntakeAi
  const pdf = { name: 'brief.pdf', type: 'PDF', inline: { mimeType: 'application/pdf', data: 'AAA' } }
  it('is tagged Inferred when it comes from a PDF, which cannot be checked against the researcher’s words', async () => {
    const r = await advanceIntake({ text: 'build my study', file: pdf, previous: null, pending: null, mode: 'as-written' }, read('Students and staff who use the renovated facilities.'))
    expect(r.proposal.audience).toContain('Students and staff')
    expect(r.proposal.inferredAudience).toBe(true)
  })
  it('is tagged when it is not in a text document word for word, and not when it is', async () => {
    const doc = { name: 'brief.docx', type: 'DOCX', text: 'Research goal: understand satisfaction with the renovated classrooms.\nAudience: students who use them.' }
    const said = await advanceIntake({ text: '', file: doc, previous: null, pending: null, mode: 'as-written' }, read('Students who use them.'))
    expect(said.proposal.inferredAudience).toBeUndefined()
    const made = await advanceIntake({ text: '', file: { ...doc, text: 'Research goal: understand satisfaction with the renovated classrooms.' }, previous: null, pending: null, mode: 'as-written' }, read('Everyone who uses the classrooms.'))
    expect(made.proposal.inferredAudience).toBe(true)
  })
})

// Improve it: the AI writes what the researcher left open and tags it Inferred (Keep as is asks the researcher to confirm it instead: see intakeFlow.test.ts).
describe('a goal the AI wrote because the researcher left it open', () => {
  const noGoalAi = (inferred: ('goal' | 'audience' | 'objectives')[]): IntakeAi => ({
    fromDocument: vi.fn(async () => ({ name: 'Meal kit retention', goal: 'Understand why subscribers cancel their meal kit so the team can decide what to change.', audience: 'US adults who cancelled.', objectives: ['Understand what triggers cancellation.', 'Identify what would bring them back.'], links: [], inferred })),
    options: vi.fn(async () => []),
    full: vi.fn(async () => {
      throw new Error('not called')
    }),
  })
  const ask = (a: IntakeAi) => advanceIntake({ text: 'Questions: 1. Why did you cancel? 2. What would bring you back?', file: null, previous: null, pending: null, mode: 'review' }, a).then((r) => r.proposal)
  it('is tagged Inferred even when the model’s list leaves it out, because the researcher did not write it', async () => {
    const p = await ask(noGoalAi(['audience']))
    expect(p.goal).toContain('subscribers cancel')
    expect(p.inferredBrief).toBe(true)
    expect(p.inferredFields).toContain('goal')
  })
  it('leaves the objectives to the list', async () => {
    const p = await ask(noGoalAi(['goal']))
    expect(p.inferredFields).toContain('goal')
    expect(p.inferredFields).not.toContain('objectives')
  })
})

describe('the model’s own list on the reply that reads a file the system cannot check', () => {
  const pdf = { name: 'brief.pdf', type: 'PDF', inline: { mimeType: 'application/pdf', data: 'AAA' } }
  const reading = (modelInferred?: ('goal' | 'audience' | 'objectives')[]): IntakeAi =>
    ({
      fromDocument: vi.fn(async () => ({ name: 'n', goal: 'g', audience: 'a', objectives: [], links: [] })),
      options: vi.fn(async () => []),
      full: vi.fn(async () => ({ name: 'Campus', goal: 'Understand satisfaction with the renovated classrooms and why it matters.', audience: 'Students.', objectives: ['Understand satisfaction.', 'Identify improvements.'], intro: '', outro: '', clarifications: [], settings: {}, questions: [], ...(modelInferred ? { modelInferred } : {}) })),
    }) as unknown as IntakeAi
  const ask = (ai: IntakeAi) => advanceIntake({ text: 'build my study', file: pdf, previous: null, pending: null, mode: 'review' }, ai).then((r) => r.proposal)
  // The objectives the AI wrote from a PDF are not put in the plan: the researcher is asked to pick them (Improve it as well as Keep as is). Objectives the model says the PDF states itself are kept.
  it('holds the objectives from a PDF for the researcher to pick, and tags only the goal, when the model gives no list', async () => {
    const p = await ask(reading())
    expect(p.inferredFields).toEqual(['goal'])
    expect(p.suggested?.objectives).toHaveLength(2)
    expect(p.objectives).toBeUndefined()
  })
  it('keeps the objectives the model says the PDF states itself (it did not infer them): the researcher wrote them', async () => {
    const p = await ask(reading(['audience']))
    expect(p.inferredFields).toEqual(['goal'])
    expect(p.objectives).toHaveLength(2)
    expect(p.suggested).toBeUndefined()
  })
  it('holds them too when the model lists them as inferred', async () => {
    const p = await ask(reading(['goal', 'objectives']))
    expect(p.inferredFields).toEqual(['goal'])
    expect(p.suggested?.objectives).toHaveLength(2)
  })
})

describe('reading the list from the reply of new-activity-intake', () => {
  it('keeps the brief fields, and tells a list from no list', async () => {
    const { readInferredList } = await import('../intake/written')
    expect(readInferredList(['goal', 'colour', 'objectives'])).toEqual(['goal', 'objectives'])
    expect(readInferredList([])).toEqual([])
    expect(readInferredList(undefined)).toBeUndefined()
    expect(readInferredList('goal')).toBeUndefined()
  })
})
