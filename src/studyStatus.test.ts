import { describe, expect, it } from 'vitest'
import { seedActivityFor } from './data/seed'
import { canSetComplete, draftReasons, studyStatus } from './studyStatus'
import type { Activity } from './types'

const ready = (): Activity => {
  const a = seedActivityFor('ai-interview')
  // Only filled questions with filled choices, so the sample is Ready.
  return { ...a, name: 'Checkout study', goal: 'Learn why people leave at checkout', questions: a.questions.filter((q) => q.text.trim() && q.options.every((o) => o.trim())) }
}

describe('studyStatus', () => {
  it('is Ready when every requirement is met', () => {
    expect(draftReasons(ready())).toEqual([])
    expect(studyStatus(ready())).toBe('ready')
  })
  it('goes back to Draft when the goal is cleared', () => {
    expect(studyStatus({ ...ready(), goal: ' ' })).toBe('draft')
  })
  it('is a Draft with an empty question', () => {
    const a = ready()
    expect(studyStatus({ ...a, questions: [...a.questions, { ...a.questions[0], id: 'x', text: '' }] })).toBe('draft')
  })
  it('is a Draft with an empty choice or a single choice', () => {
    const a = ready()
    const base = { ...a.questions[0], id: 'c', kind: 'select-one' as const, text: 'Pick one' }
    expect(studyStatus({ ...a, questions: [...a.questions, { ...base, options: ['Yes', ''] }] })).toBe('draft')
    expect(studyStatus({ ...a, questions: [...a.questions, { ...base, options: ['Yes'] }] })).toBe('draft')
  })
  it('is a Draft when shorter than 5 minutes or with no question', () => {
    const a = ready()
    expect(draftReasons({ ...a, questions: [] })).toContain('Add a question')
    expect(draftReasons({ ...a, questions: [{ ...a.questions[0], kind: 'select-one', options: ['A', 'B'], followUps: 0 }] })).toContain('Make the study at least 5 minutes long')
  })
  it('is Complete once set, whatever else', () => {
    expect(studyStatus({ ...ready(), goal: '', completedAt: '2026-12-04T00:00:00Z' })).toBe('complete')
  })
})

describe('setting a study as complete', () => {
  it('is offered once at least one respondent finished it, Draft or Ready', () => {
    expect(canSetComplete('ready', 0)).toBe(false)
    expect(canSetComplete('ready', 1)).toBe(true)
    expect(canSetComplete('draft', 3)).toBe(true)
  })
  it('is not offered again for a Complete study', () => {
    expect(canSetComplete('complete', 5)).toBe(false)
  })
})
