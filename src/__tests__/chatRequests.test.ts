import { describe, expect, it } from 'vitest'
import { describeChange } from '../ai/changeSummary'
import { markProps, oneFix } from '../proofread'
import { fixableOn } from '../quality/aiNotes'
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

describe('a card’s Quality check line and the typo card', () => {
  it('Fix all leaves out the notes that remove the card', () => {
    const f = (rule: string) => ({ rule }) as never
    expect(fixableOn([f('ERR-2'), f('QLT-5'), f('ERR-5'), f('QLT-AI')]).map((x: { rule: string }) => x.rule)).toEqual(['ERR-5', 'QLT-AI'])
  })

  it('repeated spaces are one correction, not a list to choose from', () => {
    expect(oneFix('Thanks  for  taking  part')).toEqual(['Thanks for taking part'])
    expect(oneFix('Thanks for taking part')).toBeNull()
  })

  it('a typo card offers the best correction only, so every card has its Apply', () => {
    const proofread = { marksFor: () => [{ start: 0, end: 7, replacements: ['receive', 'relieve', 'recede'] }], dismiss: () => undefined } as never
    const props = markProps(proofread, 'k', 'recieve it', () => undefined)
    expect(props.marks).toEqual([{ start: 0, end: 7, suggestions: ['receive'] }])
  })
})
