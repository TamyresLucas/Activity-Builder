import { describe, expect, it } from 'vitest'
import { usabilitySeedActivity } from '../data/seed'
import { publishBlocked } from '../studyStatus'
import { MAX_STIMULUS_CHARS, toRespondentActivity } from '../respondentLink'

describe('the usability test study (Zolin and Tamy, 2026-12-18)', () => {
  const a = usabilitySeedActivity()

  it('is a standard AI interview with every question type but screen recording', () => {
    expect(a.method).toBe('ai-interview')
    expect(a.name).not.toMatch(/follow-up|usability/i)
    expect(new Set(a.questions.map((q) => q.kind))).toEqual(new Set(['open-end', 'select-one', 'select-multiple', 'rating']))
  })

  it('shows an image stimulus on one question, small enough for the respondent link', () => {
    const withImage = a.questions.filter((q) => q.stimulus?.kind === 'image')
    expect(withImage).toHaveLength(1)
    expect(withImage[0].stimulus!.url!.length).toBeLessThan(MAX_STIMULUS_CHARS)
    expect(toRespondentActivity(a).questions.find((q) => q.id === withImage[0].id)?.stimulus?.url).toBe(withImage[0].stimulus!.url)
  })

  it('asks no follow-ups, records video and can be published as it is', () => {
    expect(a.questions.every((q) => q.followUps === 0)).toBe(true)
    expect(a.options.recordVideo).toBe(true)
    expect(a.welcome).not.toMatch(/follow-up/i)
    expect(publishBlocked(a)).toBeNull()
  })
})
