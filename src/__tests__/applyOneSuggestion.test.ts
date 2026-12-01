import { describe, expect, it } from 'vitest'
import { activityReducer } from '../state/activityReducer'
import { seedActivity } from '../data/seed'
import type { Activity } from '../types'

const withTwo = (): Activity => {
  const a = seedActivity()
  const [q1, q2] = a.questions
  return {
    ...a,
    suggestedChanges: [
      { id: 's1', key: `q:${q1.id}:text`, label: 'Question 1', original: q1.text, improved: 'What is your role in choosing your meal kit?', reason: 'Shorter.', size: 'minor' },
      { id: 's2', key: `q:${q2.id}:text`, label: 'Question 2', original: q2.text, improved: 'How much does price matter to you?', reason: 'Opens it.', size: 'minor' },
    ],
  }
}

describe('Apply on one suggested improvement acts at once (Tamy, 2026-12-01)', () => {
  it('changes the study and leaves the other suggestions waiting', () => {
    const state = activityReducer({ activity: withTwo(), past: [] }, { type: 'APPLY_SUGGESTIONS', ids: ['s1'], keepRest: true })
    expect(state.activity.questions[0].text).toBe('What is your role in choosing your meal kit?')
    expect(state.activity.suggestedChanges?.map((c) => c.id)).toEqual(['s2'])
  })

  it('drops only that one when its text changed since, keeping the others', () => {
    const a = withTwo()
    const edited = { ...a, questions: a.questions.map((q, i) => (i === 0 ? { ...q, text: 'Edited by the researcher' } : q)) }
    const state = activityReducer({ activity: edited, past: [] }, { type: 'APPLY_SUGGESTIONS', ids: ['s1'], keepRest: true })
    expect(state.activity.questions[0].text).toBe('Edited by the researcher')
    expect(state.activity.suggestedChanges?.map((c) => c.id)).toEqual(['s2'])
  })
})
