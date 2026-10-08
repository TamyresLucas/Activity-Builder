import { describe, expect, it } from 'vitest'
import { blankQuestion } from './data/seed'
import { METHODS, estimateMinutes, hasFollowUps, isKindAvailable, questionError } from './methods'

describe('research methods', () => {
  it('offers different question types per method', () => {
    expect(isKindAvailable('ai-interview', 'screen-recording')).toBe(true)
    expect(isKindAvailable('ai-interview', 'ranking')).toBe(false)
    expect(isKindAvailable('self-paced', 'ranking')).toBe(true)
    expect(isKindAvailable('self-paced', 'screen-recording')).toBe(false)
    expect(isKindAvailable('self-paced', 'upload-video')).toBe(true)
    expect(isKindAvailable('ai-interview', 'upload-photo')).toBe(false)
    expect(METHODS['live-interview'].kinds).toEqual(['open-end'])
  })

  it('shows the answer field only for self-paced', () => {
    expect(METHODS['self-paced'].responseField).toBe(true)
    expect(METHODS['ai-interview'].responseField).toBe(false)
    expect(METHODS['live-interview'].responseField).toBe(false)
  })

  it('applies AI follow-ups only to open-ended types in an AI interview', () => {
    expect(hasFollowUps('ai-interview', 'open-end')).toBe(true)
    expect(hasFollowUps('ai-interview', 'select-one')).toBe(false)
    expect(hasFollowUps('self-paced', 'open-end')).toBe(false)
    expect(hasFollowUps('live-interview', 'open-end')).toBe(false)
  })

  it('adds up each question’s own time in a live interview', () => {
    const qs = [{ ...blankQuestion('open-end'), minutes: 5 }, { ...blankQuestion('open-end'), minutes: 3 }]
    expect(estimateMinutes(qs, 'live-interview')).toBe(8)
  })

  it('counts follow-ups in the estimate only where the AI asks them', () => {
    const q = { ...blankQuestion('open-end'), followUps: 4 }
    expect(estimateMinutes([q], 'ai-interview')).toBeGreaterThan(estimateMinutes([q], 'self-paced'))
  })

  it('flags a question whose type the method does not offer, in as few words as possible', () => {
    expect(questionError('self-paced', 'screen-recording')).toBe('Not available in Self-Paced')
    expect(questionError('ai-interview', 'ranking')).toBe('Not available in AI Interview')
    expect(questionError('ai-interview', 'open-end')).toBeUndefined()
  })
})
