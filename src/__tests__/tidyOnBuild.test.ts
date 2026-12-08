import { describe, expect, it } from 'vitest'
import { coverageKey } from '../ai/wording'
import { tidyOnBuild, withScaleSize } from '../ai/tidy'
import { toQuestions } from '../ai/intake'
import { blankQuestion, seedActivity } from '../data/seed'
import { allFindings, evaluate } from '../quality/evaluate'
import { withoutOtherSpecify } from '../quality/rules/errors'
import type { Activity, Question } from '../types'

/** The AI interview sample with these questions, linked to two objectives with a standing coverage reading, so the tests are only about the questions. */
const study = (qs: Partial<Question>[], extra: Partial<Activity> = {}): Activity => {
  const a: Activity = {
    ...seedActivity(),
    handling: 'review',
    learningObjectives: [
      { id: 'o1', text: 'Understand what stood out to them about their orders.' },
      { id: 'o2', text: 'Identify what they would change about their orders.' },
    ],
    questions: qs.map((p, i) => ({ ...blankQuestion(p.kind ?? 'open-end'), id: `t${i}`, text: 'Tell me about your last order.', aiContext: 'Understand what stood out.', objectiveId: 'o1', ...p })),
    ...extra,
  }
  return { ...a, coverageReview: { key: coverageKey(a), gaps: [] } }
}
const rules = (a: Activity) => allFindings(a).map((f) => f.rule)

describe('"Other, please specify"', () => {
  it('is replaced by "None of the above", or dropped when a "None of…" option is there', () => {
    expect(withoutOtherSpecify(['A', 'B', 'Other, please specify'])).toEqual(['A', 'B', 'None of the above'])
    expect(withoutOtherSpecify(['A', 'None of these', 'Other (specify)'])).toEqual(['A', 'None of these'])
    expect(withoutOtherSpecify(['A', 'Other: ____', 'Please specify'])).toEqual(['A', 'None of the above'])
  })

  it('is a warning, not an error, even in a study built as written', () => {
    // Since 2026-11-16 (Tamy) only probes with no Context for AI (ERR-7) are an error that blocks launch; every other rule is a warning, offered as an improvement in the chat review.
    const a = study([{ kind: 'select-one', text: 'Which store did you use most recently?', options: ['Online', 'In store', 'Other, please specify'], followUps: 0 }], { handling: 'as-written' })
    const report = evaluate(a)
    expect(report.findings.find((f) => f.rule === 'ERR-9')?.severity).toBe('warning')
    expect(report.canLaunch).toBe(true)
  })

  it('never reaches a study the AI improves; as written keeps it', () => {
    const proposed = [{ text: 'Which of these features have you used?', kind: 'select-multiple' as const, options: ['Search', 'Wishlist', 'Other, please specify'] }]
    expect(toQuestions(proposed, 'goal', 'ai-interview', 'review')[0].options).toEqual(['Search', 'Wishlist', 'None of the above'])
    expect(toQuestions(proposed, 'goal', 'ai-interview', 'as-written')[0].options).toEqual(['Search', 'Wishlist', 'Other, please specify'])
  })
})

describe('tidyOnBuild', () => {
  it('makes the mechanical fixes so the study lands with nothing to fix', () => {
    const a = study(
      [
        { kind: 'select-one', text: 'Which store did you use most recently?', options: ['Online', 'online', 'In store', 'Other, please specify'], followUps: 2 },
        { kind: 'rating', text: 'How satisfied were you with your last order?', rating: { max: 10, lowLabel: 'Not at all satisfied', highLabel: 'Extremely satisfied' }, followUps: 0 },
        { kind: 'rating', text: 'How likely are you to order again?', rating: { max: 5, lowLabel: '', highLabel: '' }, followUps: 0 },
        { kind: 'select-multiple', text: 'Which of these features have you used?', options: ['Search', 'Wishlist', 'Reviews'], followUps: 0 },
        { kind: 'screen-recording', text: 'Show me how you would find a gift for a friend on the site.' },
      ],
      { options: { ...seedActivity().options!, computer: false } },
    )
    const before = rules(a)
    for (const r of ['ERR-5', 'ERR-6', 'ERR-8', 'ERR-9', 'QLT-L3', 'QLT-L4', 'QLT-DEV']) expect(before).toContain(r)
    const tidied = tidyOnBuild(a)
    const left = rules(tidied)
    for (const r of ['ERR-5', 'ERR-6', 'ERR-8', 'ERR-9', 'QLT-L3', 'QLT-L4', 'QLT-DEV']) expect(left).not.toContain(r)
    expect(evaluate(tidied).canLaunch).toBe(true)
    expect(tidied.questions[0].options).toEqual(['Online', 'In store', 'None of the above'])
    expect(tidied.questions[0].followUps).toBe(0)
    expect(tidied.questions[1].rating).toMatchObject({ max: 5, lowLabel: 'Not at all satisfied', highLabel: 'Extremely satisfied' })
    expect(tidied.questions[3].options).toContain('None of these')
    expect(tidied.options?.computer).toBe(true)
  })

  it('drops a near-duplicate the AI wrote, never one the researcher wrote', () => {
    const q = { text: 'What did you like most about the checkout on our website?' }
    expect(rules(study([q, q]))).toContain('ERR-16')
    const ai = tidyOnBuild(study([q, { ...q, inferred: ['text'] }]))
    expect(ai.questions).toHaveLength(1)
    const theirs = tidyOnBuild(study([q, q]))
    expect(theirs.questions).toHaveLength(2)
  })

  it('says the new scale size in the question text', () => {
    expect(withScaleSize('On a scale of 1 to 10, how satisfied were you?', 10, 5)).toBe('On a scale of 1 to 5, how satisfied were you?')
    expect(withScaleSize('Rate it from 0-10.', 10, 5)).toBe('Rate it from 1-5.')
    expect(withScaleSize('On a 7-point scale, how easy was it?', 7, 5)).toBe('On a 5-point scale, how easy was it?')
    expect(withScaleSize('How many of the 10 recipes did you cook?', 10, 5)).toBe('How many of the 10 recipes did you cook?')
    const tidied = tidyOnBuild(study([{ kind: 'rating', text: 'On a scale of 1 to 10, how satisfied were you with the recipes?', rating: { max: 10, lowLabel: 'Very dissatisfied', highLabel: 'Very satisfied' }, followUps: 0 }]))
    expect(tidied.questions[0].text).toBe('On a scale of 1 to 5, how satisfied were you with the recipes?')
    expect(rules(tidied)).not.toContain('ERR-6')
  })

  it('drops a lead-in that is a sentence of its own, leaving no stub', () => {
    const tidied = tidyOnBuild(study([{ text: "Now let's move on to delivery. Tell me about your last delivery." }]))
    expect(tidied.questions[0].text).toBe('Tell me about your last delivery.')
    // A colon joins the lead-in to the question: only the lead-in words go.
    const colon = tidyOnBuild(study([{ text: "Now let's move on to delivery: how did it go for you last week?" }]))
    expect(colon.questions[0].text).toBe('Delivery: how did it go for you last week?')
  })

  it('leaves a clean study as it is', () => {
    const a = study([{ text: 'Tell me about your last order.' }])
    expect(tidyOnBuild(a)).toBe(a)
  })
})

describe('the researcher\'s welcome at Build (Tamy, 2026-12-08: Lev\'s welcome was replaced)', () => {
  it('is never swapped for the standard sentences; an AI-written one still is fixed', () => {
    const theirs = 'Hi! Thanks for taking the time to chat with us. We will talk about snacks.'
    const mine = tidyOnBuild(study([{}], { welcome: theirs, inferred: [] }))
    expect(mine.welcome).toBe(theirs)
    const written = tidyOnBuild(study([{}], { welcome: theirs, inferred: ['welcome'] }))
    expect(evaluate(study([{}], { welcome: theirs, inferred: [] })).findings.some((f) => f.rule === 'QLT-WEL')).toBe(true)
    expect(written.welcome).not.toBe(theirs)
  })
})
