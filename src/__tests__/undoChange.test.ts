import { describe, expect, it } from 'vitest'
import { seedActivity } from '../data/seed'
import { undoChange } from '../undoChange'
import type { Activity } from '../types'

const base = (): Activity => seedActivity()
const withText = (a: Activity, i: number, text: string): Activity => ({ ...a, questions: a.questions.map((q, j) => (j === i ? { ...q, text } : q)) })

describe('undoChange', () => {
  it('puts back the study before when nothing changed since', () => {
    const before = base()
    const after = { ...before, questions: before.questions.slice(1) }
    expect(undoChange(before, after, after).questions.map((q) => q.id)).toEqual(before.questions.map((q) => q.id))
  })

  it('brings a deleted question back and keeps an edit made after the delete', () => {
    const before = base()
    const after = { ...before, questions: before.questions.filter((_, i) => i !== 1) }
    const current = withText({ ...after, goal: 'An edited goal, after the delete.' }, 0, 'Edited after the delete')
    const undone = undoChange(before, after, current)
    expect(undone.questions.map((q) => q.id)).toEqual(before.questions.map((q) => q.id))
    expect(undone.questions[0].text).toBe('Edited after the delete')
    expect(undone.goal).toBe('An edited goal, after the delete.')
  })

  it('removes a duplicated copy, and keeps the copy once it was edited', () => {
    const before = base()
    const copy = { ...before.questions[0], id: 'copy' }
    const after = { ...before, questions: [before.questions[0], copy, ...before.questions.slice(1)] }
    expect(undoChange(before, after, withText(after, 2, 'Other edit')).questions.some((q) => q.id === 'copy')).toBe(false)
    expect(undoChange(before, after, withText(after, 1, 'Copy edited')).questions.some((q) => q.id === 'copy')).toBe(true)
  })

  it('reverts a field the change set, unless it was edited since', () => {
    const before = base()
    const after = withText(before, 0, 'Applied fix')
    expect(undoChange(before, after, { ...after, name: 'Renamed' }).questions[0].text).toBe(before.questions[0].text)
    expect(undoChange(before, after, withText(after, 0, 'Edited again')).questions[0].text).toBe('Edited again')
  })
})
