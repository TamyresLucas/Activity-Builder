import { describe, expect, it } from 'vitest'
import { blankQuestion, seedActivity } from '../data/seed'
import { builtInIssues, withWordings } from '../ai/useGeminiChat'
import type { Activity } from '../types'
import type { Finding } from '../quality/types'

const study = (texts: string[]): Activity => ({ ...seedActivity(), questions: texts.map((text) => ({ ...blankQuestion('open-end'), text })) })

// A review note that asks for new wording carries it, so the step shows it against the current text (Tamy, 2026-12-01).
describe('the review writes the new wording of a rewording note', () => {
  it('takes the AI note’s replacement in place, with no AI', async () => {
    const a = study(['If you answered yes to the last question, tell us why.'])
    let asked = 0
    const [out] = await withWordings(a, [{ number: 1, quote: 'If you answered yes to the last question', replacement: 'Thinking about your answer to the last question' } as { number: number; quote: string; replacement: string; suggestion?: string }], async () => (asked++, null))
    expect(out.suggestion).toBe('Thinking about your answer to the last question, tell us why.')
    expect(asked).toBe(0)
  })

  it('asks for the wording of a built-in note that asks to reword (ERR-14)', async () => {
    const a = study(['Do you ever think about cancelling? You mentioned it earlier.'])
    const issues = builtInIssues(a, [])
    expect(issues[0].reword?.rule).toBe('ERR-14')
    const [out] = await withWordings(a, issues, async (_a, [f]) => ({ kind: 'question-text', questionId: f.target, value: 'Have you ever thought about cancelling? Tell me about that time.' }))
    expect(out.suggestion).toBe('Have you ever thought about cancelling? Tell me about that time.')
  })

  it('leaves the note without wording when none can be written', async () => {
    const a = study(['Do you ever think about cancelling? You mentioned it earlier.'])
    const [out] = await withWordings(a, builtInIssues(a, []), async () => {
      throw new Error('busy')
    })
    expect(out.suggestion).toBeUndefined()
  })
})

describe('the review writes the new answer options of an options note', () => {
  it('drops duplicate and blank options by rules, for the AI note that talks about the options', async () => {
    const a: Activity = { ...seedActivity(), questions: [{ ...blankQuestion('select-multiple'), text: 'Which of these matter most to you?', options: ['Price', 'price ', '', 'Option 3', 'Other, please specify'] }] }
    const [out] = await withWordings(a, [{ number: 1, note: 'Remove the duplicate “Price” and “price” options and the blank option.' } as { number: number; note: string; options?: string[] }])
    // The note names duplicates and the blank, so "Other, please specify" stays (its own note is another step).
    expect(out.options).toEqual(['Price', 'Option 3', 'Other, please specify'])
  })
})

describe('what an options note is fixed from', () => {
  it('sends a note the rules cannot fully fix (overlaps and a missing range) to the fix prompt in its own words', async () => {
    const { optionNotesFor } = await import('../ai/useGeminiChat')
    const [f] = optionNotesFor('q1', 'Use nonoverlapping age ranges and include ages 45 and older.', [])
    expect(f.rule).toBe('AI-REVIEW')
    expect(f.headline).toContain('45 and older')
    expect(f.fix).toBe('options')
  })
})

describe('an out-of-scope question in the review', () => {
  it('is a removal, not a choice between linking and removing (Tamy, 2026-12-01)', async () => {
    const { outOfScopeNote } = await import('../ai/useGeminiChat')
    expect(outOfScopeNote('None of the learning objectives is about football, so it is outside a study on why subscribers stay. Link it to the objective it serves, or remove it.')).toBe(
      'Remove this question. None of the learning objectives is about football, so it is outside a study on why subscribers stay.',
    )
    expect(outOfScopeNote('It is off topic and could be removed. You can also link it to the objective it serves.')).toBe('Remove this question. It is off topic and could be removed.')
  })
})

describe('a question that asks two things', () => {
  it('is split by rules: the first part stays, the second becomes a new question (Tamy, 2026-12-01)', async () => {
    const a = study(['What, if anything, has made you think about canceling your meal kit subscription, and what did you decide to do?'])
    const issues = builtInIssues(a, []) as { number: number; note: string; split?: { first: string; second: string } }[]
    const [out] = await withWordings(a, issues)
    expect(out.split?.first).toMatch(/subscription\?$/)
    expect(out.split?.second).toMatch(/decide to do\?$/i)
  })
})

describe('an AI note that removes the question', () => {
  it('is a removal, unless it is about the answer options', async () => {
    const { removesQuestion } = await import('../ai/useGeminiChat')
    expect(removesQuestion('Remove or replace “reasons you first subscribed” because question 11 already asks why the respondent subscribed.')).toBe(true)
    expect(removesQuestion('Remove the duplicate “Price” and “price” options and the blank option.')).toBe(false)
    expect(removesQuestion('Replace “Ours” with the actual service name.')).toBe(false)
  })
})

describe('an open-ended question past the limit (QLT-11)', () => {
  const many = () => study(Array.from({ length: 16 }, (_, i) => `Tell me about the part of the service you noticed in week ${i + 1}.`))
  it('becomes one concrete change: made closed, said first', async () => {
    const a = many()
    const issue = builtInIssues(a, []).find((i) => i.reword?.rule === 'QLT-11') as { number: number; note: string; reword?: Finding; convert?: { to: 'select-one' | 'select-multiple'; text: string; options: string[] } }
    expect(issue).toBeTruthy()
    const [out] = await withWordings(a, [issue], async (_a, [f]) => ({ kind: 'convert-question', questionId: f.target, to: 'select-one', text: 'Which part of the service did you notice most?', options: ['Recipes', 'Delivery'], why: 'Its answers fit a short list.' }))
    expect(out.convert?.to).toBe('select-one')
    expect(out.note).toBe('Change it to a single-choice question. Its answers fit a short list.')
  })
  it('or removed, said first', async () => {
    const a = many()
    const issue = builtInIssues(a, []).find((i) => i.reword?.rule === 'QLT-11')!
    const [out] = await withWordings(a, [issue], async (_a, [f]) => ({ kind: 'remove-question', questionId: f.target, why: 'Question 3 already asks this.' }))
    expect(out.remove).toBe(true)
    expect(out.note).toBe('Remove this question. Question 3 already asks this.')
  })
})

describe('shortening the interview as steps on the questions', () => {
  it('lowers follow-ups question by question, saying from and to', async () => {
    const { shortenSteps } = await import('../ai/useGeminiChat')
    const a = study(Array.from({ length: 12 }, (_, i) => `Tell me about the part of the service you noticed in week ${i + 1}.`))
    a.questions = a.questions.map((q) => ({ ...q, followUps: 3 }))
    const steps = await shortenSteps(a, [2], async (x) => [{ questionId: x.questions[1].id, followUps: 1 }, { questionId: x.questions[11].id, followUps: 1 }])
    expect(steps).toEqual([{ number: 12, note: expect.stringMatching(/^Lower its follow-ups from 3 to 1\. The interview is estimated at \d+ minutes, over the 30 recommended/), followUps: 1 }])
  })
})

describe('shortening never takes a question below one follow-up', () => {
  it('turns 0 into 1, and leaves a question already at 1', async () => {
    const { shortenSteps } = await import('../ai/useGeminiChat')
    const a = study(Array.from({ length: 12 }, (_, i) => `Tell me about the part of the service you noticed in week ${i + 1}.`))
    a.questions = a.questions.map((q, i) => ({ ...q, followUps: i === 0 ? 1 : 3 }))
    const steps = await shortenSteps(a, [], async (x) => [{ questionId: x.questions[0].id, followUps: 0 }, { questionId: x.questions[5].id, followUps: 0 }])
    expect(steps.map((s) => [s.number, s.followUps])).toEqual([[6, 1]])
    expect(steps[0].note).toMatch(/^Lower its follow-ups from 3 to 1\./)
  })
})

describe('a blank question in the review', () => {
  it('is a removal', () => {
    const a = study(['', 'Tell me about how you choose your meal kit each week.'])
    expect(builtInIssues(a, [])[0]).toMatchObject({ number: 1, remove: true, note: expect.stringMatching(/^Remove this question\. It is blank/) })
  })
})
