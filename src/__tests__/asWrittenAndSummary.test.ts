import { describe, expect, it } from 'vitest'
import { assumedSentence, creationSummary, suggestionsSentence } from '../creationSummary'
import { statesAsWritten } from '../intake/asWritten'
import { seedActivityFor } from '../data/seed'

describe('the researcher says to build what they brought exactly as written', () => {
  it.each([
    'Please build them as written.',
    'Use my questions exactly as written.',
    "Don't change my questions.",
    'Do not reword anything, word for word please.',
    'Keep them as is.',
    'No changes please.',
  ])('%s', (text) => expect(statesAsWritten(text)).toBe(true))
  it.each(['Here are my questions about checkout.', 'Can you make these better?', 'I want to understand why people cancel.'])('%s', (text) => expect(statesAsWritten(text)).toBe(false))
})

describe('what the AI tells the researcher on landing', () => {
  const a = seedActivityFor('ai-interview')
  it('names what it assumed, in a sentence the researcher can answer', () => {
    expect(assumedSentence(['audience'])).toBe('I assumed the audience profile from what you gave me and marked it Inferred in the Summary. Tell me if it is wrong and I will change it.')
    expect(assumedSentence(['goal', 'audience', 'objectives'])).toContain('the research goal, the audience profile and the learning objectives')
    expect(assumedSentence(['goal', 'audience'])).toContain('Tell me if any is wrong')
    expect(assumedSentence([])).toBeNull()
    expect(assumedSentence(undefined)).toBeNull()
  })
  it('says it in both modes, and in Auto in place of the older line about the goal and audience', () => {
    expect(creationSummary(a, 'your message', null, ['audience'])).toContain('I assumed the audience profile')
    const auto = creationSummary(a, 'your message', { wroteBrief: true, fromProject: [] }, ['goal', 'audience'])
    expect(auto).toContain('I assumed the research goal and the audience profile')
    expect(auto).not.toContain('written from what you gave me (they are in the Summary)')
    expect(creationSummary(a, 'your message', { wroteBrief: true, fromProject: [] })).toContain('written from what you gave me (they are in the Summary)')
  })
  it('says how many suggestions wait, and that nothing changes until the researcher answers', () => {
    expect(suggestionsSentence(0)).toBeNull()
    expect(suggestionsSentence(1)).toContain('a suggestion')
    expect(suggestionsSentence(3)).toContain('3 suggestions')
    expect(suggestionsSentence(3)).toContain('nothing changes until you say so')
  })
})
