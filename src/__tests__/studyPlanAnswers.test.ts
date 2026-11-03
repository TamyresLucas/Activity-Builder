import { describe, expect, it } from 'vitest'
import { answersOf } from '../intake/agent'

describe('the answers the study plan lists under a question', () => {
  it('are a choice question’s options, or a rating’s points with the labels at its ends', () => {
    expect(answersOf({ text: 'Which did you use?', kind: 'select-one', options: ['App', 'Website'] })).toEqual(['App', 'Website'])
    expect(answersOf({ text: 'How satisfied are you?', kind: 'rating', scale: { max: 5, lowLabel: 'Very dissatisfied', highLabel: 'Very satisfied' } })).toEqual(['1 = Very dissatisfied', '2', '3', '4', '5 = Very satisfied'])
    expect(answersOf({ text: 'How satisfied are you?', kind: 'rating' })).toEqual([])
    expect(answersOf({ text: 'Why?', kind: 'open-end' })).toEqual([])
  })
})
