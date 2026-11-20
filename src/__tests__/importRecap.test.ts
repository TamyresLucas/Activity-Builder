import { describe, expect, it } from 'vitest'
import { fitImported } from '../scratchImport'
import { importRecap } from '../importRecap'
import { unsupportedAsk } from '../intake/unsupported'
import { blankActivity } from '../blankActivity'

// Design review and huddle, 2026-11-20: a file import says in the chat what it did; Start from an idea asks first.
describe('a study imported from a file', () => {
  it('sets a scale the app cannot have to 3 or 5 points and says so, and points out a grid', () => {
    const { questions, notes } = fitImported([
      { text: 'How likely are you to recommend us?', kind: 'rating', scale: { max: 11, lowLabel: 'Not at all likely', highLabel: 'Extremely likely' } },
      { text: 'How fresh was it?', kind: 'rating', scale: { max: 5 } },
      { text: '[Matrix] For each of the following, how satisfied are you?', kind: 'select-one', options: ['Very', 'Somewhat', 'Not'] },
    ])
    expect(questions[0].scale?.max).toBe(5)
    expect(questions[1].scale?.max).toBe(5)
    expect(notes).toHaveLength(2)
    expect(notes[0]).toMatch(/Question 1 has an 11-point scale.*set it to 5/)
    expect(notes[1]).toMatch(/Question 3 looks like a grid/)
  })

  it('opens the chat saying what came from the file, what the AI wrote and what changed', () => {
    const a = blankActivity('Flowers', 'unknown', 'P', { goal: 'Learn why people buy flower baskets, to decide the spring range.', audience: '', objectives: ['Understand why they buy.', 'Learn what they want.'], questions: [{ text: 'Why did you buy it?', kind: 'open-end' }], file: { name: 'guide.docx', type: 'DOCX', text: 'x' } })
    const text = importRecap(a, ['goal', 'objectives'], ['Question 1 has a 4-point scale; a rating here has 3 or 5 points, so I set it to 5. Check its end labels.'], 'guide.docx')
    expect(text).toMatch(/^I imported 1 question from guide\.docx as written\./)
    expect(text).toContain('didn’t state the research goal and learning objectives, so I wrote them')
    expect(text).toContain('couldn’t find the audience profile')
    expect(text).toContain('probe for on each open-ended question')
    expect(text).toContain('- Question 1 has a 4-point scale')
    expect(text).toMatch(/keep it as it is\.$/)
  })
})

describe('Start from an idea with questions the app cannot build as written', () => {
  it('asks about a grid or a scale, with what to do as choices', () => {
    const grid = unsupportedAsk([{ text: 'Why?', kind: 'open-end' }, { text: 'Rate each of these [grid]', kind: 'select-one' }])
    expect(grid?.question).toMatch(/^Question 2 is a grid/)
    expect(grid?.choices?.map((c) => c.label)).toEqual(['Build as several Select one questions', 'Remove from study'])
    const scale = unsupportedAsk([{ text: 'How likely?', kind: 'rating', scale: { max: 4 } }])
    expect(scale?.choices?.map((c) => c.label)).toEqual(['Use a 5-point scale', 'Make it a single choice question', 'Remove from study'])
    expect(unsupportedAsk([{ text: 'How likely?', kind: 'rating', scale: { max: 5 } }])).toBeNull()
  })
})
