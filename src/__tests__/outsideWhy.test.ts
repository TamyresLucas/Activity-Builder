import { describe, expect, it } from 'vitest'
import { outsideWhy } from '../intake/improvements'

describe('every removal says “None of the topics is about …” (Tamy, 2026-11-17)', () => {
  it.each([
    ['None of the topics is about policy updates.', 'None of the topics is about policy updates.'],
    ['None of the topics concerns competitor advertising.', 'None of the topics is about competitor advertising.'],
    ['It asks about the logo, which none of the learning objectives cover.', 'None of the topics is about the logo.'],
    ['Social media use is not covered by any objective.', 'None of the topics is about social media use.'],
    ['Its topic cannot be linked to a topic from the information provided.', 'None of the topics is about what this question asks.'],
  ])('%s', (note, said) => expect(outsideWhy(note)).toBe(said))
  it('quotes the question when the note names no subject', () => {
    expect(outsideWhy('Its topic cannot be linked to a topic from the information provided.', 'What is your favourite restaurant?')).toBe('None of the topics is about what it asks: “What is your favourite restaurant?”')
  })
  it.each([
    [undefined, 'None of the topics is about what this question asks.'],
  ])('%s', (note, said) => expect(outsideWhy(note)).toBe(said))
})

describe('the heading over the questions to add sums them up (Tamy, 2026-11-17)', () => {
  it('counts the questions and says what they are for', async () => {
    const { fitHeading } = await import('../intake/improvements')
    const gap = { topic: 'T.', question: 'Q?' }
    expect(fitHeading({ missing: [gap], offTopic: [], extra: [{ question: 'A?' }, { question: 'B?' }, { question: 'C?' }] })).toBe('Add 4 questions to address uncovered topics and reach a 10-minute interview')
    expect(fitHeading({ missing: [gap, gap], offTopic: [] })).toBe('Add 2 questions to address uncovered topics')
    expect(fitHeading({ missing: [], offTopic: [], extra: [{ question: 'A?' }] })).toBe('Add a question to reach a 10-minute interview')
  })
})

describe('a demographic question is judged against the audience profile (Tamy, 2026-11-17)', () => {
  it('says the profile does not mention it and it is unlikely to change answers', () => {
    expect(outsideWhy('The audience profile does not mention favorite sports, and it is unlikely to change answers on the learning objectives.')).toBe('Your audience profile doesn’t mention favorite sports, and it’s unlikely to change answers on your topics.')
  })
})

describe('when most questions miss the plan, the review says they don’t match instead of removing them (Tamy, 2026-11-17)', () => {
  it('heads and words the mismatch, and suggests nothing to remove or add', async () => {
    const { fitHeading, fitLines, improvementsPreview } = await import('../intake/improvements')
    const fit = { missing: [], offTopic: [], mismatch: { off: 6, total: 7 } }
    expect(fitHeading(fit)).toBe('Your questions and your plan don’t match')
    expect(fitLines(fit)).toEqual([
      '6 of your 7 questions aren’t about any of the topics in your plan, so the plan may not match what you brought.',
      'Tell me to update the topics from your questions, and I’ll check them again.',
    ])
    expect(improvementsPreview([], 7, fit)).not.toMatch(/Remove question|I’d also add/)
  })
})
