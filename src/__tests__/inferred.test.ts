import { beforeEach, describe, expect, it, vi } from 'vitest'
import { feedbackHints, recordFeedback } from '../ai/feedback'
import { blankQuestion, seedActivity } from '../data/seed'
import { activityReducer } from '../state/activityReducer'
import type { Activity, Question } from '../types'

const q = (over: Partial<Question> = {}): Question => ({ ...blankQuestion('open-end'), id: 'q', text: 'Why did you subscribe to the service?', label: 'Why subscribe', followUps: 3, aiContext: 'Listen for the main reason.', inferred: ['label', 'followUps', 'aiContext'], ...over })
const state = (question: Question) => ({ activity: { ...seedActivity(), questions: [question] } as Activity, past: [] })

describe('Inferred tags', () => {
  it('stay when a setting is saved with the value it already had, and go when the value is different', () => {
    const same = activityReducer(state(q()), { type: 'UPDATE_QUESTION', id: 'q', updates: { aiContext: 'Listen for the main reason.', followUps: 3 } }).activity.questions[0]
    expect(same.inferred).toEqual(['label', 'followUps', 'aiContext'])
    const changed = activityReducer(state(q()), { type: 'UPDATE_QUESTION', id: 'q', updates: { aiContext: 'Listen for the trigger.', followUps: 3 } }).activity.questions[0]
    expect(changed.inferred).toEqual(['label', 'followUps'])
  })

  it('stay when the same question type is chosen again', () => {
    const same = activityReducer(state(q({ inferred: ['kind'] })), { type: 'CHANGE_KIND', id: 'q', kind: 'open-end' }).activity.questions[0]
    expect(same.inferred).toEqual(['kind'])
    const other = activityReducer(state(q({ inferred: ['kind'] })), { type: 'CHANGE_KIND', id: 'q', kind: 'select-one' }).activity.questions[0]
    expect(other.inferred).toBeUndefined()
  })

  it('go once the researcher answers them (a thumbs up, or a thumbs down with what they want)', () => {
    const resolved = activityReducer(state(q()), { type: 'RESOLVE_INFERRED', id: 'q', field: 'followUps' }).activity.questions[0]
    expect(resolved.inferred).toEqual(['label', 'aiContext'])
    const afterLabel = activityReducer({ activity: { ...seedActivity(), questions: [resolved] } as Activity, past: [] }, { type: 'RESOLVE_INFERRED', id: 'q', field: 'label' }).activity.questions[0]
    expect(afterLabel.inferred).toEqual(['aiContext'])
    const afterAll = activityReducer({ activity: { ...seedActivity(), questions: [afterLabel] } as Activity, past: [] }, { type: 'RESOLVE_INFERRED', id: 'q', field: 'aiContext' }).activity.questions[0]
    expect(afterAll.inferred).toBeUndefined()
  })
})

describe('what the AI learns from thumbs', () => {
  beforeEach(() => {
    const store = new Map<string, string>()
    vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k), clear: () => store.clear() })
  })
  it('is nothing without feedback, then the confirmed and rejected inferences', () => {
    expect(feedbackHints()).toBe('')
    recordFeedback({ subject: 'Context for AI for the question “Why subscribe?”', value: 'Listen for the main reason and an example; probe if vague.', rating: 'up' })
    recordFeedback({ subject: 'number of follow-ups for the question “Which plan?”', value: '3', rating: 'down', wanted: 'only 1' })
    const hints = feedbackHints()
    expect(hints).toContain('Confirmed (thumbs up):')
    expect(hints).toContain('Listen for the main reason and an example; probe if vague.')
    expect(hints).toContain('Rejected (thumbs down):')
    expect(hints).toContain('number of follow-ups for the question “Which plan?”: 3 (they wanted instead: only 1)')
  })
})
