import { beforeEach, describe, expect, it, vi } from 'vitest'
import { askJson } from '../ai/askJson'
import { reviewActivity, unaddressedObjectives } from '../ai/review'
import { rejectGoalRewrite } from '../ai/brief'
import { fixByRules, fixWithAI, shortenByRules } from '../ai/fix'
import { planShorten } from '../shorten'
import { coverageKey } from '../ai/wording'
import { isDemographic } from '../quality/demographics'
import { blankQuestion, seedActivity } from '../data/seed'
import { allFindings } from '../quality/evaluate'
import { RECOMMENDED_MAX_MINUTES, estimateMinutes } from '../methods'
import type { Activity } from '../types'

vi.mock('../ai/askJson', () => ({ askJson: vi.fn() }))

const study = (): Activity => ({
  ...seedActivity(),
  learningObjectives: [
    { id: 'o1', text: 'Understand why subscribers stay.' },
    { id: 'o2', text: 'Learn more about delivery.' },
  ],
  questions: [{ ...blankQuestion('open-end'), id: 'a', text: 'Why do you stay subscribed to the meal kit?', objectiveId: 'o1' }],
})

beforeEach(() => vi.mocked(askJson).mockReset())

describe('question recommendations are rooted in the learning objectives not addressed yet', () => {
  it('lists the objectives no question is linked to, or those the AI found uncovered while its reading stands', () => {
    const a = study()
    expect(unaddressedObjectives(a).map((o) => o.id)).toEqual(['o2'])
    const reviewed = { ...a, coverageReview: { key: coverageKey(a), gaps: [{ objectiveId: 'o1', note: 'n' }] } }
    expect(unaddressedObjectives(reviewed).map((o) => o.id)).toEqual(['o1'])
  })

  it('keeps one clean question for each such objective, with its note, and drops the rest', async () => {
    vi.mocked(askJson).mockResolvedValue({
      issues: [],
      recommendations: [
        { objective: 2, note: 'The objective ‘Learn more about delivery’ is not addressed yet; this question connects to it directly.', text: 'How  does delivery  shape your satisfaction ?', kind: 'open-end', label: 'Delivery' },
        { objective: 1, text: 'A question for an objective that already has one?', kind: 'open-end' },
        { objective: 2, text: 'A second one for the same objective?', kind: 'open-end' },
        { text: 'A question rooted in no objective?', kind: 'open-end' },
      ],
    })
    const { recommendations } = await reviewActivity(study())
    expect(recommendations).toHaveLength(1)
    expect(recommendations[0]).toMatchObject({ text: 'How does delivery shape your satisfaction?', objectiveId: 'o2' })
    expect(recommendations[0].note).toContain('not addressed yet')
  })
})

describe('the AI notes on how a learning objective is written', () => {
  const reviewed = (): Activity => {
    const a = study()
    return { ...a, coverageReview: { key: coverageKey(a), gaps: [], wording: [{ objectiveId: 'o2', note: 'Name what to learn about delivery, not just that you want to learn more.', suggestion: 'Identify how delivery speed and condition shape satisfaction.' }] } }
  }

  it('is a note on the objectives with the rewritten objective as its suggestion', () => {
    const f = allFindings(reviewed()).find((x) => x.rule === 'QLT-OBJWORD')!
    expect(f).toMatchObject({ target: 'objectives', related: 'o2', suggestion: { field: 'objective', value: 'Identify how delivery speed and condition shape satisfaction.' } })
  })

  it('is applied in place, keeping the links', async () => {
    const a = reviewed()
    const f = allFindings(a).find((x) => x.rule === 'QLT-OBJWORD')!
    expect(fixByRules(a, [f])).toBeNull()
    const fix = await fixWithAI(a, [f])
    expect(fix).toEqual({ kind: 'objectives', objectives: ['Understand why subscribers stay.', 'Identify how delivery speed and condition shape satisfaction.'], links: [1] })
    expect(askJson).not.toHaveBeenCalled()
  })
})

describe('a rewrite of the research goal meets the builder’s requirements', () => {
  it('is 150 to 500 characters and passes the checklist’s own patterns', () => {
    const ok = 'Understand why returning customers abandon an online grocery order and which steps of ordering make it hard to finish, so the team can fix the biggest obstacles first and keep more customers ordering with us.'
    expect(rejectGoalRewrite(ok)).toBeNull()
    expect(rejectGoalRewrite('Understand why.')).toContain('characters')
    expect(rejectGoalRewrite(`Prove that customers love us, because ${'we want to be sure '.repeat(8)}`)).toContain('G')
  })
})

describe('a chat review note lands on the question it is about', () => {
  const three = (): Activity => ({
    ...seedActivity(),
    questions: [
      { ...blankQuestion('open-end'), id: 'a', text: '' },
      { ...blankQuestion('select-one'), id: 'b', text: 'Which meal kit do you prefer?', options: ['Ours', 'A competitor'] },
      { ...blankQuestion('open-end'), id: 'c', text: 'What is the main reason you subscribed?' },
    ],
  })

  it('moves a note whose number is off by one to the question whose words the AI echoed, and drops one that matches none', async () => {
    vi.mocked(askJson).mockResolvedValue({
      issues: [
        // Counted from 0: the number says the blank question, the words say question 2.
        { number: 1, question: 'Which meal kit do you', note: 'Replace “Ours” with the brand name.', quote: 'Ours' },
        // Echo of a question that does not exist.
        { number: 3, question: 'How old are you', note: 'Make the ranges distinct.' },
        // No echo and no quote: cannot be checked.
        { number: 3, note: 'Say more.' },
      ],
      recommendations: [],
    })
    const { issues } = await reviewActivity(three())
    expect(issues.map((i) => i.number)).toEqual([2])
  })

  it('keeps a note whose number and words agree', async () => {
    vi.mocked(askJson).mockResolvedValue({ issues: [{ number: 3, question: 'What is the main reason', note: 'Name the service.' }], recommendations: [] })
    expect((await reviewActivity(three())).issues.map((i) => i.number)).toEqual([3])
  })
})

describe('a question that serves no objective is recommended for removal', () => {
  const unscoped = (): Activity => {
    const a = study()
    const questions = [...a.questions, { ...blankQuestion('open-end'), id: 'f', text: 'What is your favourite football team, and why do you support them?' }]
    const withQuestions = { ...a, questions }
    return { ...withQuestions, coverageReview: { key: coverageKey(withQuestions), gaps: [], assignments: [{ questionId: 'f', objectiveId: null, note: 'None of the learning objectives is about football.' }] } }
  }

  it('says the question is not linked to a learning objective, with the AI’s short reason, only while it is unlinked', () => {
    const a = unscoped()
    const f = allFindings(a).find((x) => x.rule === 'QLT-5')!
    expect(f).toMatchObject({ target: 'f', summary: 'Not linked to a learning objective.', headline: 'None of the learning objectives is about football. Link it to the objective it serves, or remove it.' })
    const linked = { ...a, questions: a.questions.map((q) => (q.id === 'f' ? { ...q, objectiveId: 'o1' } : q)) }
    expect(allFindings(linked).some((x) => x.rule === 'QLT-5')).toBe(false)
  })

  it('removes the question when applied, with no AI call', async () => {
    const a = unscoped()
    const f = allFindings(a).find((x) => x.rule === 'QLT-5')!
    expect(await fixWithAI(a, [f])).toEqual({ kind: 'remove-question', questionId: 'f' })
    expect(askJson).not.toHaveBeenCalled()
  })
})

describe('a question with no text', () => {
  it('has only its own error, and removing is what its button does', async () => {
    const a = study()
    const blank = { ...a, questions: [...a.questions, { ...blankQuestion('open-end'), id: 'e', text: '' }] }
    const reviewed = { ...blank, coverageReview: { key: coverageKey(blank), gaps: [], assignments: [{ questionId: 'e', objectiveId: null, note: 'None of the learning objectives is about this.' }] } }
    const found = allFindings(reviewed).filter((f) => f.target === 'e')
    expect(found.some((f) => f.rule === 'QLT-5')).toBe(false)
    const empty = found.find((f) => f.rule === 'ERR-2')!
    expect(await fixWithAI(reviewed, [empty])).toEqual({ kind: 'remove-question', questionId: 'e' })
  })
})

describe('an empty question hides the notes about its Context for AI', () => {
  it('shows only its own error until it has text', () => {
    const a = study()
    const blank = { ...a, questions: [{ ...blankQuestion('open-end'), id: 'e', text: '', followUps: 2, aiContext: '' }] }
    const rules = allFindings(blank).filter((f) => f.target === 'e').map((f) => f.rule)
    expect(rules).toContain('ERR-2')
    expect(rules).not.toContain('ERR-7')
    const written = { ...blank, questions: [{ ...blank.questions[0], text: 'What made you start ordering meal kits?' }] }
    expect(allFindings(written).some((f) => f.rule === 'ERR-7')).toBe(true)
  })
})

describe('standard demographic questions are always in scope', () => {
  it('recognises the usual ones and not a study question', () => {
    for (const t of ['What is your age group?', 'How old are you?', 'What is your gender?', 'What is your annual household income?', 'What is the highest level of education you have completed?', 'Which country do you live in?']) expect(isDemographic(t)).toBe(true)
    for (const t of ['What made you start ordering meal kits?', 'What is your favourite football team?']) expect(isDemographic(t)).toBe(false)
  })

  it('are not called out of scope even when the AI or an old note says so', () => {
    const a = study()
    const demo = { ...blankQuestion('select-one'), id: 'd', text: 'What is your age group?', options: ['18 to 34', '35 to 54', '55 and over'], scopeNote: 'Not related to the learning objectives.' }
    const withDemo = { ...a, questions: [...a.questions, demo] }
    const reviewed = { ...withDemo, coverageReview: { key: coverageKey(withDemo), gaps: [], assignments: [{ questionId: 'd', objectiveId: null, note: 'None of the objectives is about age.' }] } }
    expect(allFindings(reviewed).some((f) => f.rule === 'QLT-5' && f.target === 'd')).toBe(false)
  })

  it('a blank question and a blank option say they are blank', () => {
    const a = study()
    const blank = { ...a, questions: [{ ...blankQuestion('select-one'), id: 'b', text: '', options: ['A', ''] }] }
    const summaries = allFindings(blank).filter((f) => f.target === 'b').map((f) => f.summary)
    expect(summaries).toContain('Question is blank.')
    expect(summaries).toContain('Option is blank.')
  })
})

describe('an interview that is too long is shortened by lowering probe depth', () => {
  const long = (): Activity => ({
    ...seedActivity(),
    method: 'ai-interview',
    questions: Array.from({ length: 16 }, (_, i) => ({ ...blankQuestion('open-end'), id: `q${i}`, text: `Tell me about topic number ${i + 1} in your own words, please.`, followUps: 3 })),
  })

  it('lowers the last questions first, never removes one, and stops once the interview fits', () => {
    const a = long()
    expect(estimateMinutes(a)).toBeGreaterThan(RECOMMENDED_MAX_MINUTES)
    const changes = shortenByRules(a)
    expect(changes.length).toBeGreaterThan(0)
    expect(changes[0].questionId).not.toBe('q0')
    expect(changes.every((c) => c.followUps < 3 && c.followUps >= 0)).toBe(true)
    const after = { ...a, questions: a.questions.map((q) => ({ ...q, followUps: changes.find((c) => c.questionId === q.id)?.followUps ?? q.followUps })) }
    expect(estimateMinutes(after)).toBeLessThanOrEqual(RECOMMENDED_MAX_MINUTES)
  })

  it('asks the AI which questions to probe less, and the rules lower the last ones until it fits; with no model the rules alone', async () => {
    const a = long()
    const note = allFindings(a).find((f) => f.rule === 'QLT-4')!
    vi.mocked(askJson).mockResolvedValueOnce({ changes: [{ number: 1, followUps: 0 }, { number: 99, followUps: 0 }] })
    const fix = await fixWithAI(a, [note])
    expect(askJson).toHaveBeenCalledTimes(1)
    expect(fix).toMatchObject({ kind: 'shorten-interview' })
    expect((fix as { changes: { questionId: string; followUps: number }[] }).changes).toContainEqual({ questionId: 'q0', followUps: 0 })
    vi.mocked(askJson).mockRejectedValueOnce(new Error('daily_limit'))
    expect(await fixWithAI(a, [note])).toMatchObject({ kind: 'shorten-interview' })
  })
})

describe('Shorten the interview is by rules: remove, combine, and only then lower the probes', () => {
  const q2 = (id: string, text: string, over: Partial<ReturnType<typeof blankQuestion>> = {}) => ({ ...blankQuestion('open-end'), id, text, followUps: 1, aiContext: 'Learn what they say; probe when the answer is vague.', ...over })
  const study2 = (): Activity => ({
    ...seedActivity(),
    method: 'ai-interview',
    learningObjectives: [{ id: 'o1', text: 'Understand why subscribers stay.' }],
    questions: [
      q2('a', 'What is the main reason you subscribed to the meal kit service?'),
      q2('b', 'What is the main reason you subscribed to the meal kit service please?'),
      q2('c', ''),
      q2('d', 'What is your favourite football team, and why do you support them?'),
    ],
  })

  it('removes blank and out-of-scope questions and combines a duplicate into the earlier question', () => {
    const a = study2()
    const withScope = { ...a, coverageReview: { key: coverageKey(a), gaps: [], assignments: [{ questionId: 'd', objectiveId: null, note: 'None of the learning objectives is about football.' }] } }
    const plan = planShorten(withScope, allFindings(withScope))
    expect(plan.remove.sort()).toEqual(['c', 'd'])
    expect(plan.merges).toEqual([{ keepId: 'a', removeId: 'b', text: undefined, options: undefined }])
    expect(plan.lowerProbes).toBe(false)
  })

  it('takes the combined wording the AI wrote for an overlap and the union of the options of choice questions', () => {
    const base2 = study2()
    const first = { ...blankQuestion('select-one'), id: 'x', text: 'What is the main reason you subscribed to the service?', options: ['Price', 'Taste'] }
    const second = { ...blankQuestion('select-one'), id: 'y', text: 'Which of these matter most to you when choosing a service?', options: ['Cost', 'Taste', 'Speed'], repeatOf: { id: 'x', key: '', note: 'both ask what drives the decision', combined: 'What matters most to you when choosing a meal kit?' } }
    const a = { ...base2, questions: [first, second] }
    const withKey = { ...a, questions: [first, { ...second, repeatOf: { ...second.repeatOf, key: JSON.stringify([first.text.trim(), first.options, first.kind]) } }] }
    const direct = planShorten(withKey, [{ rule: 'QLT-MERGE', target: 'y', related: 'x' } as never])
    expect(direct.merges).toEqual([{ keepId: 'x', removeId: 'y', text: 'What matters most to you when choosing a meal kit?', options: ['Price', 'Taste', 'Cost', 'Speed'] }])
  })

  it('lowers the probes only when there is nothing to remove or combine', () => {
    const a: Activity = { ...seedActivity(), method: 'ai-interview', questions: Array.from({ length: 16 }, (_, i) => ({ ...blankQuestion('open-end'), id: `p${i}`, text: `Tell me about topic number ${i + 1} in your own words, please.`, followUps: 3 })) }
    const plan = planShorten(a, [])
    expect(plan.remove).toEqual([])
    expect(plan.merges).toEqual([])
    expect(plan.lowerProbes).toBe(true)
  })
})
