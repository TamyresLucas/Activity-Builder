import { describe, expect, it } from 'vitest'
import { buildActivity, type Proposal } from '../ai/intake'
import { blankQuestion, seedActivityFor } from '../data/seed'
import { activityReducer } from '../state/activityReducer'

const proposal = (over: Partial<Proposal> = {}): Proposal => ({
  name: 'Meal kit retention',
  goal: 'Understand why subscribers cancel.',
  audience: 'US adults.',
  objectives: ['Understand what triggers cancellation.', 'Identify what would bring them back.'],
  questions: [{ text: 'Why did you cancel?', kind: 'open-end' }],
  settings: {},
  intro: '',
  outro: '',
  clarifications: [],
  ...over,
})

describe('the messages the AI wrote are in the study’s inferred list', () => {
  it('names a welcome and a goodbye the researcher did not give, and leaves out the ones they did', () => {
    // Every AI interview also lands with an inferred background context, listed last.
    expect(buildActivity(proposal(), 'ai-interview', 'P').inferred).toEqual(['welcome', 'goodbye', 'background'])
    expect(buildActivity(proposal({ welcome: 'Hello friend, thanks for joining.' }), 'ai-interview', 'P').inferred).toEqual(['goodbye', 'background'])
    expect(buildActivity(proposal({ welcome: 'Hello friend.', goodbye: 'Thanks, bye.' }), 'ai-interview', 'P').inferred).toEqual(['background'])
  })
  it('comes after the parts of the brief the AI wrote', () => {
    expect(buildActivity(proposal({ inferredBrief: true, inferredFields: ['goal'] }), 'ai-interview', 'P', undefined, 'review').inferred).toEqual(['goal', 'welcome', 'goodbye', 'background'])
  })
  it('gets its own background from its brief, not the sample’s text or documents', () => {
    const a = buildActivity(proposal(), 'ai-interview', 'P')
    expect(a.backgroundContext).toContain('Understand why subscribers cancel.')
    expect(a.backgroundContext).not.toContain('Meal Kit Co.')
    expect(a.backgroundFiles).toBeUndefined()
  })
  it('loses a message when the researcher edits it', () => {
    const a = { ...seedActivityFor('ai-interview'), inferred: ['goal' as const, 'welcome' as const, 'goodbye' as const] }
    const next = activityReducer({ activity: a, past: [] }, { type: 'UPDATE_META', updates: { welcome: 'My own welcome for the study.' } }).activity
    expect(next.inferred).toEqual(['goal', 'goodbye'])
  })
  it('names a question’s text when the AI wrote it, and loses it when the researcher rewords it', () => {
    const q = { ...blankQuestion('open-end'), id: 'q1', text: 'What first made you cancel?', inferred: ['kind' as const, 'text' as const] }
    const a = { ...seedActivityFor('ai-interview'), questions: [q] }
    const next = activityReducer({ activity: a, past: [] }, { type: 'UPDATE_QUESTION', id: 'q1', updates: { text: 'What made you think about cancelling?' } }).activity
    expect(next.questions[0].inferred).toEqual(['kind'])
    const kept = activityReducer({ activity: a, past: [] }, { type: 'RESOLVE_INFERRED', id: 'q1', field: 'text' }).activity
    expect(kept.questions[0].inferred).toEqual(['kind'])
  })
})
