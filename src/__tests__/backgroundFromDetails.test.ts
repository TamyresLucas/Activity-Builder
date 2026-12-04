import { describe, expect, it } from 'vitest'
import { buildActivity, type Proposal } from '../ai/intake'

const proposal = (context?: string[], more: Omit<NonNullable<Proposal['details']>, 'context'> = {}): Proposal => ({
  name: 'Cancel reasons',
  goal: 'Understand why subscribers cancel in their first month to decide what to fix.',
  audience: 'Subscribers who cancelled in the last 3 months.',
  objectives: ['Identify why people cancel.', 'Understand what would have kept them.'],
  questions: [],
  settings: {},
  intro: '',
  outro: '',
  clarifications: [],
  ...(context || Object.keys(more).length ? { details: { ...more, ...(context ? { context } : {}) } } : {}),
})

describe('the background context of a study built from the New study chat (Tamy, 2026-12-01)', () => {
  it('is what the researcher said in the Study plan details, in their words and not tagged Inferred', () => {
    const a = buildActivity(proposal(['FreshBox sells weekly meal kits in the US.', 'Most cancellations happen after the first box.']), 'ai-interview', 'Meal kit retention', undefined, 'as-written')
    expect(a.backgroundContext).toBe('FreshBox sells weekly meal kits in the US. Most cancellations happen after the first box.')
    expect(a.inferred ?? []).not.toContain('background')
  })

  it('also lists the links, material, images, task length and device the assistant gathered (Tamy, 2026-12-04)', () => {
    const a = buildActivity(proposal(['FreshBox sells meal kits.'], { links: ['https://freshbox.example'], material: ['Dinner, sorted.'], stimuli: 2, taskMinutes: 5, device: 'desktop' }), 'ai-interview', 'Meal kit retention', undefined, 'as-written')
    expect(a.backgroundContext).toBe('FreshBox sells meal kits.\n\nLinks: https://freshbox.example\nMaterial to test, word for word: "Dinner, sorted."\nImages or videos shown: 2\nTask length: about 5 minutes\nDevice: desktop')
    expect(a.inferred ?? []).not.toContain('background')
    expect(buildActivity(proposal(undefined, { links: ['https://freshbox.example'] }), 'ai-interview', 'Meal kit retention', undefined, 'as-written').backgroundContext).toBe('Links: https://freshbox.example')
  })

  it('is inferred from the brief and tagged when the details say nothing', () => {
    const a = buildActivity(proposal(), 'ai-interview', 'Meal kit retention', undefined, 'as-written')
    expect(a.backgroundContext).toMatch(/^This study is about: Understand why subscribers cancel/)
    expect(a.inferred).toContain('background')
  })
})
