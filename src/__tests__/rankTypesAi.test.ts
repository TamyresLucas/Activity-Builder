import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../ai/askJson', () => ({ askJson: vi.fn() }))
import { askJson } from '../ai/askJson'
import { rankResearchTypesWithAI } from '../ai/intake'
import { researchTypeChoices, rankResearchTypes } from '../researchTypes'

const brief = 'Goal: understand how satisfied students are with the new university facilities. Questions: How satisfied are you with the library? Sports centre? Study spaces?'

beforeEach(() => {
  vi.mocked(askJson).mockReset()
})

describe('rankResearchTypesWithAI (model answers written by hand)', () => {
  it('no built-in type fits: no order, the proposed new type comes through', async () => {
    vi.mocked(askJson).mockResolvedValue({ order: [], suggestion: { label: 'Customer satisfaction survey', description: 'Respondents rate and explain their satisfaction.' } })
    const r = await rankResearchTypesWithAI(brief)
    expect(r.order).toEqual([])
    expect(r.suggestion?.label).toBe('Customer satisfaction survey')
  })
  it('types that fit: kept in order, unknown ids and "unknown" dropped, no suggestion', async () => {
    vi.mocked(askJson).mockResolvedValue({ order: ['usability-testing', 'nonsense', 'unknown', 'concept-testing'], suggestion: { label: 'Ignored', description: '' } })
    const r = await rankResearchTypesWithAI(brief)
    expect(r.order).toEqual(['usability-testing', 'concept-testing'])
    expect(r.suggestion).toBeUndefined()
  })
  it('malformed answer gives an empty result, not a crash', async () => {
    vi.mocked(askJson).mockResolvedValue({ order: 'x', suggestion: 5 })
    expect(await rankResearchTypesWithAI(brief)).toEqual({ order: [] })
  })
  it('a model failure rejects, so the chat falls back to the rules', async () => {
    vi.mocked(askJson).mockRejectedValue(new Error('daily_limit'))
    await expect(rankResearchTypesWithAI(brief)).rejects.toThrow()
  })
})

describe('the AI ranking follows the data collection mode', () => {
  it('is told only the types of the mode (the AI Interview ones), and a type it names for another mode is dropped', async () => {
    vi.mocked(askJson).mockResolvedValue({ order: ['churn-exit-interviews', 'voc-tracking', 'jobs-to-be-done'] })
    const r = await rankResearchTypesWithAI(brief, 'ai-interview')
    expect(r.order).toEqual(['churn-exit-interviews', 'jobs-to-be-done'])
    const system = vi.mocked(askJson).mock.calls[0][0] as string
    expect(system).toContain('churn-exit-interviews')
    expect(system).not.toContain('voc-tracking')
    vi.mocked(askJson).mockResolvedValue({ order: ['churn-exit-interviews'] })
    expect((await rankResearchTypesWithAI(brief, 'self-paced')).order).toEqual([])
    expect(vi.mocked(askJson).mock.calls[1][0] as string).not.toContain('churn-exit-interviews')
  })
})

describe('the list the step builds from the ranking', () => {
  it('ranked types come first and Not sure is last', () => {
    const list = researchTypeChoices(['concept-testing', 'churn-exit-interviews'])
    expect(list.slice(0, 2).map((t) => t.id)).toEqual(['concept-testing', 'churn-exit-interviews'])
    expect(list[list.length - 1].id).toBe('unknown')
  })
  it('the rules rank nothing for the facilities brief', () => {
    expect(rankResearchTypes(brief)).toEqual([])
  })
})
