import { describe, expect, it } from 'vitest'
import { BUILD_IT_AS_IS, IMPROVE_IT, readModeReply, shouldAskMode } from '../intake/modeAsk'

describe('asking whether to improve what the researcher brought or build it as written', () => {
  it('asks when the first message brings questions or a file', () => {
    expect(shouldAskMode('1. Why did you cancel?\n2. What would bring you back?', null)).toBe(true)
    expect(shouldAskMode('Here is my guide', { name: 'guide.pdf', type: 'application/pdf' })).toBe(true)
  })
  it('does not ask for a plain description of what to learn', () => {
    expect(shouldAskMode('I want to understand why customers abandon their cart at checkout.', null)).toBe(false)
  })
  it('does not ask when the message already says how to treat it', () => {
    expect(shouldAskMode('1. Why did you cancel?\n2. What would bring you back?\nBuild these as written.', null)).toBe(false)
    expect(shouldAskMode('1. Why did you cancel?\n2. What would bring you back?\nPlease improve them.', null)).toBe(false)
  })
  it('reads the answer from the two buttons or from typed words', () => {
    expect(readModeReply(IMPROVE_IT)).toBe('review')
    expect(readModeReply(BUILD_IT_AS_IS)).toBe('as-written')
    expect(readModeReply('please improve the wording')).toBe('review')
    expect(readModeReply('as is, no changes')).toBe('as-written')
    expect(readModeReply('maybe later')).toBeNull()
  })
})
