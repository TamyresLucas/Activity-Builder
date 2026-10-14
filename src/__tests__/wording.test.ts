import { describe, expect, it } from 'vitest'
import { blankQuestion } from '../data/seed'
import { normalizeWording, wordingKey } from '../ai/wording'
import { activityReducer } from '../state/activityReducer'
import { seedActivity } from '../data/seed'
import { evaluate } from '../quality/evaluate'
import type { Activity, Question } from '../types'

const choice = (over: Partial<Question> = {}): Question => ({ ...blankQuestion('select-one'), id: 'c0', text: 'Which of these do you value the most in a subscription?', options: ['Price', 'Stuff', 'Convenience'], ...over })
const withQ = (q: Question): Activity => ({ ...seedActivity(), questions: [q] })

describe('wording review', () => {
  it('keeps only well-formed notes about options that exist', () => {
    const q = choice()
    const review = normalizeWording(
      { text: { note: '‘Stuff’ is vague.', suggestion: 'Better wording?' }, options: [{ number: 2, note: '‘Stuff’ does not say what it is.', suggestion: 'Ingredient quality' }, { number: 9, note: 'no such option' }, { number: 1, note: '' }] },
      q,
    )
    expect(review.text).toEqual({ note: '‘Stuff’ is vague.', suggestion: 'Better wording?' })
    expect(review.options).toEqual([{ index: 1, option: 'Stuff', note: '‘Stuff’ does not say what it is.', suggestion: 'Ingredient quality' }])
    expect(normalizeWording({ text: null, options: [] }, q)).toEqual({ text: undefined, options: [] })
    expect(normalizeWording('nonsense', q).options).toEqual([])
  })

  it('identifies wording by text and options only', () => {
    const q = choice()
    expect(wordingKey(q)).toBe(wordingKey({ ...q, followUps: 3, aiContext: 'x' } as Question))
    expect(wordingKey(q)).not.toBe(wordingKey({ ...q, text: `${q.text}?` }))
    expect(wordingKey(q)).not.toBe(wordingKey({ ...q, options: ['Price', 'Stuff', 'Speed'] }))
  })

  it('shows an option note as a medium quality issue with a suggestion that replaces just that option', () => {
    const q = choice({ optionNotes: [{ index: 1, option: 'Stuff', note: '‘Stuff’ does not say what it is.', suggestion: 'Ingredient quality' }] })
    const report = evaluate(withQ(q))
    const f = report.findings.find((x) => x.rule === 'QLT-AI')!
    expect(f.impact).toBe('medium')
    expect(f.headline).toBe('Option 2: ‘Stuff’ does not say what it is.')
    expect(f.suggestion).toMatchObject({ field: 'option', index: 1, value: 'Ingredient quality' })
  })

  it('drops an option note once that option is reworded, and keeps the others', () => {
    const q = choice({
      optionNotes: [
        { index: 1, option: 'Stuff', note: 'vague' },
        { index: 2, option: 'Convenience', note: 'also vague' },
      ],
    })
    const state = { activity: withQ(q), past: [] }
    const next = activityReducer(state, { type: 'UPDATE_QUESTION', id: 'c0', updates: { options: ['Price', 'Ingredient quality', 'Convenience'] } }).activity.questions[0]
    expect(next.optionNotes).toEqual([{ index: 2, option: 'Convenience', note: 'also vague' }])
    const none = activityReducer({ activity: withQ(next), past: [] }, { type: 'UPDATE_QUESTION', id: 'c0', updates: { options: ['Price', 'Ingredient quality', 'Speed'] } }).activity.questions[0]
    expect(none.optionNotes).toBeUndefined()
  })
})
