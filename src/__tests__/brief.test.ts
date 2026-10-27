import { beforeEach, describe, expect, it, vi } from 'vitest'

const askJson = vi.fn()
vi.mock('../ai/askJson', () => ({ askJson: (...args: unknown[]) => askJson(...args) }))

import { reviewBrief } from '../ai/brief'
import { fixWithAI } from '../ai/fix'
import { seedActivity } from '../data/seed'
import { activityReducer } from '../state/activityReducer'
import { AUDIENCE_PRACTICES, GOAL_PRACTICES, briefKey, checklistText, localBriefNotes } from '../quality/brief'
import { allFindings, evaluate } from '../quality/evaluate'
import type { Activity } from '../types'

const GOAL = 'Understand why subscribers stay with our meal kit service instead of switching to a competitor, so we can decide which parts of the experience to protect when we change pricing next quarter.'
const AUDIENCE = 'Adults in the United States who have subscribed to a meal kit service for at least three months and have ordered in the last 30 days, including people who have thought about cancelling.'
const base = (over: Partial<Activity> = {}): Activity => ({ ...seedActivity(), goal: GOAL, audienceSelection: undefined, audienceDescription: AUDIENCE, ...over })
const brief = (a: Activity) => allFindings(a).filter((f) => f.rule === 'QLT-BRIEF')

describe('the checklist', () => {
  it('is a fixed list with an id for each practice, handed to the AI as text', () => {
    expect(GOAL_PRACTICES.map((p) => p.id)).toEqual(['G1', 'G2', 'G3', 'G4', 'G5', 'G6', 'G7'])
    expect(AUDIENCE_PRACTICES.map((p) => p.id)).toEqual(['A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7'])
    // The AI is told the project's market, so an audience with no country is not an unmet practice.
    expect(AUDIENCE_PRACTICES.find((p) => p.id === 'A3')?.rule).toContain('the United States')
    const text = checklistText()
    for (const p of [...GOAL_PRACTICES, ...AUDIENCE_PRACTICES]) expect(text).toContain(`${p.id}. ${p.rule}`)
  })
})

describe('checks that need no AI', () => {
  it('flags a goal set up to confirm a belief, and an audience that is everybody', () => {
    expect(localBriefNotes({ goal: 'Prove that customers love the new box', audienceDescription: '' }).goal?.practice).toBe('G4')
    expect(localBriefNotes({ goal: 'We want to confirm that price is the main reason', audienceDescription: '' }).goal?.practice).toBe('G4')
    expect(localBriefNotes({ goal: GOAL, audienceDescription: 'Everyone who has ever eaten dinner' }).audience?.practice).toBe('A4')
    expect(localBriefNotes({ goal: GOAL, audienceDescription: AUDIENCE })).toEqual({})
  })

  it('flags a goal that sells, describes the method, is vague, lists topics, or has no learning verb', () => {
    const goalNote = (goal: string) => localBriefNotes({ goal, audienceDescription: '' }).goal?.practice
    expect(goalNote('Increase sales of our new box among current subscribers this quarter')).toBe('G1')
    expect(goalNote('A campaign to promote the new recipes to our subscribers')).toBe('G1')
    expect(goalNote('Understand churn by surveying customers about the service')).toBe('G6')
    expect(goalNote('Learn customer feedback about the new app')).toBe('G5')
    expect(goalNote('Understand price; understand quality; understand delivery; understand brand')).toBe('G3')
    expect(goalNote('Learn how subscribers plan, cook and share weeknight dinners, and where meal kits fit in.')).toBeUndefined()
    expect(goalNote(GOAL)).toBeUndefined()
    // Too short to judge, and a goal that is only missing its reason is the AI's to weigh.
    expect(goalNote('Learn about churn')).toBeUndefined()
  })

  it('flags an audience with no behaviour or no checkable criterion, and never for a missing place (the project market, the United States, applies)', () => {
    const audienceNote = (audienceDescription: string) => localBriefNotes({ goal: GOAL, audienceDescription }).audience?.practice
    expect(audienceNote('People between 25 and 45 years old')).toBe('A1')
    expect(audienceNote('Customers of a meal kit service in the United States')).toBe('A2')
    // No country named: the project's market applies, so there is nothing to flag.
    expect(audienceNote('Customers who have subscribed in the last 3 months')).toBeUndefined()
    expect(audienceNote('Adults in the United States and Canada who subscribed to a meal kit service in the last year.')).toBeUndefined()
    expect(audienceNote(AUDIENCE)).toBeUndefined()
    expect(audienceNote('Adults in Texas who cook at home every week')).toBeUndefined()
  })

  it('shows each as a note on its card, with no AI note needed', () => {
    const findings = brief(base({ goal: 'Prove that customers love the new box and want to keep it for a long time because it is better than the old one.', audienceDescription: 'All adults who like food and cooking at home, anywhere in the country, whenever they have time.' }))
    expect(findings.map((f) => [f.target, f.summary, f.fix])).toEqual([['goal', 'Make the goal neutral, not confirming.', 'goal'], ['audience', 'Make the audience less broad or narrow.', 'audience']])
    expect(evaluate(base({ goal: 'Prove that x', audienceDescription: AUDIENCE })).byTarget.goal).toHaveLength(1)
  })
})

describe('reviewBrief (the AI call)', () => {
  beforeEach(() => askJson.mockReset())

  it('puts the checklist in the instruction, tells the AI to stay on it, and keeps only well-formed notes with a rewrite the editor would accept', async () => {
    const rewrite = `${GOAL} We also want to know which moments of the first month matter most.`
    askJson.mockResolvedValue({ goal: { practice: 'G2', note: 'State the decision the findings will inform.', suggestion: rewrite }, audience: { practice: 'A2', note: 'Add a recency screen.', suggestion: 'too short' } })
    const review = await reviewBrief(base())
    const [system, contents] = askJson.mock.calls[0] as [string, { parts: { text: string }[] }[]]
    expect(system).toContain('GOAL CHECKLIST')
    expect(system).toContain('do not use outside sources')
    expect(contents[0].parts[0].text).toContain(`Research goal: ${GOAL}`)
    expect(review).toEqual({ key: briefKey(base()), goal: { practice: 'G2', note: 'State the decision the findings will inform.', suggestion: rewrite }, audience: { practice: 'A2', note: 'Add a recency screen.', suggestion: undefined } })
  })

  it('reports nothing when the AI found nothing, ignores an unknown practice id, and makes no call when both texts are empty', async () => {
    askJson.mockResolvedValue({ goal: null, audience: { practice: 'Z9', note: 'Name the country.' } })
    expect(await reviewBrief(base())).toMatchObject({ goal: undefined, audience: { practice: '', note: 'Name the country.' } })
    askJson.mockClear()
    expect(await reviewBrief(base({ goal: ' ', audienceDescription: '' }))).toBeNull()
    expect(askJson).not.toHaveBeenCalled()
  })
})

describe('the AI note on the cards', () => {
  const review = (a: Activity) => ({ key: briefKey(a), goal: { practice: 'G2', note: 'State the decision the findings will inform.', suggestion: `${GOAL} Extra.` } })

  it('shows while the goal, audience and method are as the AI read them, and goes when one changes', () => {
    const a = base()
    const withReview = { ...a, briefReview: review(a) }
    const [f] = brief(withReview)
    expect(f).toMatchObject({ target: 'goal', headline: 'State the decision the findings will inform.', suggestion: { field: 'goal' } })
    expect(brief({ ...withReview, goal: `${GOAL} Changed.` })).toHaveLength(0)
    expect(brief({ ...withReview, audienceDescription: `${AUDIENCE} Changed.` })).toHaveLength(0)
  })

  it('is applied as written with no second AI call', async () => {
    const a = { ...base(), briefReview: review(base()) }
    const result = await fixWithAI(a, brief(a))
    expect(result).toEqual({ kind: 'meta', field: 'goal', value: `${GOAL} Extra.` })
    expect(askJson).not.toHaveBeenCalled()
  })
})

describe('a question note from the activity check', () => {
  it('is kept apart from the wording check\'s note, shows on the card, and goes when the question is reworded', () => {
    const a = base()
    const id = a.questions[0].id
    const state = { activity: a, past: [] }
    const noted = activityReducer(state as never, { type: 'UPDATE_QUESTION', id, updates: { reviewNote: 'Split the question.', reviewSuggestion: 'Ask one thing.' } })
    // The wording check clearing its own note does not touch it.
    const cleared = activityReducer(noted, { type: 'UPDATE_QUESTION', id, updates: { qualityNote: undefined, qualitySuggestion: undefined } })
    expect(allFindings(cleared.activity).filter((f) => f.target === id && f.rule === 'QLT-AI').map((f) => f.headline)).toEqual(['Split the question.'])
    const reworded = activityReducer(cleared, { type: 'UPDATE_QUESTION', id, updates: { text: 'Why did you first subscribe to the service?' } })
    expect(reworded.activity.questions[0].reviewNote).toBeUndefined()
  })
})
