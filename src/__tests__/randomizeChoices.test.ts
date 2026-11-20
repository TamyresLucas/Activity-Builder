import { describe, expect, it } from 'vitest'
import { shuffledFor } from '../shuffleChoices'
import { createToolRunner } from '../ai/tools'
import { activityReducer, type ActivityAction, type ActivityState } from '../state/activityReducer'
import { blankQuestion, seedActivity } from '../data/seed'
import type { Question } from '../types'

// Zolin, 2026-11-20: a single (or multiple) choice question can show its options in a random order.
const choice = (over: Partial<Question> = {}): Question => ({ ...blankQuestion('select-one'), id: 'q', text: 'Which do you use most?', options: ['App', 'Website', 'Phone', 'Store', 'None of these'], ...over })

describe('Randomize choices', () => {
  it('shuffles the options in the preview, keeping the catch-all answer last', () => {
    let n = 0
    const random = () => [0.1, 0.9, 0.4, 0.2][n++ % 4]
    const out = shuffledFor(choice({ randomizeChoices: true }), random)
    expect(out.options).not.toEqual(['App', 'Website', 'Phone', 'Store', 'None of these'])
    expect([...out.options].sort()).toEqual(['App', 'None of these', 'Phone', 'Store', 'Website'])
    expect(out.options.at(-1)).toBe('None of these')
  })

  it('leaves a question as it is when randomizing is off or it is not a choice question', () => {
    const off = choice()
    expect(shuffledFor(off)).toBe(off)
    const rating = { ...choice({ randomizeChoices: true }), kind: 'rating' as const }
    expect(shuffledFor(rating)).toBe(rating)
  })

  it('is set by the builder chat on a choice question only', () => {
    let state: ActivityState = { activity: { ...seedActivity(), questions: [choice(), { ...blankQuestion('open-end'), id: 'o', text: 'Why?' }] }, past: [] }
    const dispatch = (a: ActivityAction) => {
      state = activityReducer(state, a)
    }
    const run = createToolRunner(() => state.activity, dispatch)
    expect(run('update_question', { number: 1, randomize_choices: true }).ok).toBe(true)
    expect(state.activity.questions[0].randomizeChoices).toBe(true)
    expect(run('update_question', { number: 2, randomize_choices: true }).ok).toBe(false)
    // The model sends every field: false on an open-ended question, with a real change beside it, is no refusal.
    expect(run('update_question', { number: 2, label: 'Why', randomize_choices: false }).ok).toBe(true)
    expect(state.activity.questions[1].label).toBe('Why')
    expect(run('update_question', { number: 1, randomize_choices: false }).ok).toBe(true)
    expect(state.activity.questions[0].randomizeChoices).toBeUndefined()
  })
})
