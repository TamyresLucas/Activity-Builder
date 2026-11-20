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

describe('the open-ended recommendation in the study plan assistant (Lev, 2026-11-17)', () => {
  const plan = async (open: number) => {
    const { runAgentTool } = await import('../intake/agent')
    const { emptyDraft } = await import('../intake/system')
    // As a file brings them (read by the document pipeline, not added through the tool): a plan can start over the recommendation.
    const one = runAgentTool({ draft: emptyDraft(), ask: null, asked: 0 }, 'add_questions', { questions: [{ text: 'What did you think of the service?', kind: 'open-end' }], written_by: 'researcher' }).state
    const questions = Array.from({ length: open }, (_, i) => ({ ...one.draft.questions[0], text: `What did you think of part ${i + 1} of the service?` }))
    return { runAgentTool, state: { ...one, draft: { ...one.draft, questions } } }
  }
  it('lets a plan already over 15 open-ended questions be edited', async () => {
    const { runAgentTool, state } = await plan(17)
    expect(state.draft.questions).toHaveLength(17)
    const r = runAgentTool(state, 'update_question', { number: 15, kind: 'select-one', options: ['Daily', 'Weekly'] })
    expect(r.result.ok).not.toBe(false)
    expect(r.state.draft.questions[14].kind).toBe('select-one')
    expect(runAgentTool(state, 'update_question', { number: 3, text: 'What did you like most about part 3 of the service?' }).result.ok).not.toBe(false)
  })
  // Zolin's log review, 2026-11-19: the 15 open-ended questions are a recommendation (as platform-facts says), so the change is made and the assistant is told to mention it.
  it('adds an open-ended question past 15 and tells the assistant it is a recommendation, not a platform limit', async () => {
    const { runAgentTool, state } = await plan(15)
    const r = runAgentTool(state, 'add_questions', { questions: [{ text: 'What else would you change about it?', kind: 'open-end' }], written_by: 'assistant' })
    expect(r.result.ok).toBe(true)
    expect(r.state.draft.questions).toHaveLength(16)
    expect((r.result as { note: string }).note).toMatch(/not recommended/)
    expect((r.result as { note: string }).note).toMatch(/not a platform limit/)
    expect(runAgentTool(state, 'add_questions', { questions: [{ text: 'How often do you order?', kind: 'select-one', options: ['Weekly', 'Monthly'] }], written_by: 'assistant' }).result.ok).not.toBe(false)
  })
})
