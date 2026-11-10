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
  it('no built-in type fits: no order, and a method the model proposes of its own is never used', async () => {
    vi.mocked(askJson).mockResolvedValue({ order: [], suggestion: { label: 'Customer satisfaction survey', description: 'Respondents rate and explain their satisfaction.' } })
    expect(await rankResearchTypesWithAI(brief)).toEqual({ order: [] })
  })
  it('types that fit: kept in order, unknown ids and "unknown" dropped', async () => {
    vi.mocked(askJson).mockResolvedValue({ order: ['usability-testing', 'nonsense', 'unknown', 'concept-testing'] })
    expect(await rankResearchTypesWithAI(brief)).toEqual({ order: ['usability-testing', 'concept-testing'] })
  })
  it('a method the model says plainly is the study is set without asking; without strongFit, or with nothing that fits, none is', async () => {
    vi.mocked(askJson).mockResolvedValue({ order: ['churn-exit-interviews', 'consumer-empathy'], strongFit: true })
    expect(await rankResearchTypesWithAI(brief)).toEqual({ order: ['churn-exit-interviews', 'consumer-empathy'], assign: 'churn-exit-interviews' })
    vi.mocked(askJson).mockResolvedValue({ order: ['churn-exit-interviews'], strongFit: true, reason: 'You want to know how satisfied customers are. ' })
    expect((await rankResearchTypesWithAI(brief)).reason).toBe('You want to know how satisfied customers are.')
    vi.mocked(askJson).mockResolvedValue({ order: ['churn-exit-interviews'], strongFit: false, reason: 'x' })
    // Without a strong fit nothing is set, but the reason of the first method is kept: it is shown with the Recommended method.
    expect(await rankResearchTypesWithAI(brief)).toEqual({ order: ['churn-exit-interviews'], reason: 'x' })
    // When nothing clearly fits, the prompt asks for the closest method first (Tamy, 2026-11-10): it is recommended, never set.
    const closest = 'None of the methods is made for museum wayfinding; Consumer Empathy is the closest, since you want to understand how visitors feel as they move around.'
    vi.mocked(askJson).mockResolvedValue({ order: ['consumer-empathy'], strongFit: false, reason: closest, suggestion: { label: 'Museum wayfinding interviews', description: 'x' } })
    expect(await rankResearchTypesWithAI(brief)).toEqual({ order: ['consumer-empathy'], reason: closest })
    vi.mocked(askJson).mockResolvedValue({ order: [], strongFit: false, reason: 'x' })
    expect(await rankResearchTypesWithAI(brief)).toEqual({ order: [] })
    vi.mocked(askJson).mockResolvedValue({ order: ['churn-exit-interviews'], strongFit: 'yes' })
    expect((await rankResearchTypesWithAI(brief)).assign).toBeUndefined()
    vi.mocked(askJson).mockResolvedValue({ order: ['nonsense'], strongFit: true })
    expect(await rankResearchTypesWithAI(brief)).toEqual({ order: [] })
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
  it('the rules rank Customer Satisfaction for the facilities brief (kept as a method, decided 2026-11-05)', () => {
    expect(rankResearchTypes(brief)).toEqual(['customer-satisfaction'])
  })
})

describe('the list the researcher picks the research method from', () => {
  it('is the complete list of templates, none marked as relevant, when the AI found none that fits', async () => {
    const { researchTypeChoices, allResearchTypes } = await import('../researchTypes')
    const shown = researchTypeChoices([], 'ai-interview').filter((t) => t.id !== 'unknown')
    expect(shown.map((t) => t.id).sort()).toEqual(allResearchTypes('ai-interview').filter((t) => t.id !== 'unknown').map((t) => t.id).sort())
    expect(shown.length).toBeGreaterThanOrEqual(17)
    expect(shown.some((t) => t.suggested)).toBe(false)
  })
  it('puts the ones the AI named first and marks only the first, the rest follow in the usual order', async () => {
    const { researchTypeChoices } = await import('../researchTypes')
    const shown = researchTypeChoices(['usability-testing', 'concept-testing'], 'ai-interview').filter((t) => t.id !== 'unknown')
    expect(shown.slice(0, 2).map((t) => t.id)).toEqual(['usability-testing', 'concept-testing'])
    expect(shown.filter((t) => t.suggested).map((t) => t.id)).toEqual(['usability-testing'])
    expect(shown.length).toBeGreaterThanOrEqual(17)
  })
})

describe('what the chat says when it sets the method', () => {
  it('gives the AI’s reason when there is one', async () => {
    const { assignedText } = await import('../ai/useIntake')
    expect(assignedText('churn-exit-interviews', 'You want to know how satisfied current customers are.')).toMatch(/^You want to know how satisfied current customers are, so I’ve set Churn \/ Exit Interviews as the research method\./)
    expect(assignedText('churn-exit-interviews')).toMatch(/^Your study fits Churn \/ Exit Interviews very well/)
  })
})
