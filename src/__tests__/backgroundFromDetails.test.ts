import { describe, expect, it } from 'vitest'
import { buildActivity, type Proposal } from '../ai/intake'

const proposal = (context?: string[]): Proposal => ({
  name: 'Cancel reasons',
  goal: 'Understand why subscribers cancel in their first month to decide what to fix.',
  audience: 'Subscribers who cancelled in the last 3 months.',
  objectives: ['Identify why people cancel.', 'Understand what would have kept them.'],
  questions: [],
  settings: {},
  intro: '',
  outro: '',
  clarifications: [],
  ...(context ? { details: { context } } : {}),
})

describe('the background context of a study built from the New study chat (Tamy, 2026-12-01)', () => {
  it('is what the researcher said in the Study plan details, in their words and not tagged Inferred', () => {
    const a = buildActivity(proposal(['FreshBox sells weekly meal kits in the US.', 'Most cancellations happen after the first box.']), 'ai-interview', 'Meal kit retention', undefined, 'as-written')
    expect(a.backgroundContext).toBe('FreshBox sells weekly meal kits in the US. Most cancellations happen after the first box.')
    expect(a.inferred ?? []).not.toContain('background')
  })

  it('is inferred from the brief and tagged when the details say nothing', () => {
    const a = buildActivity(proposal(), 'ai-interview', 'Meal kit retention', undefined, 'as-written')
    expect(a.backgroundContext).toMatch(/^This study is about: Understand why subscribers cancel/)
    expect(a.inferred).toContain('background')
  })
})
