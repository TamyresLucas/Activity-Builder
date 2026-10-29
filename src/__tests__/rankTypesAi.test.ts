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
    vi.mocked(askJson).mockResolvedValue({ order: ['moderated-usability', 'nonsense', 'unknown', 'concept-validation'], suggestion: { label: 'Ignored', description: '' } })
    const r = await rankResearchTypesWithAI(brief)
    expect(r.order).toEqual(['moderated-usability', 'concept-validation'])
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
  it('is told only the methods of the mode, and a method of another mode it names is dropped', async () => {
    vi.mocked(askJson).mockResolvedValue({ order: ['churn-exit', 'voc-tracking', 'discovery-interviews'] })
    const r = await rankResearchTypesWithAI(brief, 'self-paced')
    expect(r.order).toEqual(['voc-tracking'])
    const system = vi.mocked(askJson).mock.calls[0][0] as string
    expect(system).toContain('voc-tracking')
    expect(system).not.toContain('churn-exit')
    expect(system).not.toContain('discovery-interviews')
  })
})

describe('the list the step builds from the ranking', () => {
  it('ranked types come first and Not sure is last', () => {
    const list = researchTypeChoices(['concept-validation', 'churn-exit'])
    expect(list.slice(0, 2).map((t) => t.id)).toEqual(['concept-validation', 'churn-exit'])
    expect(list[list.length - 1].id).toBe('unknown')
  })
  it('the rules rank nothing for the facilities brief', () => {
    expect(rankResearchTypes(brief)).toEqual([])
  })
})
