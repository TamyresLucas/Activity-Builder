import { describe, expect, it } from 'vitest'
import { blankActivity } from '../blankActivity'

describe('a study created from scratch', () => {
  it('keeps only the name and research method it was given, with the method\'s settings and a welcome and goodbye to edit', () => {
    const a = blankActivity('Checkout feedback', 'usability-testing', 'Meal kit retention')
    expect(a.name).toBe('Checkout feedback')
    expect(a.projectName).toBe('Meal kit retention')
    expect(a.method).toBe('ai-interview')
    expect(a.researchType).toBe('usability-testing')
    expect(a.questions).toEqual([])
    expect(a.goal).toBe('')
    expect(a.audienceDescription).toBe('')
    expect(a.learningObjectives).toBeUndefined()
    expect(a.creationChat).toBeUndefined()
    expect(a.inferred).toBeUndefined()
    expect(a.welcome?.length).toBeGreaterThan(20)
    expect(a.goodbye?.length).toBeGreaterThan(20)
    // Usability testing runs on a computer only.
    expect(a.options.mobile).toBe(false)
  })

  it('gets a fresh id each time and a fallback name', () => {
    const a = blankActivity('', 'unknown', 'P')
    const b = blankActivity('', 'unknown', 'P')
    expect(a.id).not.toBe(b.id)
    expect(a.name).toBe('New research study')
  })
})
