import { beforeEach, describe, expect, it, vi } from 'vitest'

const askJson = vi.fn()
vi.mock('../ai/askJson', () => ({ askJson: (...args: unknown[]) => askJson(...args) }))

import { fixWithAI } from '../ai/fix'
import { coverageKey, reviewCoverage } from '../ai/wording'
import { blankQuestion, seedActivity } from '../data/seed'
import { splitObjective, splitWritten } from '../objectiveSplit'
import { aiNotesOn } from '../quality/aiNotes'
import { allFindings } from '../quality/evaluate'
import type { Activity, Question } from '../types'

const q = (id: string, objectiveId?: string): Question => ({ ...blankQuestion('open-end'), id, text: `Tell me about the topic called ${id} please?`, aiContext: 'Understand what stood out to them.', objectiveId })
const BUNDLED = 'Understand why subscribers sign up; identify what keeps them subscribed, and learn what would make them cancel'
const study = (texts: string[]): Activity => ({
  ...seedActivity(),
  learningObjectives: texts.map((text, i) => ({ id: `o${i + 1}`, text })),
  questions: texts.map((_, i) => q(`q${i + 1}`, `o${i + 1}`)),
})
const splits = (a: Activity) => allFindings(a).filter((f) => f.rule === 'QLT-OBJSPLIT')

beforeEach(() => askJson.mockReset())

describe('objectives typed together on one line', () => {
  it('are found by rules when each part starts with its own objective verb', () => {
    expect(splitObjective(BUNDLED)).toEqual(['Understand why subscribers sign up.', 'Identify what keeps them subscribed.', 'Learn what would make them cancel.'])
    expect(splitObjective('Understand why they sign up. Identify what keeps them subscribed.')).toHaveLength(2)
    expect(splitObjective('Understand why they cancel and identify what would bring them back')).toEqual(['Understand why they cancel.', 'Identify what would bring them back.'])
  })

  it('are not found in an objective that is one aim, however long', () => {
    expect(splitObjective('Understand why subscribers sign up and what mattered most to them.')).toEqual([])
    expect(splitObjective('Compare price and delivery speed as reasons to stay.')).toEqual([])
    expect(splitObjective('Understand why subscribers stay, what they value most, and how that differs by tenure.')).toEqual([])
    expect(splitObjective('Understand it; ok')).toEqual([])
  })

  it('give one note with the parts, as an AI note, and none for objectives that are fine', () => {
    const found = splits(study(['Understand what led them to sign up.', BUNDLED]))
    expect(found).toHaveLength(1)
    expect(found[0]).toMatchObject({ target: 'objectives', impact: 'medium', related: 'o2', fix: 'objectives' })
    expect(found[0].detail).toBe('Split into: 1. Understand why subscribers sign up. 2. Identify what keeps them subscribed. 3. Learn what would make them cancel.')
    expect(aiNotesOn(found)).toHaveLength(1)
    expect(splits(study(['Understand what led them to sign up.', 'Identify what keeps them subscribed.']))).toEqual([])
  })

  it('are not offered a split that would pass the limit of six objectives', () => {
    expect(splits(study(['Understand one thing here.', 'Understand two things here.', 'Understand three things.', 'Understand four things.', BUNDLED]))).toEqual([])
  })

  it('are split by Apply into separate objectives, and the questions that served the line serve its first part', async () => {
    const a = study(['Understand what led them to sign up.', BUNDLED, 'Learn why they might leave for a competitor.'])
    const f = splits(a)[0]
    const result = await fixWithAI(a, [f])
    expect(askJson).not.toHaveBeenCalled()
    expect(result).toEqual({
      kind: 'objectives',
      objectives: ['Understand what led them to sign up.', 'Understand why subscribers sign up.', 'Identify what keeps them subscribed.', 'Learn what would make them cancel.', 'Learn why they might leave for a competitor.'],
      links: [1, 2, 5],
    })
  })

  it('keep the numbering of the questions that served the objectives before the split one', () => {
    const a = study(['Understand one thing here.', BUNDLED])
    expect(splitWritten(a, 'o2', ['Understand a here.', 'Identify b here.'])).toEqual({ objectives: ['Understand one thing here.', 'Understand a here.', 'Identify b here.'], links: [1, 2] })
    expect(splitWritten(a, 'nope', ['Understand a here.', 'Identify b here.'])).toBeNull()
    expect(splitWritten(a, 'o2', ['Only one part here.'])).toBeNull()
  })
})

describe('the AI reads which objectives bundle several', () => {
  const reply = (split: unknown) => ({ coverage: [{ objective: 1, covered: true }, { objective: 2, covered: true }], combine: [], split })

  it('reads the parts and why, and ignores an entry with fewer than two usable parts', async () => {
    askJson.mockResolvedValue(reply([{ objective: 2, objectives: ['Understand why subscribers sign up.', 'Identify what keeps them subscribed.'], note: 'This line holds two things to learn, so it reads as one very long objective.' }, { objective: 1, objectives: ['Only one usable part here.'] }]))
    const a = study(['Understand what led them to sign up.', 'Understand why subscribers sign up and what keeps them subscribed'])
    const review = await reviewCoverage(a)
    expect(review.split).toEqual([{ objectiveId: 'o2', parts: ['Understand why subscribers sign up.', 'Identify what keeps them subscribed.'], note: 'This line holds two things to learn, so it reads as one very long objective.' }])
    const system = askJson.mock.calls[0][0] as string
    expect(system).toContain('bundles several objectives into one line')
    expect(system).toContain('A single objective that mentions several things but has one aim is not bundled')
  })

  it('leaves it out without failing when the model gives no split list', async () => {
    askJson.mockResolvedValue({ coverage: [{ objective: 1, covered: true }] })
    expect((await reviewCoverage(study(['Understand what led them to sign up.']))).split).toEqual([])
  })

  it('decides over the rules while it stands: its split and its words are used, and nothing is split when it found nothing', () => {
    const a = study(['Understand what led them to sign up.', BUNDLED])
    const split = { objectiveId: 'o2', parts: ['Understand why subscribers sign up.', 'Identify the rest together.'], note: 'The AI’s own reason.' }
    const withSplit = { ...a, coverageReview: { key: coverageKey(a), gaps: [], combine: [], split: [split] } }
    const found = splits(withSplit)
    expect(found).toHaveLength(1)
    expect(found[0].headline).toBe('The AI’s own reason.')
    expect(found[0].detail).toBe('Split into: 1. Understand why subscribers sign up. 2. Identify the rest together.')
    expect(splits({ ...a, coverageReview: { key: coverageKey(a), gaps: [], combine: [], split: [] } })).toEqual([])
  })

  it('applies the AI’s parts, not the rules’', async () => {
    const a = study(['Understand what led them to sign up.', BUNDLED])
    const split = { objectiveId: 'o2', parts: ['Understand why subscribers sign up.', 'Identify the rest together.'] }
    const withSplit = { ...a, coverageReview: { key: coverageKey(a), gaps: [], combine: [], split: [split] } }
    const result = await fixWithAI(withSplit, splits(withSplit))
    expect(result).toMatchObject({ kind: 'objectives', objectives: ['Understand what led them to sign up.', 'Understand why subscribers sign up.', 'Identify the rest together.'], links: [1, 2] })
  })
})
