import { describe, expect, it } from 'vitest'
import { refersBack } from '../ai/populate'

// Tamy's test, 2026-11-12: the wording review offered rewrites that point back at earlier answers, which the question-writing prompt forbids.
describe('a question that points back at earlier answers', () => {
  it('is recognized', () => {
    expect(refersBack('What did you notice when you opened one of your first meal kit deliveries that you haven’t mentioned yet?')).toBe(true)
    expect(refersBack('Thinking about what you’ve shared about your first few deliveries, how, if at all, did your later deliveries differ?')).toBe(true)
    expect(refersBack('Please include any details you haven\'t already mentioned.')).toBe(true)
    expect(refersBack('As you said, the box was late. What happened next?')).toBe(true)
    expect(refersBack('Thinking beyond how deliveries have affected your ordering so far, how would your ordering change?')).toBe(true)
    expect(refersBack('Other than what you described, what else made you stop ordering?')).toBe(true)
  })
  it('is not confused with an ordinary question', () => {
    expect(refersBack('What, if anything, would you change about how your meal kit deliveries arrive?')).toBe(false)
    expect(refersBack('Tell me about a meal kit delivery from the last six months that stands out in your memory.')).toBe(false)
    expect(refersBack('What have you shared with friends about meal kits, if anything?')).toBe(false)
    expect(refersBack('How many meal kits have you ordered so far this year?')).toBe(false)
  })
})

// Tamy, 2026-11-13: Improve it kept "Strongly Agree … Strongly Disagree" on a satisfaction question.
import { scaleMisfits } from '../intake/system'
describe('a rating scale whose ends do not fit its wording', () => {
  it('is recognized', () => {
    expect(scaleMisfits('How satisfied are you with the processing speed?', 'Strongly Agree', 'Strongly Disagree')).toBe(true)
    expect(scaleMisfits('How satisfied are you with the processing speed?', 'Very satisfied', 'Very dissatisfied')).toBe(true)
  })
  it('leaves a fitting scale and an unknown wording alone', () => {
    expect(scaleMisfits('How satisfied are you with the processing speed?', 'Very dissatisfied', 'Very satisfied')).toBe(false)
    expect(scaleMisfits('How would you rate the onboarding?', 'Poor', 'Excellent')).toBe(false)
    expect(scaleMisfits('How likely are you to recommend it?', 'Very unlikely', 'Very likely')).toBe(false)
  })
})
