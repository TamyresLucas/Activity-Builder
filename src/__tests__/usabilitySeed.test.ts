import { describe, expect, it } from 'vitest'
import { usabilitySeedActivity } from '../data/seed'

describe('the usability test sample (Zolin and Tamy, 2026-12-18)', () => {
  it('asks no follow-ups and records video', () => {
    const a = usabilitySeedActivity()
    expect(a.questions.length).toBeGreaterThan(0)
    expect(a.questions.every((q) => q.followUps === 0)).toBe(true)
    expect(a.questions.some((q) => q.inferred?.includes('followUps'))).toBe(false)
    expect(a.options.recordVideo).toBe(true)
    expect(a.welcome).not.toMatch(/follow-up/i)
  })
})
