import { afterEach, describe, expect, it, vi } from 'vitest'
import * as ask from '../ai/askJson'
import { aiWroteBackground, reviewBackground, reviewsBackground } from '../ai/backgroundReview'
import { inferBackground } from '../background'
import type { Activity } from '../types'

const base = {
  name: 'Meal kits',
  method: 'ai-interview',
  goal: 'Understand why meal kit subscribers stay with their service or switch to a competitor',
  audienceDescription: 'Meal kit subscribers in the US',
  learningObjectives: [{ id: 'o1', text: 'Find the main reasons to stay' }],
  questions: [{ id: 'q1', kind: 'open-end', text: 'Why did you subscribe?' }],
  options: { language: 'English' },
} as unknown as Activity

afterEach(() => vi.restoreAllMocks())

describe('background review', () => {
  it('reviews the researcher’s text and the rules’ stand-in, not the AI’s', () => {
    expect(reviewsBackground({ ...base, backgroundContext: 'Our brand is FreshBox.' })).toBe(true)
    expect(reviewsBackground({ ...base, backgroundContext: inferBackground(base), inferred: ['background'] })).toBe(true)
    const ai = { ...base, backgroundContext: 'Decision: whether to cut prices (assumed, confirm).', inferred: ['background' as const] }
    expect(aiWroteBackground(ai)).toBe(true)
    expect(reviewsBackground(ai)).toBe(false)
    expect(reviewsBackground({ ...base, backgroundContext: '' })).toBe(false)
    expect(reviewsBackground({ ...base, method: 'survey', backgroundContext: 'x' } as unknown as Activity)).toBe(false)
  })
  it('returns the note and the rewrite, once per study state', async () => {
    const study = { ...base, backgroundContext: 'Our brand is FreshBox, sold in the UK.' }
    const suggestion = 'Decision: where FreshBox should invest to keep US subscribers (assumed, confirm). Terms: FreshBox is the brand.'
    const spy = vi.spyOn(ask, 'askJson').mockResolvedValue({ note: 'Update the market: the study is about the US, not the UK.', suggestion })
    expect(await reviewBackground(study)).toEqual({ note: 'Update the market: the study is about the US, not the UK.', suggestion })
    await reviewBackground(study)
    expect(spy).toHaveBeenCalledTimes(1)
  })
  it('returns nothing when it is fine or no model answers', async () => {
    vi.spyOn(ask, 'askJson').mockResolvedValueOnce({ note: null, suggestion: null }).mockRejectedValueOnce(new Error('down'))
    expect(await reviewBackground({ ...base, backgroundContext: 'Brand: A.' })).toBeNull()
    expect(await reviewBackground({ ...base, backgroundContext: 'Brand: B.' })).toBeNull()
  })
})
