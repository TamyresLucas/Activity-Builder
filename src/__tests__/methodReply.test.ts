import { describe, expect, it } from 'vitest'
import { methodTiers, readMethodReply } from '../intake/methodReply'

describe('what is typed at the research method step', () => {
  it('skips on "skip", "don’t know", "not sure" and the like', () => {
    for (const t of ['skip', 'Skip.', 'skip it', 'Skip for now', 'not sure', 'Not sure, skip for now', 'Don’t know', "i don't know", 'I do not know', 'no idea', 'idk', 'I’m not sure', 'Hmm, not sure', 'later', 'Not sure, skip for now']) expect(readMethodReply(t), t).toBe('skip')
  })

  it('takes the top-ranked method on "you pick", "whatever you suggest" and the like', () => {
    for (const t of ['you pick', 'You choose!', 'pick for me', 'Whatever you suggest', 'whatever you recommend', 'your call', 'up to you', 'go with your recommendation', 'the recommended one', 'recommended', 'ok, you pick']) expect(readMethodReply(t), t).toBe('pick')
  })

  it('leaves everything else to the assistant, including a doubt that names a method or a question', () => {
    for (const t of ['I don’t know, maybe a usability test', 'what is the difference between concept testing and ad testing?', 'Usability Testing', 'skip the screen recording questions please, I will add them later', '', '   ', 'we want to understand why people leave the gym and what would bring them back, whatever that is called']) expect(readMethodReply(t), t).toBeNull()
  })
})

describe('the research method step outside a clear fit', () => {
  const listed = ['concept-testing', 'ad-testing', 'message-testing', 'naming-testing', 'packaging-testing', 'unboxing']
  it('recommends the first ranked method and offers the next three', () => {
    expect(methodTiers(listed, ['ad-testing', 'concept-testing', 'unboxing', 'naming-testing', 'message-testing'])).toEqual({ recommended: 'ad-testing', alternatives: ['concept-testing', 'unboxing', 'naming-testing'] })
  })
  it('keeps to the methods the mode offers, once each', () => {
    expect(methodTiers(listed, ['usability-testing', 'ad-testing', 'ad-testing', 'concept-testing'])).toEqual({ recommended: 'ad-testing', alternatives: ['concept-testing'] })
  })
  it('has no recommendation when nothing is ranked', () => {
    expect(methodTiers(listed, [])).toEqual({ alternatives: [] })
  })
})
