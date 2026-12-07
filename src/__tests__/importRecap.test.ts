import { describe, expect, it } from 'vitest'
import { fitImported } from '../scratchImport'
import { importRecap } from '../importRecap'
import { unsupportedAsk } from '../intake/unsupported'
import { readMessage } from '../intake/system'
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

  it('splits a grid laid out as a table into one single choice question per row, and says so (Tamy, 2026-11-23)', () => {
    const file = 'Intro\n2. [Matrix] How satisfied are you with each of the following?\n\tVery satisfied\tSomewhat satisfied\tNot satisfied\nPrice\t\t\t\nDelivery speed\t\t\t\n3. Why did you cancel?'
    const { questions, notes } = fitImported(
      [
        { text: 'How did you hear about us?', kind: 'select-one', options: ['Friend', 'Ad'] },
        { text: 'How satisfied are you with each of the following?', kind: 'rating', grid: true },
        { text: 'Why did you cancel?', kind: 'open-end' },
        { text: 'How likely are you to recommend us?', kind: 'rating', scale: { max: 11 } },
      ],
      file,
    )
    expect(questions.map((q) => q.text)).toEqual(['How did you hear about us?', 'How satisfied are you with price?', 'How satisfied are you with delivery speed?', 'Why did you cancel?', 'How likely are you to recommend us?'])
    expect(questions[1]).toMatchObject({ kind: 'select-one', options: ['Very satisfied', 'Somewhat satisfied', 'Not satisfied'], label: 'Price' })
    expect(questions[1].grid).toBeUndefined()
    expect(notes[0]).toBe("Question 2 was a grid, which a study can't have, so I split it into questions 2 to 3, one per row, as Select one questions. Tell me if you'd rather keep it as one question or remove them.")
    // Numbers after the split follow the study as built.
    expect(notes[1]).toMatch(/^Question 5 has an 11-point scale/)
  })

  // Design handoff QA, 2026-12-07: a table under "Please rate each of the following:" stayed one rating question, its cells went into the goal, and "[Select multiple]" stayed in
  // the first option.
  it('reads a table under a question as a grid even when its wording does not say grid, and keeps its cells out of the goal', () => {
    const file = 'We want to understand why subscribers pause.\n1. Please rate each of the following:\n\tPoor\tFair\tGood\nPrice\t\t\t\nPackaging\t\t\t\n2. Why did you pause?'
    const { draft } = readMessage(file)
    expect(draft.goal).not.toMatch(/Poor|Price|Packaging/)
    const { questions, notes } = fitImported(draft.questions, file)
    expect(questions.map((q) => q.text)).toEqual(['Please rate price.', 'Please rate packaging.', 'Why did you pause?'])
    expect(questions[0]).toMatchObject({ kind: 'select-one', options: ['Poor', 'Fair', 'Good'] })
    expect(notes[0]).toMatch(/^Question 1 was a grid/)
  })

  it('leaves a type label written before the answers out of the first answer', () => {
    const [q] = readMessage('1. Which of these did you use before? [Select multiple] Supermarket beans; Local roaster; Coffee shop').draft.questions
    expect(q).toMatchObject({ text: 'Which of these did you use before?', kind: 'select-multiple', options: ['Supermarket beans', 'Local roaster', 'Coffee shop'] })
  })

  it('keeps a grid it cannot read rows from as one question and points it out', () => {
    const { questions, notes } = fitImported([{ text: 'Rate each of these [grid]', kind: 'select-one', options: ['Good', 'Bad'] }], 'Rate each of these [grid]\nGood\nBad')
    expect(questions).toHaveLength(1)
    expect(notes[0]).toMatch(/Question 1 looks like a grid/)
  })

  it('opens the chat saying what came from the file, what the AI wrote and what changed', () => {
    const a = blankActivity('Flowers', 'unknown', 'P', { goal: 'Learn why people buy flower baskets, to decide the spring range.', audience: '', objectives: ['Understand why they buy.', 'Learn what they want.'], questions: [{ text: 'Why did you buy it?', kind: 'open-end' }], file: { name: 'guide.docx', type: 'DOCX', text: 'x' } })
    const text = importRecap(a, ['goal', 'objectives'], ['Question 1 has a 4-point scale; a rating here has 3 or 5 points, so I set it to 5. Check its end labels.'], 'guide.docx')
    expect(text).toMatch(/^I imported 1 question from guide\.docx as written\./)
    expect(text).toContain('didn’t state the research goal and learning objectives, so I wrote them')
    expect(text).toContain('couldn’t find the audience profile')
    expect(text).toContain('probe for on each open-ended question')
    expect(text).toContain('- Question 1 has a 4-point scale')
    expect(text).toMatch(/anything you’d change\.$/)
  })
})

describe('Start from an idea with questions the app cannot build as written', () => {
  it('asks about a grid or a scale, with what to do as choices', () => {
    const grid = unsupportedAsk([{ text: 'Why?', kind: 'open-end' }, { text: 'Rate each of these [grid]', kind: 'select-one' }])
    expect(grid?.question).toMatch(/^Question 2 is a grid/)
    expect(grid?.choices?.map((c) => c.label)).toEqual(['Build as several Select one questions', 'Remove from study'])
    const scale = unsupportedAsk([{ text: 'How likely?', kind: 'rating', scale: { max: 4 } }])
    expect(scale?.choices?.map((c) => c.label)).toEqual(['Use a 5-point scale', 'Make it a Select one question', 'Remove from study'])
    expect(unsupportedAsk([{ text: 'How likely?', kind: 'rating', scale: { max: 5 } }])).toBeNull()
  })
})
