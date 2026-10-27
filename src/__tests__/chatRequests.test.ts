import { describe, expect, it } from 'vitest'
import { describeChange } from '../ai/changeSummary'
import { blankQuestion, seedActivity } from '../data/seed'
import { activityReducer } from '../state/activityReducer'
import type { Activity } from '../types'

const q = (id: string, text: string) => ({ ...blankQuestion('open-end'), id, text })
const study = (): Activity => ({ ...seedActivity(), questions: [q('a', 'What made you subscribe to the service?'), q('b', 'What made you subscribe to the meal kit?'), q('c', '')] })

describe('the chat shows what a click asked for, says what changed, and restores the version before it', () => {
  it('describes the questions removed, reworded and added, and the parts of the brief rewritten', () => {
    const before = study()
    const after: Activity = { ...before, goal: 'A new goal for the study, written by the AI.', questions: [{ ...before.questions[0], text: 'What made you subscribe?' }, q('d', 'A new question about delivery?')] }
    const said = describeChange(before, after)
    expect(said).toContain('removed questions 2 and 3')
    expect(said).toContain('reworded question 1')
    expect(said).toContain('added 1 question')
    expect(said).toContain('rewrote the research goal')
    expect(describeChange(before, before)).toBe('Nothing needed changing.')
  })

  it('puts the saved version back, keeping the version it replaces for Undo, and ignores another activity’s version', () => {
    const before = study()
    const changed = activityReducer({ activity: before, past: [] }, { type: 'DELETE_QUESTION', id: 'c' })
    expect(changed.activity.questions).toHaveLength(2)
    const restored = activityReducer(changed, { type: 'RESTORE_ACTIVITY', activity: before })
    expect(restored.activity.questions).toHaveLength(3)
    expect(restored.past[restored.past.length - 1].questions).toHaveLength(2)
    const other = activityReducer(changed, { type: 'RESTORE_ACTIVITY', activity: { ...before, id: 'another' } })
    expect(other).toBe(changed)
  })
})
