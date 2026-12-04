import { afterEach, describe, expect, it, vi } from 'vitest'
import { reviseReviewStep, reviseStepMessage, revisedByRules } from '../ai/reviseStep'

const step = { label: 'Question 1', recommendation: 'Remove this question. It is blank.', current: '', remove: true }

describe('a reply to a review step', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('sends the step, the text it is about and the reply together', () => {
    const text = reviseStepMessage({ ...step, current: 'What do you think?' }, 'Keep it, ask about price instead', 'Learn why people buy')
    expect(text).toContain('Research goal: Learn why people buy')
    expect(text).toContain('Step: Question 1')
    expect(text).toContain('Current text: What do you think?')
    expect(text).toContain('Recommendation: Remove this question. It is blank.')
    expect(text).toContain('The recommendation removes this question.')
    expect(text).toContain("Researcher's reply: Keep it, ask about price instead")
  })

  it('takes the rewritten recommendation and its wording from the model', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ text: JSON.stringify({ reply: 'I changed it to a price question.', note: 'Write this question about price.', wording: 'How do you decide what a snack bar is worth?', remove: false }) }))))
    const revised = await reviseReviewStep(step, 'Keep it, ask about price', 'Learn why people buy')
    expect(revised).toEqual({ reply: 'I changed it to a price question.', note: 'Write this question about price.', wording: 'How do you decide what a snack bar is worth?' })
  })

  it('makes the researcher’s words the recommendation when no model answers', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: 'busy' }), { status: 503 })))
    const revised = await reviseReviewStep(step, 'Keep it and ask about price', '')
    expect(revised).toEqual(revisedByRules('Keep it and ask about price'))
    expect(revised.note).toBe('Keep it and ask about price.')
    expect(revised.remove).toBeUndefined()
  })
})
