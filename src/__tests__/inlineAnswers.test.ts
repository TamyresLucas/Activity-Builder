import { describe, expect, it } from 'vitest'
import { parseQuestions } from '../intake/system'

describe('answers written after the question mark', () => {
  it('become a choice question’s options, and leave its text', () => {
    const [q] = parseQuestions('1. Which plan are you on? (2 meals a week, 3 meals a week, 4 meals a week)')
    expect(q).toMatchObject({ text: 'Which plan are you on?', kind: 'select-one', options: ['2 meals a week', '3 meals a week', '4 meals a week'] })
    expect(parseQuestions('1. Do you cook at home? Yes / No')[0]).toMatchObject({ text: 'Do you cook at home?', options: ['Yes', 'No'] })
  })

  it('become a rating’s scale, and leave its text', () => {
    const [q] = parseQuestions('2. How satisfied are you with the recipes? 1-5, 1 = Very dissatisfied, 5 = Very satisfied')
    expect(q).toMatchObject({ text: 'How satisfied are you with the recipes?', kind: 'rating', scale: { max: 5, lowLabel: 'Very dissatisfied', highLabel: 'Very satisfied' } })
  })

  it('leave a sentence after the question, and a scale inside the question, as written', () => {
    expect(parseQuestions('1. Why did you cancel? Please explain.')[0].text).toBe('Why did you cancel? Please explain.')
    expect(parseQuestions('1. Why did you cancel? Think about last week, and be specific')[0].text).toBe('Why did you cancel? Think about last week, and be specific')
    expect(parseQuestions('1. On a scale of 1 to 5, how satisfied are you?')[0]).toMatchObject({ text: 'On a scale of 1 to 5, how satisfied are you?', scale: { max: 5 } })
  })
})

describe('a question the study plan assistant adds or changes', () => {
  it('drops the options or scale from its text once they are given as its own', async () => {
    const { runAgentTool } = await import('../intake/agent')
    const { emptyDraft } = await import('../intake/system')
    let s = runAgentTool({ draft: emptyDraft(), ask: null, asked: 0 }, 'add_questions', { questions: [{ text: 'Which plan are you on? (2 meals a week, 3 meals a week)', kind: 'open-end' }], written_by: 'researcher' }).state
    expect(s.draft.questions[0].text).toBe('Which plan are you on? (2 meals a week, 3 meals a week)')
    s = runAgentTool(s, 'update_question', { number: 1, kind: 'select-one', options: ['2 meals a week', '3 meals a week'] }).state
    expect(s.draft.questions[0].text).toBe('Which plan are you on?')
  })

  it('keeps a question that wraps over two lines as one', () => {
    const qs = parseQuestions('1. How intuitive were the control podiums and AV touch panels to operate during\nthe last 6 months?\n2. Was the room ready on time?')
    expect(qs.map((q) => q.text)).toEqual(['How intuitive were the control podiums and AV touch panels to operate during the last 6 months?', 'Was the room ready on time?'])
  })
})
