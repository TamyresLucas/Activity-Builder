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

describe('when every question misses the plan, each one gets a replacement (Tamy, 2026-11-17)', () => {
  it('shows the reason as the heading and the new question under it (Tamy, 2026-11-23)', async () => {
    const { improvementsPreview } = await import('../intake/improvements')
    const fit = { missing: [], offTopic: [{ number: 1, text: 'How fast does the ticketing system load?', note: 'None of the learning objectives is about ticketing system speed.', replaceWith: 'What made you decide to cancel your meal kit subscription?' }] }
    const text = improvementsPreview([], 1, fit)
    expect(text).toContain('Question 1: None of the topics is about ticketing system speed.\n- Replace it with “What made you decide to cancel your meal kit subscription?”')
    expect(text).not.toMatch(/Remove question|Replace question|don’t match/)
  })
})
