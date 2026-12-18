import { coverageKey } from '../ai/wording'
import { describe, expect, it } from 'vitest'
import { blankQuestion, issuesSeedActivity, seedActivities, seedActivity, seedActivityFor } from '../data/seed'
import { activityReducer } from '../state/activityReducer'
import { buildActivity, defaultContext, type Proposal } from '../ai/intake'
import type { Activity, Question } from '../types'
import { messagesKey } from '../ai/wording'
import { allFindings, evaluate, activityFindings, worstOf } from './evaluate'
import { missingWelcomeInstructions, missingWelcomeItems } from './welcome'
import { BAND_MESSAGES, DEDUCTION, ERROR_DEDUCTION, MAX_DEDUCTION_PER_TARGET, bandOf } from './score'

/** The AI interview sample with `q` as its only question (and the context filled so it is otherwise clean). */
const withQuestions = (...qs: Partial<Question>[]): Activity => {
  const a: Activity = {
    ...seedActivity(),
    // Two learning objectives (the least a study has) that the questions serve, so these tests are not about the objectives: a standing reading says nothing is uncovered.
    learningObjectives: [
      { id: 'o1', text: 'Understand what stood out to them about their orders.' },
      { id: 'o2', text: 'Identify what they would change about their orders.' },
    ],
    questions: qs.map((p, i) => ({ ...blankQuestion(p.kind ?? 'open-end'), id: `t${i}`, text: 'Tell me about your last order.', aiContext: 'Understand what stood out.', objectiveId: 'o1', ...p })),
  }
  return { ...a, coverageReview: { key: coverageKey(a), gaps: [] } }
}
const rules = (a: Activity) => allFindings(a).map((f) => f.rule)
const has = (a: Activity, rule: string) => rules(a).includes(rule)
const none = (a: Activity, rule: string) => !rules(a).includes(rule)

describe('the sample studies', () => {
  it('have no errors and no findings: Auto already improved the AI interview sample’s yes/no question', () => {
    for (const a of seedActivities()) expect(evaluate(a).errors).toBe(0)
    expect(rules(seedActivityFor('self-paced'))).toEqual([])
    expect(rules(seedActivityFor('live-interview'))).toEqual([]) // 26 minutes, under the recommended 30
    // Decision Drivers has every question type (Tamy, 2026-12-18): no research type suits a screen recording next to the others, so that one question is warned about.
    expect(rules(seedActivity())).toEqual(['QLT-RT'])
  })
})

describe('a study built by the AI intake', () => {
  const proposal: Proposal = {
    name: 'Retention',
    goal: 'Understand why subscribers stay or cancel and what would bring them back.',
    audience: 'Adults who subscribe.',
    intro: 'intro',
    outro: 'outro',
    clarifications: [],
    settings: {},
    questions: [
      { text: 'Why did you subscribe?', kind: 'open-end', followUps: 3 },
      { text: 'Which factor mattered most?', kind: 'select-one', options: ['Price', 'Variety'], followUps: 1 },
      { text: 'How easy was it?', kind: 'rating', scale: { max: 5, lowLabel: 'Hard', highLabel: 'Easy' }, followUps: 2 },
    ],
  }
  it('has no errors: closed questions are not probed and every question has Context for AI', () => {
    const built = buildActivity(proposal, 'ai-interview', 'Project')
    expect(built.questions.map((q) => q.followUps)).toEqual([3, 0, 0])
    expect(evaluate(built).errors).toBe(0)
    expect(defaultContext().length).toBeGreaterThan(20)
  })
})

describe('errors', () => {
  it('ERR-1 empty research goal', () => {
    expect(has({ ...seedActivity(), goal: '  ' }, 'ERR-1')).toBe(true)
    expect(none(seedActivity(), 'ERR-1')).toBe(true)
  })
  it('ERR-K a question type the method does not offer', () => {
    expect(has(withQuestions({ kind: 'upload-photo' }), 'ERR-K')).toBe(true)
    expect(none(withQuestions({ kind: 'rating' }), 'ERR-K')).toBe(true)
  })
  it('ERR-2 empty question text', () => {
    expect(has(withQuestions({ text: ' ' }), 'ERR-2')).toBe(true)
    expect(none(withQuestions({}), 'ERR-2')).toBe(true)
  })
  it('ERR-3 fewer than 2 non-blank options', () => {
    expect(has(withQuestions({ kind: 'select-one', options: ['Only', ' '] }), 'ERR-3')).toBe(true)
    expect(none(withQuestions({ kind: 'select-one', options: ['A', 'B'] }), 'ERR-3')).toBe(true)
  })
  it('ERR-4 more than 20 options', () => {
    const many = Array.from({ length: 21 }, (_, i) => `Option ${i + 1}`)
    expect(has(withQuestions({ kind: 'select-multiple', options: many }), 'ERR-4')).toBe(true)
    expect(none(withQuestions({ kind: 'select-multiple', options: many.slice(0, 20) }), 'ERR-4')).toBe(true)
  })
  it('ERR-5 blank or duplicate options, naming them', () => {
    const f = allFindings(withQuestions({ kind: 'select-one', options: ['Price', 'Taste', 'price ', 'Cost', ' PRICE'] })).find((x) => x.rule === 'ERR-5')
    expect(f?.summary).toBe('Combine Options 1, 3 and 5.')
    expect(f?.headline).toContain('They read the same')
    expect(has(withQuestions({ kind: 'select-one', options: ['A', '', 'B'] }), 'ERR-5')).toBe(true)
    expect(none(withQuestions({ kind: 'select-one', options: ['A', 'B'] }), 'ERR-5')).toBe(true)
  })
  it('ERR-6 rating scale other than 3 or 5', () => {
    const rating = (max: number) => withQuestions({ kind: 'rating', rating: { max, lowLabel: 'Low', highLabel: 'High' } })
    expect(has(rating(7), 'ERR-6')).toBe(true)
    expect(none(rating(3), 'ERR-6') && none(rating(5), 'ERR-6')).toBe(true)
  })
  it('ERR-7 probes without Context for AI (AI-moderated open questions only)', () => {
    expect(has(withQuestions({ followUps: 2, aiContext: '' }), 'ERR-7')).toBe(true)
    expect(none(withQuestions({ followUps: 0, aiContext: '' }), 'ERR-7')).toBe(true)
    expect(none({ ...seedActivityFor('live-interview'), questions: [{ ...blankQuestion(), id: 'x', text: 'Tell me.', followUps: 3, aiContext: '' }] }, 'ERR-7')).toBe(true)
  })
  it('ERR-8 probe depth out of range or on a closed question, with a one-click fix', () => {
    const closed = allFindings(withQuestions({ kind: 'select-one', options: ['A', 'B'], followUps: 2 })).find((x) => x.rule === 'ERR-8')
    expect(closed?.suggestion).toMatchObject({ field: 'followUps', value: 0 })
    expect(has(withQuestions({ followUps: 9 }), 'ERR-8')).toBe(true)
    expect(has(withQuestions({ followUps: 6 }), 'ERR-8')).toBe(true)
    expect(none(withQuestions({ followUps: 5 }), 'ERR-8')).toBe(true)
    expect(none(withQuestions({ followUps: 3 }), 'ERR-8')).toBe(true)
    expect(none({ ...seedActivityFor('self-paced'), questions: [{ ...blankQuestion('select-one'), id: 'x', text: 'Pick one.', options: ['A', 'B'], followUps: 3 }] }, 'ERR-8')).toBe(true)
  })
  it('ERR-9 "Other, please specify" options', () => {
    for (const o of ['Other, please specify', 'Other (specify)', 'Other: ____', 'Please specify']) expect(has(withQuestions({ kind: 'select-one', options: ['A', o] }), 'ERR-9')).toBe(true)
    expect(none(withQuestions({ kind: 'select-one', options: ['A', 'Other'] }), 'ERR-9')).toBe(true)
  })
  it('ERR-15 refers to a question that does not exist', () => {
    const f = allFindings(withQuestions({ text: 'Why did you answer question 9 that way?' })).find((x) => x.rule === 'ERR-15')
    expect(f?.headline).toBe('‘question 9’ doesn’t point to another question in this study.')
    expect(none(withQuestions({}, { text: 'Why did you answer question 1 that way?' }), 'ERR-15')).toBe(true)
    expect(has(withQuestions({ text: 'Tell me about question 1.' }), 'ERR-15')).toBe(true)
  })
  it('ERR-16 also fires for a question that offers the same options as an earlier one', () => {
    const a = withQuestions(
      { kind: 'select-one', text: 'Which factor mattered most when you signed up?', options: ['Price', 'Recipe variety', 'Ingredient quality', 'Convenience'] },
      { kind: 'select-multiple', text: 'Which of the following matter most to you when choosing a meal kit?', options: ['Price', 'Recipe variety', 'Ingredient quality', 'Convenience', 'Brand reputation'] },
    )
    const f = allFindings(a).find((x) => x.rule === 'ERR-16')
    expect(f?.summary).toBe('Combine Questions 1 and 2.')
    expect(f?.headline).toBe('They offer the same options, so respondents may answer them differently and the data will conflict.')
    expect(f?.target).toBe('t1')
    const different = withQuestions(
      { kind: 'select-one', text: 'Which factor mattered most when you signed up?', options: ['Price', 'Recipe variety', 'Ingredient quality', 'Convenience'] },
      { kind: 'select-multiple', text: 'Which of the following keep you subscribed today?', options: ['Flexible skipping', 'Easy cancellation', 'Recipe customization', 'Reliable delivery'] },
    )
    expect(none(different, 'ERR-16')).toBe(true)
  })
  it('ERR-17 an open-ended question worded as pick-from-a-list', () => {
    const f = allFindings(withQuestions({ text: 'Which of the following best describes your primary role?' })).find((x) => x.rule === 'ERR-17')
    expect(f?.headline).toBe('‘Which of the following’ asks respondents to pick from options, but this question is open-ended and shows none.')
    expect(f?.fix).toBe('kind')
    expect(none(withQuestions({ kind: 'select-one', text: 'Which of the following best describes your role?', options: ['A', 'B'] }), 'ERR-17')).toBe(true)
    expect(none(withQuestions({ text: 'Tell me about your role.' }), 'ERR-17')).toBe(true)
  })
  it('has no check for a Context for AI that is too short: the editor cannot save one', () => {
    expect(allFindings(withQuestions({ aiContext: 'Understand why.' })).some((x) => x.rule === 'ERR-18')).toBe(false)
  })
  it('ERR-12 above 40 questions', () => {
    const forty = Array.from({ length: 40 }, () => ({}))
    expect(none(withQuestions(...forty), 'ERR-12')).toBe(true)
    const over = allFindings(withQuestions(...forty, {})).find((x) => x.rule === 'ERR-12')
    expect(over?.headline).toBe('This is question 41. The maximum is 40.')
  })
})

describe('content mistakes', () => {
  it('placeholder text and formatting slips are underlined in the text, not listed as messages', () => {
    expect(none(withQuestions({ text: 'How do you like [brand]?' }), 'CNT-2')).toBe(true)
    expect(rules({ ...seedActivity(), welcome: 'Hello XXX, welcome.' }).includes('CNT-2')).toBe(false)
    expect(none(withQuestions({ text: 'TELL ME ABOUT IT!!' }), 'CNT-7')).toBe(true)
  })
  it('CNT-6 scripted transitions (AI moderator only)', () => {
    expect(has(withQuestions({ text: 'Now let’s move on to pricing. What matters most?' }), 'CNT-6')).toBe(true)
    expect(none(withQuestions({ text: 'What matters most about pricing?' }), 'CNT-6')).toBe(true)
    expect(none({ ...seedActivityFor('self-paced'), questions: [{ ...blankQuestion(), id: 'x', text: 'Next, we’ll talk about price. What matters?' }] }, 'CNT-6')).toBe(true)
  })
})

describe('quality issues', () => {
  it('QLT-4 over 30 minutes at full probing (interview level)', () => {
    const many = Array.from({ length: 16 }, () => ({ followUps: 3 })) // 16 × (45 s + 75 s) = 32 min, plus 2 for the intro and outro
    const f = allFindings(withQuestions(...many)).find((x) => x.rule === 'QLT-4')
    expect(f?.target).toBe('interview')
    expect(f?.impact).toBe('high')
    expect(none(withQuestions({}), 'QLT-4')).toBe(true)
  })
  it('QLT-4 stays quiet up to 30 minutes, and there is no recommended number of questions', () => {
    const some = Array.from({ length: 14 }, () => ({ followUps: 3 })) // 14 × 120 s = 28 min, plus 2 = 30
    expect(none(withQuestions(...some), 'QLT-4')).toBe(true)
    expect(rules(withQuestions(...Array.from({ length: 30 }, () => ({ followUps: 0, kind: 'select-one' as const, options: ['A', 'B'] }))))).not.toContain('QLT-LEN')
  })
  it('ERR-19 a welcome screen over 2,000 characters or a goodbye over 800', () => {
    const base = withQuestions({})
    expect(none({ ...base, welcome: 'x'.repeat(2000), goodbye: 'x'.repeat(800) }, 'ERR-19')).toBe(true)
    const f = allFindings({ ...base, welcome: 'x'.repeat(2001) }).find((x) => x.rule === 'ERR-19')
    expect(f?.target).toBe('welcome')
    expect(f?.category).toBe('error')
    expect(f?.headline).toBe('The welcome screen is 2001 characters. The maximum is 2000.')
    expect(allFindings({ ...base, goodbye: 'x'.repeat(801) }).find((x) => x.rule === 'ERR-19')?.target).toBe('goodbye')
  })
  it('ERR-10 skip logic wording is a recommendation on the words (skip logic not available), quoting it, and never blocks', () => {
    const f = allFindings(withQuestions({ text: 'If you answered yes, why did you switch?' })).find((x) => x.rule === 'ERR-10')
    expect(f?.headline).toContain('‘If you answered’')
    expect(f).toMatchObject({ category: 'quality', severity: 'warning', inline: { text: 'If you answered' } })
    for (const t of ['If yes, tell me more.', 'Skip to question 5.', 'Go to Q7 now.']) expect(has(withQuestions({ text: t }), 'ERR-10')).toBe(true)
    expect(none(withQuestions({ text: 'Tell me about a time you switched.' }), 'ERR-10')).toBe(true)
  })
  it('QLT-AUD recommends writing the audience profile when it is empty, as a note on the audience field', () => {
    const empty = { ...seedActivity(), audienceSelection: undefined, audienceDescription: '  ' }
    const f = allFindings(empty).find((x) => x.rule === 'QLT-AUD')
    expect(f).toMatchObject({ target: 'audience', category: 'quality', fix: 'audience' })
    expect(evaluate(empty).byTarget.audience).toHaveLength(1)
    expect(none(seedActivity(), 'QLT-AUD')).toBe(true)
  })
  it('QLT-7 yes/no phrasing on a probed open-ended question', () => {
    expect(has(withQuestions({ text: 'Has there been a time you considered switching?' }), 'QLT-7')).toBe(true)
    expect(none(withQuestions({ text: 'Has there been a time you considered switching?', followUps: 0 }), 'QLT-7')).toBe(true)
    expect(none(withQuestions({ text: 'Tell me about a time you considered switching.' }), 'QLT-7')).toBe(true)
  })
  it('QLT-L1 two questions in one', () => {
    expect(has(withQuestions({ text: 'How satisfied are you with the price and the quality?' }), 'QLT-L1')).toBe(true)
    expect(has(withQuestions({ text: 'Did you enjoy it and what would you change?' }), 'QLT-L1')).toBe(true)
    expect(none(withQuestions({ text: 'How satisfied are you with the price?' }), 'QLT-L1')).toBe(true)
    expect(none(withQuestions({ text: 'Tell me about the pros and cons.' }), 'QLT-L1')).toBe(true)
  })
  it('QLT-L1 several questions, each with its own question mark', () => {
    expect(has(withQuestions({ text: 'Where did you go? Who went with you? What made you choose it?' }), 'QLT-L1')).toBe(true)
    expect(has(withQuestions({ text: 'Tell me about a trip you took. Where did you go? Why there?' }), 'QLT-L1')).toBe(true)
    expect(none(withQuestions({ text: 'Tell me about a trip you took. Where did you go?' }), 'QLT-L1')).toBe(true)
    expect(none(withQuestions({ text: 'What did you think when the ad asked “Why not?”' }), 'QLT-L1')).toBe(true)
  })
  it('QLT-L2 leading or loaded wording', () => {
    expect(has(withQuestions({ text: 'Wasn’t the delivery amazing?' }), 'QLT-L2')).toBe(true)
    expect(has(withQuestions({ text: 'Don’t you agree the recipes are good?' }), 'QLT-L2')).toBe(true)
    expect(none(withQuestions({ text: 'How did you find the delivery?' }), 'QLT-L2')).toBe(true)
  })
  it('QLT-L3 a select-multiple question with no None option', () => {
    const q = { kind: 'select-multiple' as const, text: 'Which of these do you use?' }
    expect(has(withQuestions({ ...q, options: ['A', 'B'] }), 'QLT-L3')).toBe(true)
    expect(none(withQuestions({ ...q, options: ['A', 'B', 'None of these'] }), 'QLT-L3')).toBe(true)
    expect(allFindings(withQuestions({ ...q, options: ['A', 'B'] })).find((f) => f.rule === 'QLT-L3')?.headline).not.toMatch(/other/i)
    expect(none(withQuestions({ ...q, kind: 'select-one', options: ['A', 'B'] }), 'QLT-L3')).toBe(true)
  })
  it('QLT-L4 a rating scale whose ends are not named', () => {
    expect(has(withQuestions({ kind: 'rating', rating: { max: 5, lowLabel: '', highLabel: 'Easy' } }), 'QLT-L4')).toBe(true)
    expect(none(withQuestions({ kind: 'rating', rating: { max: 5, lowLabel: 'Hard', highLabel: 'Easy' } }), 'QLT-L4')).toBe(true)
  })
  it('QLT-L7 a double negative', () => {
    expect(has(withQuestions({ text: 'Why were you not unhappy with the delivery?' }), 'QLT-L7')).toBe(true)
    expect(has(withQuestions({ text: 'Don’t you think the service never improved?' }), 'QLT-L7')).toBe(true)
    expect(none(withQuestions({ text: 'Why did you cancel your subscription?' }), 'QLT-L7')).toBe(true)
    expect(none(withQuestions({ text: 'What would you not change about the delivery?' }), 'QLT-L7')).toBe(true)
    expect(none(withQuestions({ text: 'How happy are you with the delivery?' }), 'QLT-L7')).toBe(true)
  })

  it('evaluates a bare study with no settings (the quality context’s default is one) without throwing', () => {
    expect(() => evaluate({ questions: [], goal: 'x', audienceDescription: 'x', method: 'ai-interview' } as never)).not.toThrow()
    expect(() => evaluate({ questions: [{ id: 'q', kind: 'open-end', text: 'A plain question about meal kits and how you use them every week?', options: [] }], goal: 'x', audienceDescription: 'x', method: 'ai-interview' } as never)).not.toThrow()
  })

  it('QLT-L8 a question that reads at a high grade level', () => {
    const hard = 'To what extent do you perceive the organoleptic characteristics of our commercially prepared ingredient assortments to be commensurate with your expectations?'
    expect(has(withQuestions({ text: hard }), 'QLT-L8')).toBe(true)
    expect(none(withQuestions({ text: 'How important is price when choosing a meal kit subscription?' }), 'QLT-L8')).toBe(true)
    expect(none(withQuestions({ text: 'Tell me about your role in choosing and managing your meal kit subscription.' }), 'QLT-L8')).toBe(true)
    // Too short to judge, and the formula is for English.
    expect(none(withQuestions({ text: 'Commensurate organoleptic characteristics?' }), 'QLT-L8')).toBe(true)
    expect(none({ ...withQuestions({ text: hard }), options: { ...withQuestions({ text: hard }).options, language: 'es-ES' } }, 'QLT-L8')).toBe(true)
  })

  it('QLT-L5 a vague time word with no timeframe', () => {
    expect(has(withQuestions({ text: 'Do you often use the app?' }), 'QLT-L5')).toBe(true)
    expect(none(withQuestions({ text: 'How often did you use the app in the last month?' }), 'QLT-L5')).toBe(true)
    expect(none(withQuestions({ text: 'Tell me about your last order.' }), 'QLT-L5')).toBe(true)
    expect(none(withQuestions({ text: 'How has how often you order meal kits changed since your first few deliveries, if at all?' }), 'QLT-L5')).toBe(true)
  })
  it('QLT-L6 an abbreviation that is not explained', () => {
    expect(has(withQuestions({ text: 'How do you use the CRM at work?' }), 'QLT-L6')).toBe(true)
    expect(none(withQuestions({ text: 'How do you use the customer relationship manager (CRM) at work?' }), 'QLT-L6')).toBe(true)
    expect(none(withQuestions({ text: 'How do you use AI at work?' }), 'QLT-L6')).toBe(true)
  })
  it('ERR-13 overlapping numeric options is an error', () => {
    const f = allFindings(withQuestions({ kind: 'select-one', options: ['18 to 25', '25-34', '35-44'] })).find((x) => x.rule === 'ERR-13')
    expect(f?.headline).toBe('Options 1 and 2 overlap at 25.')
    expect(none(withQuestions({ kind: 'select-one', options: ['18-24', '25-34', '35-44'] }), 'ERR-13')).toBe(true)
  })
  it('QLT-11 open-ended question 16 and beyond', () => {
    const open = Array.from({ length: 16 }, (_, i) => ({ text: `Tell me about topic number ${i} in your own words`, followUps: 0 }))
    const f = allFindings(withQuestions(...open)).filter((x) => x.rule === 'QLT-11')
    expect(f).toHaveLength(1)
    expect(f[0].headline).toBe('Keep open-ended questions to 15 or fewer; this is number 16.')
  })
  it('ERR-14 refers to an earlier answer is an error', () => {
    expect(has(withQuestions({ text: 'You mentioned price earlier. Why does it matter?' }), 'ERR-14')).toBe(true)
    expect(none(withQuestions({ text: 'Why does price matter to you?' }), 'ERR-14')).toBe(true)
  })
  it('ERR-16 repeats an earlier question (the same words), and never blocks launch', () => {
    const f = allFindings(withQuestions({ text: 'How satisfied are you with the delivery of your meal kit?' }, { text: 'How satisfied are you with the delivery of your meal kit box?' })).find((x) => x.rule === 'ERR-16')
    expect(f?.category).toBe('quality')
    // A recommendation (the neutral card), not a warning.
    expect(f?.impact).toBe('low')
    expect(f?.severity).toBe('advisory')
    expect(evaluate(withQuestions({ text: 'How satisfied are you with the delivery of your meal kit?' }, { text: 'How satisfied are you with the delivery of your meal kit box?' })).errors).toBe(0)
    expect(f?.headline).toBe('They read almost the same, so respondents may answer them differently and the data will conflict.')
    expect(none(withQuestions({ text: 'How satisfied are you with the delivery?' }, { text: 'What made you subscribe in the first place?' }), 'ERR-16')).toBe(true)
  })
  it('QLT-LONG over 200 characters where nothing reads the question aloud (not in an AI interview)', () => {
    const long = 'Thinking about everything you have ever received from us, including the boxes, the recipe cards, the packaging, the delivery windows, the app, the emails and the support team, tell me what you remember.'
    expect(long.length).toBeGreaterThan(200)
    const self = { ...seedActivityFor('self-paced'), questions: [{ ...blankQuestion(), id: 'x', text: long }] }
    const f = allFindings(self).find((x) => x.rule === 'QLT-LONG')
    expect(f?.headline).toBe('Avoid anything longer than 200 characters: long questions cause cognitive fatigue, so respondents speed through or abandon the survey.')
    expect(none(self, 'QLT-14')).toBe(true)
    expect(none(withQuestions({ text: long }), 'QLT-LONG')).toBe(true)
    expect(none({ ...self, questions: [{ ...self.questions[0], text: long.slice(0, 200) }] }, 'QLT-LONG')).toBe(true)
  })
  it('QLT-14 over 35 words, only where questions are read aloud', () => {
    const long = Array.from({ length: 40 }, (_, i) => `word${i}`).join(' ')
    expect(has(withQuestions({ text: long }), 'QLT-14')).toBe(true)
    expect(none({ ...seedActivityFor('self-paced'), questions: [{ ...blankQuestion(), id: 'x', text: long }] }, 'QLT-14')).toBe(true)
  })
  it('QLT-AI carries the AI review note and its suggestion', () => {
    const f = allFindings(withQuestions({ qualityNote: 'Leading wording.', qualitySuggestion: 'How do you feel about it?' })).find((x) => x.rule === 'QLT-AI')
    expect(f?.suggestion).toMatchObject({ field: 'text', value: 'How do you feel about it?' })
  })
  it('the AI review does not judge a question the AI wrote until someone edits it (Tamy, 2026-11-12)', () => {
    const note = { qualityNote: 'Use plainer words.', qualitySuggestion: 'What did you like?' }
    expect(none(withQuestions({ ...note, inferred: ['text'] }), 'QLT-AI')).toBe(true)
    // Edited: the text is the researcher's now, and the note stands.
    expect(has(withQuestions({ ...note, inferred: ['kind'] }), 'QLT-AI')).toBe(true)
    // The built-in checks still read it.
    expect(has(withQuestions({ text: 'Do you often use the app?', inferred: ['text'] }), 'QLT-L5')).toBe(true)
  })
  it('QLT-AI does not stand once the text has taken its wording (Tamy, 2026-11-12)', () => {
    const text = 'How has how often you order meal kits changed since your first few deliveries, if at all?'
    expect(none(withQuestions({ text, qualityNote: 'Use conversational words.', qualitySuggestion: text, qualityQuote: 'the pace of your meal kit orders', qualityReplacement: 'how often you order meal kits' }), 'QLT-AI')).toBe(true)
    expect(none(withQuestions({ text, qualityNote: 'Use conversational words.', qualityQuote: 'the pace of your meal kit orders', qualityReplacement: 'how often you order meal kits' }), 'QLT-AI')).toBe(true)
  })
})

describe('the samples', () => {
  it('give every question its own id (React keys and selection depend on it)', () => {
    for (const a of seedActivities()) expect(new Set(a.questions.map((q) => q.id)).size, a.name).toBe(a.questions.length)
  })
})

describe('the sample with deliberate issues', () => {
  it('shows errors, content mistakes and quality issues, and a low score', () => {
    const report = evaluate(issuesSeedActivity())
    // Only ERR-7 is an error since 2026-11-16; the others are still found, as warnings.
    expect(report.errors).toBeGreaterThanOrEqual(1)
    const rules = new Set(report.findings.map((f) => f.rule))
    for (const r of ['ERR-2', 'ERR-5', 'ERR-7', 'ERR-9', 'ERR-10', 'CNT-6', 'QLT-4', 'QLT-7', 'ERR-13', 'ERR-14', 'ERR-16', 'ERR-17', 'QLT-WEL', 'QLT-14']) expect(rules.has(r)).toBe(true)
    expect(report.band).toBe('low')
  })
})

describe('the quality score', () => {
  it('starts at 100 and deducts by impact', () => {
    expect(evaluate(withQuestions({})).score).toBe(100)
    const high = withQuestions({ text: 'Has there been a time you considered switching?' }) // QLT-7 medium
    expect(evaluate(high).score).toBe(100 - DEDUCTION.medium)
  })
  it('deducts at most 20 points for one question', () => {
    const text = `Do you mean it? Now let’s move on to talk about ${'word '.repeat(30)}`
    const a = withQuestions({ text, followUps: 2, qualityNote: 'Replace the vague wording with something concrete.', scopeNote: 'Reword or remove it: it seems out of scope.', contextNote: 'Name what to listen for.' })
    const report = evaluate(a)
    const open = report.findings.filter((f) => f.target === 't0' && f.category !== 'error')
    expect(open.reduce((n, f) => n + DEDUCTION[f.impact], 0)).toBeGreaterThan(MAX_DEDUCTION_PER_TARGET)
    expect(report.score).toBe(100 - MAX_DEDUCTION_PER_TARGET)
  })
  it('deducts for an open error as well as for the issues on the same question', () => {
    const a = withQuestions({ text: 'Has there been a time you considered switching?', followUps: 2, aiContext: '' }) // ERR-7 (10) + QLT-7 (5)
    expect(evaluate(a).score).toBe(100 - ERROR_DEDUCTION - DEDUCTION.medium)
    expect(evaluate(a).errors).toBe(1)
    expect(evaluate(a).canLaunch).toBe(false)
  })
  it('puts the band edges at 85 and 60 with the spec messages', () => {
    expect([bandOf(100), bandOf(85), bandOf(84), bandOf(60), bandOf(59), bandOf(0)]).toEqual(['high', 'high', 'medium', 'medium', 'low', 'low'])
    expect(BAND_MESSAGES.high).toBe('Ready to launch. Review the remaining suggestions if you have time.')
  })
  it('counts issues by impact and ranks errors first', () => {
    const report = evaluate(withQuestions({ text: 'Has it been long?', followUps: 2 }, { text: '' }))
    expect(report.byImpact.medium).toBe(1)
    expect(report.findings[0].category).toBe('error')
    // An empty question shows nothing on its card and does not hold launch (Tamy, 2026-11-16).
    expect(report.byTarget.t1).toBeUndefined()
    expect(report.canLaunch).toBe(true)
    expect(worstOf(report.byTarget.t0)).toBe('medium')
    expect(worstOf(undefined)).toBeNull()
  })
})

describe('dismissing', () => {
  const quality = withQuestions({ text: 'Has there been a time you considered switching?' })
  const key = (a: Activity) => allFindings(a).find((f) => f.rule === 'QLT-7')!.key

  it('removes a quality issue from the report and the score until the text changes', () => {
    const dismissed = activityReducer({ activity: quality, past: [] }, { type: 'DISMISS_FINDING', key: key(quality) }).activity
    expect(evaluate(dismissed).findings.some((f) => f.rule === 'QLT-7')).toBe(false)
    expect(evaluate(dismissed).score).toBe(100)
    const edited = { ...dismissed, questions: [{ ...dismissed.questions[0], text: 'Has there been a moment you thought about switching?' }] }
    expect(evaluate(edited).findings.some((f) => f.rule === 'QLT-7')).toBe(true)
  })
  it('never dismisses an error, and drops keys that no longer match anything', () => {
    // The one error: probes with no Context for AI.
    const broken = withQuestions({ text: 'Tell me about the last time you visited the store.', followUps: 2, aiContext: '' })
    const errKey = allFindings(broken).find((f) => f.rule === 'ERR-7')!.key
    expect(activityReducer({ activity: broken, past: [] }, { type: 'DISMISS_FINDING', key: errKey }).activity.dismissed).toBeUndefined()
    const once = activityReducer({ activity: quality, past: [] }, { type: 'DISMISS_FINDING', key: key(quality) }).activity
    const fixed = { ...once, questions: [{ ...once.questions[0], text: 'Tell me about it.' }] }
    const again = activityReducer({ activity: fixed, past: [] }, { type: 'DISMISS_FINDING', key: 'QLT-7|t0|nope' }).activity
    expect(again).toBe(fixed)
  })
  it('restores a dismissed issue', () => {
    const once = activityReducer({ activity: quality, past: [] }, { type: 'DISMISS_FINDING', key: key(quality) }).activity
    const back = activityReducer({ activity: once, past: [] }, { type: 'RESTORE_FINDING', key: key(quality) }).activity
    expect(evaluate(back).findings.some((f) => f.rule === 'QLT-7')).toBe(true)
  })
})

describe('messages', () => {
  it('keep every headline under 20 words and name the text at fault in quotes where there is one', () => {
    const noisy = withQuestions(
      { text: 'If yes, tell me about [brand]  now!!' },
      { kind: 'select-one', options: ['Price', 'price', '', 'Other, please specify', '18-25', '25-34'], followUps: 2 },
      { kind: 'rating', rating: { max: 7, lowLabel: 'a', highLabel: 'b' } },
      { text: 'Has it been good? You mentioned it earlier, and also Now let’s move on to the next thing which is about something else entirely.', aiContext: '' },
    )
    const all = allFindings({ ...noisy, goal: '', welcome: 'Hi [name]', goodbye: 'BYE FOR NOW FRIENDS' })
    expect(all.length).toBeGreaterThan(10)
    // The welcome basics message lists what is missing, so it is longer; its first sentence is the short summary.
    for (const f of all.filter((x) => x.rule !== 'QLT-WEL')) expect(f.headline.split(/\s+/).length, f.headline).toBeLessThan(20)
  })
})

describe('the welcome message basics', () => {
  const base = seedActivity()
  const withWelcome = (welcome: string, over: Partial<Activity> = {}): Activity => ({ ...base, welcomeTitle: 'Welcome', welcome, ...over })
  const missing = (a: Activity) => missingWelcomeItems(a).map((m) => m.id)

  it('asks an AI interview for what it is about, the time, privacy, that it is voluntary, the AI and the recording', () => {
    expect(missing(withWelcome('Thanks for joining the study!'))).toEqual(['topic', 'time', 'confidentiality', 'voluntary', 'recording', 'structure', 'ai', 'aloud'])
    expect(missing(base)).toEqual([])
  })
  it('only asks for what applies to the method (no AI or recording for a self-paced study)', () => {
    const self = seedActivityFor('self-paced')
    expect(missingWelcomeItems({ ...self, welcome: 'Hi there, thanks for joining.' }).map((m) => m.id)).toEqual(['topic', 'time', 'confidentiality', 'voluntary'])
  })
  it('ERR-20 blocks a welcome without the instructions respondents must follow, and Apply adds them as bullets', () => {
    const a = withWelcome('Thanks for joining the study!')
    const f = evaluate(a).findings.find((x) => x.rule === 'ERR-20')
    expect(f).toMatchObject({ severity: 'blocking', target: 'welcome', headline: 'Add to the welcome: a quiet, private place, not while driving, microphone and camera, a stable connection.' })
    expect(f?.suggestion?.value).toBe(
      "Thanks for joining the study!\n\nBefore you start:\n• Find a quiet, private place where you can talk freely.\n• Don't take part while driving.\n• Allow your microphone and camera when your browser asks.\n• Use a stable internet connection.",
    )
    // A list the researcher started gets the missing bullets after its last one.
    const started = withWelcome('Hi!\n\nBefore you start:\n- Find a quiet place.\n- Use a stable connection.\n\nThanks!')
    expect(evaluate(started).findings.find((x) => x.rule === 'ERR-20')?.suggestion?.value).toBe(
      "Hi!\n\nBefore you start:\n- Find a quiet place.\n- Use a stable connection.\n• Don't take part while driving.\n• Allow your microphone and camera when your browser asks.\n\nThanks!",
    )
    // Audio only asks for the microphone; a self-paced study only for not driving.
    expect(missingWelcomeInstructions(withWelcome('Find a quiet place. Do not drive. Allow your microphone. Use a good connection.', { options: { ...base.options, recordVideo: false } }))).toEqual([])
    expect(missingWelcomeInstructions({ ...seedActivityFor('self-paced'), welcome: 'Hi there.' }).map((m) => m.id)).toEqual(['driving'])
    // An empty welcome gives none of them.
    expect(evaluate(withWelcome('')).findings.some((x) => x.rule === 'ERR-20')).toBe(true)
    expect(evaluate(base).findings.some((x) => x.rule === 'ERR-20')).toBe(false)
  })
  it('QLT-WEL lists what is missing, is medium from three missing and offers the AI rewrite when it is for this text', () => {
    const a = withWelcome('Thanks for joining the study!')
    const f = evaluate(a).findings.find((x) => x.rule === 'QLT-WEL')
    expect(f).toMatchObject({ impact: 'medium', target: 'welcome', part: 'body', summary: 'Add the basics respondents expect before they start.' })
    expect(f?.headline).toBe('Tell them what the study is about, how long it takes, how answers are kept private and used, that taking part is voluntary, that the session is recorded, how the interview is structured, that an AI moderator runs it and that they answer out loud and may get follow-up questions.')
    expect(f?.detail).toBeUndefined()
    expect(f?.suggestion).toBeUndefined()
    const reviewed: Activity = { ...a, messageReview: { key: messagesKey(a), welcome: { note: 'Added the basics.', suggestion: 'Thanks for joining! In about 10 minutes an AI moderator will ask about meal kits…' } } }
    const withRewrite = evaluate(reviewed).findings.filter((x) => x.rule === 'QLT-AI' && x.target === 'welcome' && x.part === 'body')
    expect(withRewrite).toHaveLength(0)
    expect(evaluate(reviewed).findings.find((x) => x.rule === 'QLT-WEL')?.suggestion).toMatchObject({ field: 'welcome' })
    expect(evaluate(withWelcome(base.welcome)).findings.some((x) => x.rule === 'QLT-WEL')).toBe(false)
    expect(evaluate(withWelcome('')).findings.some((x) => x.rule === 'QLT-WEL')).toBe(false)
  })
})

describe('severity: Blocking, Warning, Advisory', () => {
  it('maps an error to Blocking, high and medium impact to Warning and low impact to Advisory', () => {
    const f = allFindings(withQuestions({ text: '' }, { text: 'Why did you answer question 9 that way?' }))
    expect(f.find((x) => x.rule === 'ERR-2')?.severity).toBe('warning')
    const issues = allFindings(issuesSeedActivity())
    for (const x of issues) {
      if (x.category === 'error') expect(x.severity).toBe(x.rule === 'ERR-7' || x.rule === 'ERR-20' ? 'blocking' : 'warning')
      else expect(x.severity).toBe(x.impact === 'high' || x.impact === 'medium' ? 'warning' : 'advisory')
    }
    expect(issues.some((x) => x.severity === 'warning')).toBe(true)
    expect(issues.some((x) => x.severity === 'advisory')).toBe(true)
  })
  it('counts each severity in the report, and only Blocking findings stop launch', () => {
    const report = evaluate(issuesSeedActivity())
    expect(report.errors).toBe(report.bySeverity.blocking)
    expect(report.canLaunch).toBe(false)
    const warned = evaluate(withQuestions({ text: 'Has there been a point where you considered switching to a competitor?', followUps: 2, aiContext: 'Learn what made them consider switching; probe when the answer is vague.' }))
    expect(warned.bySeverity.warning).toBeGreaterThan(0)
    expect(warned.canLaunch).toBe(true)
  })
  it('lists Blocking findings first', () => {
    const f = allFindings(issuesSeedActivity())
    const lastBlocking = f.map((x) => x.severity).lastIndexOf('blocking')
    expect(f.slice(0, lastBlocking + 1).every((x) => x.severity === 'blocking')).toBe(true)
  })
  it('every error but missing Context for AI is a Warning, as written or not', () => {
    const wording = { text: 'Why did you answer question 9 that way?' }
    const review = withQuestions(wording, { text: '' })
    expect(allFindings(review).find((x) => x.rule === 'ERR-15')?.severity).toBe('warning')
    const asWritten = { ...review, handling: 'as-written' as const }
    const f15 = allFindings(asWritten).find((x) => x.rule === 'ERR-15')
    expect(f15?.severity).toBe('warning')
    expect(f15?.category).toBe('error')
    expect(allFindings(asWritten).find((x) => x.rule === 'ERR-2')?.severity).toBe('warning')
    // A wording error never blocks launch now, as written or not; only ERR-7 does.
    const onlyWording = { ...withQuestions(wording), handling: 'as-written' as const }
    expect(evaluate(onlyWording).canLaunch).toBe(true)
    expect(evaluate({ ...onlyWording, handling: 'review' }).canLaunch).toBe(true)
  })
  it('the intake sets handling from its mode: Manual is as-written, Auto is review', () => {
    const proposal: Proposal = { name: 'N', goal: 'Understand why people stay.', audience: 'Subscribers.', questions: [{ text: 'Why did you stay?', kind: 'open-end', label: 'Why', context: 'c' }], settings: {} } as unknown as Proposal
    expect(buildActivity(proposal, 'ai-interview', 'P', undefined, 'as-written').handling).toBe('as-written')
    expect(buildActivity(proposal, 'ai-interview', 'P', undefined, 'review').handling).toBe('review')
  })
  it('a Warning exempted by as-written can be dismissed; a Blocking finding cannot', () => {
    const a = { ...withQuestions({ text: 'Why did you answer question 9 that way?' }), handling: 'as-written' as const }
    const f = allFindings(a).find((x) => x.rule === 'ERR-15')!
    const dismissed = activityReducer({ activity: a, past: [] }, { type: 'DISMISS_FINDING', key: f.key }).activity
    expect(dismissed.dismissed).toContain(f.key)
    expect(evaluate(dismissed).findings.some((x) => x.rule === 'ERR-15')).toBe(false)
  })
})

describe('findings about the size of the study', () => {
  const rulesOf = (a: Activity) => activityFindings(evaluate(a).findings).map((f) => f.rule)
  it('lists the completion time finding, which sits on the interview and on no card', () => {
    const long = withQuestions(...Array.from({ length: 16 }, () => ({ followUps: 3 })))
    expect(rulesOf(long)).toContain('QLT-4')
    expect(activityFindings(evaluate(long).findings).find((f) => f.rule === 'QLT-4')?.target).toBe('interview')
    expect(rulesOf(withQuestions({}))).toEqual([])
  })
  it('lists too many open-ended questions once, though each question past 15 has the finding', () => {
    const many = withQuestions(...Array.from({ length: 18 }, () => ({ followUps: 0 })))
    expect(evaluate(many).findings.filter((f) => f.rule === 'QLT-11')).toHaveLength(3)
    expect(activityFindings(evaluate(many).findings).filter((f) => f.rule === 'QLT-11')).toHaveLength(1)
  })
  it('lists the question limit once, and leaves other findings out', () => {
    const over = withQuestions(...Array.from({ length: 42 }, () => ({ followUps: 0, kind: 'select-one' as const, options: ['A', 'B'] })))
    expect(rulesOf(over).filter((r) => r === 'ERR-12')).toHaveLength(1)
    expect(activityFindings(evaluate(issuesSeedActivity()).findings).every((f) => ['QLT-4', 'QLT-11', 'ERR-12'].includes(f.rule))).toBe(true)
  })
  it('drops a finding once the researcher dismisses it', () => {
    const long = withQuestions(...Array.from({ length: 16 }, () => ({ followUps: 3 })))
    const key = activityFindings(evaluate(long).findings).find((f) => f.rule === 'QLT-4')!.key
    const dismissed = activityReducer({ activity: long, past: [] }, { type: 'DISMISS_FINDING', key }).activity
    expect(rulesOf(dismissed)).not.toContain('QLT-4')
  })
})

