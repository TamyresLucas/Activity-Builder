import { describe, expect, it } from 'vitest'
import { buildActivity, confirmedSettingsText, dropInferred, missingFormatClarifications, type Proposal } from '../ai/intake'
import { typeProblems } from '../ai/review'
import { activityReducer } from '../state/activityReducer'

const proposal = (over: Partial<Proposal> = {}): Proposal => ({
  name: 'Subscriber retention',
  goal: 'Understand why subscribers stay.',
  audience: 'Adults in the US who subscribe.',
  intro: 'intro',
  outro: 'outro',
  clarifications: [],
  settings: {},
  questions: [
    { text: 'Why did you subscribe?', kind: 'open-end', label: 'Why subscribe', context: 'Listen for the trigger.', followUps: 3, stated: ['aiContext'] },
    { text: 'Rank these.', kind: 'ranking', options: ['A', 'B'] },
  ],
  ...over,
})

describe('building an activity from the AI intake', () => {
  it('always fills the context for the AI moderator, and tags it Inferred unless the researcher wrote it', () => {
    const a = buildActivity(proposal(), 'ai-interview', 'Project')
    expect(a.questions.every((q) => q.aiContext.trim().length > 0)).toBe(true)
    expect(a.questions[0].inferred).not.toContain('aiContext')
    expect(a.questions[1].inferred).toContain('aiContext')
  })

  it('tags what the AI chose (type, label, follow-ups) but not what the researcher stated', () => {
    const [first] = buildActivity(proposal({ questions: [{ text: 'Q?', kind: 'open-end', label: 'L', context: 'c', followUps: 2, stated: ['kind', 'followUps'] }] }), 'ai-interview', 'P').questions
    expect(first.inferred).toEqual(['label', 'aiContext'])
  })

  it('tags only the options the AI inferred, and only those that apply to the method', () => {
    const settings: Proposal['settings'] = {
      language: { value: 'es-ES', stated: true },
      translateTo: { value: 'en-US', stated: false },
      recordVideo: { value: true, stated: false },
      oneAtATime: { value: true, stated: false },
    }
    const ai = buildActivity(proposal({ settings }), 'ai-interview', 'P')
    expect(ai.options.language).toBe('es-ES')
    expect(ai.inferredOptions).toEqual(['translateTo', 'recordVideo'])
    const self = buildActivity(proposal({ settings }), 'self-paced', 'P')
    expect(self.inferredOptions).toEqual(['translateTo', 'oneAtATime'])
  })

  it('tags nothing in manual mode', () => {
    const settings: Proposal['settings'] = { translateTo: { value: 'en-US', stated: false } }
    const a = buildActivity(proposal({ settings }), 'ai-interview', 'P', undefined, 'as-written')
    expect(a.questions.every((q) => q.inferred === undefined)).toBe(true)
    expect(a.inferredOptions).toBeUndefined()
  })

  it('uses the scale the researcher gave for a rating question', () => {
    const [q] = buildActivity(proposal({ questions: [{ text: 'How satisfied?', kind: 'rating', scale: { max: 7, lowLabel: 'Very unhappy', highLabel: 'Very happy' } }] }), 'self-paced', 'P').questions
    expect(q.rating).toEqual({ max: 7, lowLabel: 'Very unhappy', highLabel: 'Very happy' })
  })

  it('leaves questions of an unavailable type in place so they can be flagged', () => {
    const a = buildActivity(proposal(), 'ai-interview', 'P')
    expect(typeProblems(a).map((p) => p.number)).toEqual([2])
  })
})

describe('the question format check', () => {
  it('always asks about a rating without a scale and a choice without options', () => {
    const asks = missingFormatClarifications([
      { text: 'How satisfied are you?', kind: 'rating' },
      { text: 'Why?', kind: 'open-end' },
      { text: 'Which do you prefer?', kind: 'select-one' },
      { text: 'Rate the app', kind: 'rating' },
    ])
    // One missing input at a time: the first gap now, the next after the researcher answers.
    expect(asks).toHaveLength(1)
    expect(asks[0].question).toMatch(/^Questions 1 and 4 are rating questions/)
    expect(asks[0].choices?.[1]).toEqual({ label: '5 points', description: '1 = Poor, 5 = Excellent' })
    expect(missingFormatClarifications([{ text: 'Which do you prefer?', kind: 'select-one' }])[0].question).toMatch(/^Question 1 asks/)
  })

  it('asks nothing when the scale and the options are given', () => {
    expect(missingFormatClarifications([
      { text: 'How satisfied?', kind: 'rating', scale: { max: 5 } },
      { text: 'Which?', kind: 'select-one', options: ['A', 'B'] },
      { text: 'Why?', kind: 'open-end' },
    ])).toEqual([])
  })
})

describe('Program as written takes back what the AI made up', () => {
  const guess: Proposal['questions'] = [
    { text: 'How satisfied are you?', kind: 'rating', scale: { max: 5, lowLabel: 'Bad', highLabel: 'Good' } },
    { text: 'Which do you prefer?', kind: 'select-one', options: ['Price', 'Quality', 'Speed'] },
    { text: 'How likely to recommend?', kind: 'rating', scale: { max: 11 } },
  ]

  it('removes a scale and options the researcher never wrote, so the format check asks about them', () => {
    const kept = dropInferred(guess, { text: '1. How satisfied are you? 2. Which do you prefer? 3. How likely to recommend?', verifiable: true })
    expect(kept.map((q) => q.scale)).toEqual([undefined, undefined, undefined])
    expect(kept[1].options).toEqual([])
    expect(missingFormatClarifications(kept)).toHaveLength(1)
  })

  it('keeps what the researcher did write', () => {
    const kept = dropInferred(guess, { text: 'How satisfied are you? (1-5) Which do you prefer? Options: Price, Quality, Speed. How likely to recommend? 0 = not likely, 10 = very likely', verifiable: true })
    expect(kept[0].scale?.max).toBe(5)
    expect(kept[1].options).toEqual(['Price', 'Quality', 'Speed'])
    expect(kept[2].scale?.max).toBe(11)
    expect(missingFormatClarifications(kept)).toEqual([])
  })
})

describe('confirmed settings in the chat history', () => {
  it('lists each confirmed setting on its own line', () => {
    expect(confirmedSettingsText({ language: 'en-US', recordVideo: true })).toBe('* Default language: English\n* Record audio and video')
    expect(confirmedSettingsText({ language: 'es-ES', recordVideo: false })).toBe('* Default language: Spanish\n* Record audio only')
    expect(confirmedSettingsText({ language: 'es-ES' })).toBe('* Default language: Spanish')
  })
})

describe('Inferred tags are cleared by the researcher’s own edits', () => {
  const a = buildActivity(proposal(), 'ai-interview', 'P')
  const state = { activity: a, past: [] }

  it('clears the tag of an edited setting and keeps the others', () => {
    const q = a.questions[1]
    const next = activityReducer(state, { type: 'UPDATE_QUESTION', id: q.id, updates: { aiContext: 'My own note' } })
    expect(next.activity.questions[1].inferred).not.toContain('aiContext')
    expect(next.activity.questions[1].inferred).toContain('kind')
  })

  it('clears the type tag when the researcher changes the type', () => {
    const q = a.questions[1]
    const next = activityReducer(state, { type: 'CHANGE_KIND', id: q.id, kind: 'select-one' })
    expect(next.activity.questions[1].inferred).not.toContain('kind')
  })
})

describe('the messages of a new activity', () => {
  it('follow the template, in the words of the study', () => {
    const made = buildActivity(proposal({ goal: 'Understand why subscribers cancel a meal kit so that we can improve retention.', audience: 'US adults who cancelled in the last 3 months.' }), 'ai-interview', 'P')
    expect(made.welcomeTitle).toBe('Welcome')
    expect(made.welcome).toContain('an AI moderator will ask you')
    expect(made.welcome).toContain('why subscribers cancel a meal kit')
    expect(made.welcome).toContain('You were invited because you cancelled in the last 3 months.')
    expect(made.goodbye).toContain('Your answers will help us improve retention.')
  })
})

describe('what a new question gets when nobody wrote it', () => {
  it('has a label from its key words and a Context for AI from how it is asked and what the goal is about', () => {
    const made = buildActivity(proposal({ goal: 'Understand why subscribers cancel a meal kit so that we can improve retention.', questions: [{ text: 'Why did you cancel your subscription to the meal kit?', kind: 'open-end', options: [] }] }), 'ai-interview', 'P')
    expect(made.questions[0].label).toBe('Cancel subscription meal kit')
    expect(made.questions[0].aiContext).toBe('Listen for the main reasons behind the answer and a concrete example, as it relates to why subscribers cancel a meal kit. If the answer is vague or lacks a concrete example, probe for it.')
  })

  it('keeps the label and context the researcher or the AI wrote', () => {
    const made = buildActivity(proposal({ questions: [{ text: 'Why did you cancel?', kind: 'open-end', options: [], label: 'Reason', context: 'Listen for price talk and ask for the amount.' }] }), 'ai-interview', 'P')
    expect(made.questions[0].label).toBe('Reason')
    expect(made.questions[0].aiContext).toBe('Listen for price talk and ask for the amount.')
  })
})
