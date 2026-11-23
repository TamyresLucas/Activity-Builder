import { describe, expect, it } from 'vitest'
import { fitHeading, improvementsPreview, pairReplacements, reviewItems, type PlanFit } from '../intake/improvements'

// Tamy, 2026-11-23: a question removed while others are added reads as one replacement, not a removal plus an addition.
describe('a question removed while others are added', () => {
  const fit: PlanFit = {
    missing: [{ topic: 'Understand why they cancel.', question: 'What made you decide to cancel?' }],
    offTopic: [
      { number: 2, text: 'What is your favourite colour?', note: 'None of the topics is about colour preferences.' },
      { number: 4, text: 'Which car do you drive?', note: 'None of the topics is about cars.' },
    ],
    extra: [{ question: 'Tell me about the last box you cooked.', topic: 'Identify what onboarding misses.', already: 1 }],
  }

  it('is replaced by the next question to add, an uncovered topic first, and nothing is left to add', () => {
    const paired = pairReplacements(fit)
    expect(paired.offTopic.map((q) => q.replaceWith)).toEqual(['What made you decide to cancel?', 'Tell me about the last box you cooked.'])
    expect(paired.offTopic[0].replaceTopic).toBe('Understand why they cancel.')
    expect(paired.missing).toEqual([])
    expect(paired.extra).toBeUndefined()
  })

  it('has why it goes as its heading and what replaces it as its bullet', () => {
    const { items } = reviewItems([], pairReplacements(fit))
    expect(items.map((i) => i.title)).toEqual(['Replace Question 2: None of the topics is about colour preferences.', 'Replace Question 4: None of the topics is about cars.'])
    expect(items[0].steps).toEqual(['Replace it with “What made you decide to cancel?” It covers “Understand why they cancel”, which none of your questions covers yet.'])
    expect(improvementsPreview([], 4, pairReplacements(fit))).not.toMatch(/Remove question|Add a question/)
  })

  it('keeps its place in question order among the other items', () => {
    const change = (n: number) => ({ id: `c${n}`, key: `q:q${n}:text`, label: `Question ${n}`, original: 'Old?', improved: 'New?', reason: 'Clearer.', size: 'minor' as const })
    const { items } = reviewItems([change(1), change(3), change(5)], pairReplacements(fit))
    expect(items.map((i) => i.title.match(/Question (\d+)/)?.[1])).toEqual(['1', '2', '3', '4', '5'])
  })

  it('stays a removal when there is nothing to add, and leftover additions keep their heading', () => {
    const onlyRemovals = pairReplacements({ missing: [], offTopic: fit.offTopic })
    expect(reviewItems([], onlyRemovals).items.map((i) => i.title)).toEqual(['Question 2: Remove question', 'Question 4: Remove question'])
    const moreAdds = pairReplacements({ ...fit, offTopic: [fit.offTopic[0]] })
    expect(moreAdds.extra).toHaveLength(1)
    expect(fitHeading(moreAdds)).toBe('Add a question to reach a 10-minute interview')
  })
})
