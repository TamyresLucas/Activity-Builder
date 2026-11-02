import { describe, expect, it } from 'vitest'
import { MAX_TARGET_QUESTIONS, targetCount } from '../methods'
import { statedMinutes } from '../intake/length'

describe('the interview length the researcher states', () => {
  it.each([
    ['I want a 20-minute interview about meal kit cancellations.', 20],
    ['We need a study of about 15 minutes.', 15],
    ['Keep the session to 10 mins.', 10],
    ['It should take half an hour.', 30],
    ['An interview of half an hour about checkout.', 30],
    ['A one hour interview with churned subscribers.', 60],
    ['The interview should be 1.5 hours long.', 90],
    ['An interview of 15 to 20 minutes.', 15],
    ['An interview of 15-20 minutes.', 15],
  ])('%s', (text, minutes) => {
    expect(statedMinutes(text)).toBe(minutes)
  })
  it('reads nothing when no length is given, or when the number is not about the interview', () => {
    expect(statedMinutes('I want to understand why subscribers cancel.')).toBeUndefined()
    expect(statedMinutes('Ask what they did in the last 30 minutes.')).toBeUndefined()
    expect(statedMinutes('A study in 3 weeks.')).toBeUndefined()
    expect(statedMinutes('')).toBeUndefined()
  })
})

describe('how many questions a stated length allows', () => {
  it('takes off the intro and outro, divides by 1.5 minutes, rounds down and caps at 15', () => {
    expect(targetCount(10)).toBe(5)
    expect(targetCount(20)).toBe(12)
    expect(targetCount(30)).toBe(MAX_TARGET_QUESTIONS)
    expect(targetCount(45)).toBe(15)
  })
  it('is never below one question', () => {
    expect(targetCount(2)).toBe(1)
  })
})
