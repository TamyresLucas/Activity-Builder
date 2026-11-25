import { describe, expect, it } from 'vitest'
import { activityReducer, type ActivityState } from '../state/activityReducer'
import { blankQuestion, seedActivity } from '../data/seed'
import { kindOf, parseQuestions } from '../intake/system'
import type { Question } from '../types'

// Megan's usability test (2026-11-18) and the 2026-11-20 huddle: answers carry over when a question changes between the closed-ended types.
const state = (q: Question): ActivityState => ({ activity: { ...seedActivity(), questions: [q] }, past: [] })
const change = (q: Question, kind: Question['kind']) => activityReducer(state(q), { type: 'CHANGE_KIND', id: q.id, kind }).activity.questions[0]

describe('changing the type of a closed-ended question', () => {
  it('turns a rating\'s scale into options', () => {
    const rating = { ...blankQuestion('rating'), id: 'r', text: 'How fresh was it?', rating: { max: 5, lowLabel: 'Not fresh at all', highLabel: 'Very fresh' } }
    expect(change(rating, 'select-one').options).toEqual(['Not fresh at all', '2', '3', '4', 'Very fresh'])
  })

  it('keeps the options between choice types, and back after a rating', () => {
    const choice = { ...blankQuestion('select-one'), id: 'c', text: 'How fresh was it?', options: ['Very fresh', 'Somewhat fresh', 'Not fresh'] }
    const multi = change(choice, 'select-multiple')
    expect(multi.options).toEqual(choice.options)
    const rating = change(choice, 'rating')
    expect(rating.rating).toMatchObject({ max: 3, lowLabel: 'Very fresh', highLabel: 'Not fresh' })
    expect(change(rating, 'select-one').options).toEqual(choice.options)
  })

  it('gives a new choice question two blank options when it had none', () => {
    const open = { ...blankQuestion('open-end'), id: 'o', text: 'Why?', options: [] }
    expect(change(open, 'select-one').options).toEqual(['', ''])
  })
})

describe('the type of an imported question', () => {
  it('follows a bracketed label', () => {
    expect(kindOf('Q3 [single select] How did you hear about us?', [])).toBe('select-one')
    expect(kindOf('[Multi-select] Which apps do you use?', [])).toBe('select-multiple')
    expect(kindOf('How likely are you to recommend us? [NPS]', [])).toBe('rating')
    expect(kindOf('[Open end] Tell me about your last visit.', ['a', 'b'])).toBe('open-end')
  })

  it('is a choice question when worded answers are listed, a rating when they are numbered', () => {
    expect(kindOf('How satisfied are you with the flowers?', ['Very satisfied', 'Somewhat satisfied', 'Not satisfied'])).toBe('select-one')
    expect(kindOf('How likely are you to buy again?', ['1 - Not at all likely', '2', '3', '4', '5 - Extremely likely'])).toBe('rating')
    expect(kindOf('How satisfied are you? (select all that apply)', ['Price', 'Quality'])).toBe('select-multiple')
  })
  it('takes a type label out of the wording, and remembers a grid', () => {
    const [single, grid] = parseQuestions('1. [Single select] How did you hear about us?\nFriend\nAd\n2. [Matrix] For each of the following, how important was it?')
    expect(single).toMatchObject({ text: 'How did you hear about us?', kind: 'select-one' })
    expect(grid.text).toBe('For each of the following, how important was it?')
    expect(grid.grid).toBe(true)
  })
})

describe('changing a closed question to one the AI moderator probes (Tamy, 2026-11-25)', () => {
  it('starts it with the default 2 follow-ups', () => {
    const choice = { ...blankQuestion('select-multiple'), id: 's', text: 'Which keep you subscribed?', options: ['A', 'B'], followUps: 0 }
    expect(change(choice, 'screen-recording').followUps).toBe(2)
  })
  it('keeps the follow-ups a probed question already had', () => {
    const open = { ...blankQuestion('open-end'), id: 'o', text: 'Why did you stay?', options: [], followUps: 3 }
    expect(change(open, 'screen-recording').followUps).toBe(3)
  })
})

describe('saved screen recordings with no follow-ups (Tamy, 2026-11-25)', () => {
  it('get the default 2; other questions are left as they are', async () => {
    const { withScreenRecordingFollowUps } = await import('../state/useActivity')
    const screen = { ...blankQuestion('screen-recording'), id: 'sr', text: 'Show me how you reorder', followUps: 0 }
    const choice = { ...blankQuestion('select-one'), id: 'c', text: 'Which one?', options: ['A', 'B'], followUps: 0 }
    const out = withScreenRecordingFollowUps({ ...seedActivity(), questions: [screen, choice] })
    expect(out.questions.map((q) => q.followUps)).toEqual([2, 0])
  })
})
