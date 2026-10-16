import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../ai/askJson', () => ({ askJson: vi.fn() }))

import { askJson } from '../ai/askJson'
import { fixWithAI } from '../ai/fix'
import { blankQuestion, seedActivity } from '../data/seed'
import { allFindings } from '../quality/evaluate'
import { messagesKey } from '../ai/wording'
import type { Activity, Question } from '../types'

const ask = vi.mocked(askJson)
const q = (over: Partial<Question> = {}): Question => ({ ...blankQuestion('open-end'), id: 'q1', text: 'Do you ever think about cancelling? You mentioned it earlier.', ...over })
const activityWith = (...questions: Question[]): Activity => ({ ...seedActivity(), questions })
const findingsOf = (a: Activity, target: string, rule: string) => allFindings(a).filter((f) => f.target === target && f.rule === rule)

describe('Fix and Apply let the AI rewrite what a message is about', () => {
  beforeEach(() => ask.mockReset())

  it('rewrites a question text, handing the AI what the messages say', async () => {
    const a = activityWith(q())
    const findings = findingsOf(a, 'q1', 'ERR-14')
    expect(findings).toHaveLength(1)
    ask.mockResolvedValue({ text: 'Tell me about a time you thought about cancelling your subscription.' })
    const result = await fixWithAI(a, findings)
    expect(result).toEqual({ kind: 'question-text', questionId: 'q1', value: 'Tell me about a time you thought about cancelling your subscription.' })
    const prompt = JSON.stringify(ask.mock.calls[0][1])
    expect(prompt).toContain('References an earlier answer.')
    expect(prompt).toContain('Research goal:')
    expect(ask.mock.calls[0][2]).toBe(true)
  })

  it('rewrites an option list, and refuses a list that has blanks, duplicates or too few options', async () => {
    const a = activityWith(q({ id: 'c1', kind: 'select-one', text: 'Which of these matters most to you?', options: ['Price', 'Price', ''] }))
    const findings = findingsOf(a, 'c1', 'ERR-5')
    ask.mockResolvedValue({ options: ['Price', 'Convenience', 'Ingredient quality'] })
    expect(await fixWithAI(a, findings)).toEqual({ kind: 'question-options', questionId: 'c1', value: ['Price', 'Convenience', 'Ingredient quality'] })
    ask.mockResolvedValue({ options: ['Price', 'price'] })
    expect(await fixWithAI(a, findings)).toBeNull()
    ask.mockResolvedValue({ options: ['Only one'] })
    expect(await fixWithAI(a, findings)).toBeNull()
    ask.mockResolvedValue({ options: ['A', ''] })
    expect(await fixWithAI(a, findings)).toBeNull()
  })

  it('asks the AI for a Context for AI (with the rule-based one only when no model can answer), and for a research goal of 150 to 500', async () => {
    const a = activityWith(q({ id: 'o1', text: 'Why did you cancel your subscription to the meal kit?', followUps: 2, aiContext: 'Why.' }))
    const findings = findingsOf(a, 'o1', 'ERR-18')
    ask.mockResolvedValueOnce({ text: 'Listen for the main trigger and an example; probe if vague.' })
    expect(await fixWithAI(a, findings)).toEqual({ kind: 'question-context', questionId: 'o1', value: 'Listen for the main trigger and an example; probe if vague.' })
    expect(ask).toHaveBeenCalledTimes(1)
    ask.mockResolvedValueOnce({ text: 'Too short' })
    expect(await fixWithAI(a, findings)).toBeNull()
    const noGoal = { ...a, goal: '' }
    const goalFindings = allFindings(noGoal).filter((f) => f.rule === 'ERR-1')
    const goal = 'Understand why subscribers choose to stay with the meal kit service rather than switch to a competitor, and which factors such as price, variety and convenience most influence that decision.'
    ask.mockResolvedValue({ text: goal })
    expect(await fixWithAI(noGoal, goalFindings)).toEqual({ kind: 'meta', field: 'goal', value: goal })
  })

  it('rewrites the welcome header and paragraph, handing the AI the facts it may use', async () => {
    const base = { ...seedActivity(), welcomeTitle: 'Welcome to our study', welcome: 'Thanks for joining.' }
    const a = { ...base, messageReview: { key: messagesKey(base), welcomeTitle: { note: 'Use a warmer, shorter welcome header.' } } }
    const header = allFindings(a).filter((f) => f.target === 'welcome' && f.part === 'title')
    ask.mockResolvedValue({ text: 'Welcome to our study!' })
    expect(await fixWithAI(a, header)).toEqual({ kind: 'meta', field: 'welcomeTitle', value: 'Welcome to our study!' })
    const body = allFindings(a).filter((f) => f.target === 'welcome' && f.part === 'body')
    ask.mockResolvedValue({ text: 'Thanks for joining! In about 10 minutes an AI moderator will ask about meal kits.' })
    expect((await fixWithAI(a, body))?.kind).toBe('meta')
    expect(JSON.stringify(ask.mock.calls.at(-1)?.[1])).toContain('Facts you may use: about')
  })

  it('merges two overlapping questions into the earlier one or rephrases the later one, case by case', async () => {
    const first = q({ id: 'a', kind: 'select-one', text: 'Which factor mattered most when you signed up?', options: ['Price', 'Recipe variety', 'Ingredient quality', 'Convenience'] })
    const second = q({ id: 'b', kind: 'select-multiple', text: 'Which of the following matter most to you when choosing a meal kit?', options: ['Price', 'Recipe variety', 'Ingredient quality', 'Convenience', 'Brand reputation'] })
    const a = activityWith(first, second)
    const findings = allFindings(a).filter((f) => f.target === 'b' && f.rule === 'ERR-16')
    expect(findings).toHaveLength(1)
    expect(findings[0].related).toBe('a')
    ask.mockResolvedValue({ action: 'merge', text: 'Which of these matter most when you choose a meal kit?', options: ['Price', 'Recipe variety', 'Ingredient quality', 'Convenience', 'Brand reputation'] })
    expect(await fixWithAI(a, findings)).toEqual({ kind: 'merge-questions', keepId: 'a', removeId: 'b', text: 'Which of these matter most when you choose a meal kit?', options: ['Price', 'Recipe variety', 'Ingredient quality', 'Convenience', 'Brand reputation'] })
    // A merge of choice questions needs the merged options.
    ask.mockResolvedValue({ action: 'merge', text: 'Which of these matter most when you choose a meal kit?' })
    expect(await fixWithAI(a, findings)).toBeNull()
    ask.mockResolvedValue({ action: 'rephrase', text: 'Which aspect of the service keeps you subscribed today?' })
    expect(await fixWithAI(a, findings)).toEqual({ kind: 'question-text', questionId: 'b', value: 'Which aspect of the service keeps you subscribed today?' })
    ask.mockResolvedValue({ action: 'delete', text: 'Whatever it says here is fine' })
    expect(await fixWithAI(a, findings)).toBeNull()
  })

  it('does nothing for a setting that is not text (the caller falls back), and lets a service error through', async () => {
    const a = activityWith(q({ id: 's1', kind: 'rating', text: 'How important is price to you?', rating: { max: 7, lowLabel: 'a', highLabel: 'b' } }))
    const scale = findingsOf(a, 's1', 'ERR-6')
    expect(await fixWithAI(a, scale)).toBeNull()
    expect(ask).not.toHaveBeenCalled()
    const b = activityWith(q())
    const repeated = findingsOf(b, 'q1', 'ERR-14')
    expect(repeated).toHaveLength(1)
    ask.mockRejectedValueOnce(new Error('rate_limited'))
    await expect(fixWithAI(b, repeated)).rejects.toThrow('rate_limited')
  })
})

describe('fixes that need no AI', () => {
  beforeEach(() => ask.mockReset())

  it('drops blank and repeated options by rules, without asking the AI', async () => {
    const a = activityWith(q({ id: 'c1', kind: 'select-one', text: 'Which of these matters most to you?', options: ['Price', 'price ', '', 'Convenience'] }))
    expect(await fixWithAI(a, findingsOf(a, 'c1', 'ERR-5'))).toEqual({ kind: 'question-options', questionId: 'c1', value: ['Price', 'Convenience'] })
    expect(ask).not.toHaveBeenCalled()
  })

  it('applies the wording without a scripted lead-in', async () => {
    const scripted = activityWith(q({ id: 'f2', text: 'Now let’s move on to delivery: how did it go for you last week?' }))
    const lead = findingsOf(scripted, 'f2', 'CNT-6')
    expect(await fixWithAI(scripted, lead)).toEqual({ kind: 'question-text', questionId: 'f2', value: 'Delivery: how did it go for you last week?' })
    expect(ask).not.toHaveBeenCalled()
  })
})

describe('when no AI model can answer', () => {
  beforeEach(() => ask.mockReset())
  const out = () => ask.mockRejectedValueOnce(new Error('daily_limit'))

  it('still fixes the Context for AI, the welcome and goodbye wording and an option list by rules', async () => {
    const a = activityWith(q({ id: 'o1', text: 'What made you start using a meal kit subscription?', followUps: 2, aiContext: 'Why.' }), q({ id: 'c1', kind: 'select-one', text: 'Which of these matters most to you?', options: ['Price', 'price', 'Taste', ''] }))
    out()
    const context = await fixWithAI(a, findingsOf(a, 'o1', 'ERR-18'))
    expect(context).toMatchObject({ kind: 'question-context', questionId: 'o1' })
    expect((context as { value: string }).value).toContain('Listen for the specifics they name') // written from how the question is asked (“What made you…”)
    expect(await fixWithAI(a, findingsOf(a, 'c1', 'ERR-5'))).toEqual({ kind: 'question-options', questionId: 'c1', value: ['Price', 'Taste'] })
    const bare = { ...a, welcome: 'Hi', goodbye: 'Bye' }
    const welcome = allFindings(bare).find((f) => f.target === 'welcome' && f.part !== 'title')
    expect(welcome).toBeDefined()
    out()
    expect(await fixWithAI(bare, [welcome!])).toMatchObject({ kind: 'meta', field: 'welcome', value: expect.stringContaining('It takes about') })
  })

  it('still reports that the AI could not answer for a message that takes understanding', async () => {
    const a = activityWith(q({ id: 'q1', text: 'Do you ever think about cancelling? You mentioned it earlier.' }))
    out()
    await expect(fixWithAI(a, findingsOf(a, 'q1', 'ERR-14'))).rejects.toThrow('daily_limit')
  })
})

describe('Fix and Apply do by rules only what is mechanical', () => {
  beforeEach(() => ask.mockReset())

  it('applies a ready suggestion as it is, with no AI call', async () => {
    const a = activityWith(q({ id: 'q1', text: 'Tell me about your last order and how it went.', aiContext: 'Listen for the main reason and a concrete example; probe if vague.', reviewNote: 'Ask about one thing.', reviewSuggestion: 'Tell me about your last order.' }))
    const findings = allFindings(a).filter((f) => f.target === 'q1' && f.suggestion)
    expect(findings.length).toBeGreaterThan(0)
    const result = await fixWithAI(a, [findings[0]])
    expect(result).toMatchObject({ kind: 'question-text', questionId: 'q1', value: 'Tell me about your last order.' })
    expect(ask).not.toHaveBeenCalled()
  })

  it('adds “None of these” to a multiple choice question, and names the ends of a rating scale', async () => {
    const a = activityWith(q({ id: 'm1', kind: 'select-multiple', text: 'Which of these do you use?', options: ['Email', 'Phone'] }), q({ id: 'r1', kind: 'rating', text: 'How satisfied are you with delivery?', rating: { max: 5, lowLabel: '', highLabel: '' } }))
    expect(await fixWithAI(a, findingsOf(a, 'm1', 'QLT-L3'))).toEqual({ kind: 'question-options', questionId: 'm1', value: ['Email', 'Phone', 'None of these'] })
    expect(await fixWithAI(a, findingsOf(a, 'r1', 'QLT-L4'))).toEqual({ kind: 'question-scale', questionId: 'r1', lowLabel: 'Very dissatisfied', highLabel: 'Very satisfied' })
    expect(ask).not.toHaveBeenCalled()
  })

  it('asks the AI for the welcome basics, and adds the standard sentences by rules only when no model can answer', async () => {
    const a = { ...activityWith(q({ id: 'q1' })), welcomeTitle: 'Welcome', welcome: 'Thanks for helping us understand meal kit cancellations in this meal kit research.' }
    const finding = allFindings(a).find((f) => f.rule === 'QLT-WEL')
    expect(finding).toBeDefined()
    ask.mockResolvedValueOnce({ text: 'Thanks for helping us with this meal kit research. It takes about 10 minutes and your answers stay confidential.' })
    expect(await fixWithAI(a, [finding!])).toMatchObject({ kind: 'meta', field: 'welcome', value: expect.stringContaining('about 10 minutes') })
    expect(ask).toHaveBeenCalledTimes(1)
    ask.mockRejectedValueOnce(new Error('daily_limit'))
    const result = await fixWithAI(a, [finding!])
    expect(result).toMatchObject({ kind: 'meta', field: 'welcome' })
    const text = (result as { value: string }).value
    expect(text.startsWith(a.welcome)).toBe(true)
    expect(text).toMatch(/minutes/)
    expect(text).toMatch(/confidential/)
    expect(text).toMatch(/voluntary/)
  })

  it('still asks the AI when the fix takes understanding', async () => {
    const a = activityWith(q({ id: 'q1', text: 'Obviously you like the delivery of your meal kit, so how satisfied are you with it?' }))
    expect(findingsOf(a, 'q1', 'QLT-L2')).toHaveLength(1)
    ask.mockResolvedValueOnce({ text: 'How satisfied are you with the delivery of your meal kit?' })
    expect(await fixWithAI(a, findingsOf(a, 'q1', 'QLT-L2'))).toMatchObject({ kind: 'question-text', questionId: 'q1' })
    expect(ask).toHaveBeenCalledTimes(1)
  })
})

describe('splitting a question that asks two', () => {
  beforeEach(() => ask.mockReset())

  it('asks the AI to split it, and splits it where the second question starts only when no model can answer', async () => {
    const a = activityWith(q({ id: 'q1', text: 'How satisfied were you with the delivery of your boxes and what would you change about it?' }))
    ask.mockResolvedValueOnce({ text: 'How satisfied were you with the delivery of your boxes?' })
    expect(await fixWithAI(a, findingsOf(a, 'q1', 'QLT-L1'))).toMatchObject({ kind: 'question-text', questionId: 'q1' })
    ask.mockRejectedValueOnce(new Error('daily_limit'))
    expect(await fixWithAI(a, findingsOf(a, 'q1', 'QLT-L1'))).toEqual({ kind: 'split-question', questionId: 'q1', first: 'How satisfied were you with the delivery of your boxes?', second: 'What would you change about it?' })
  })

  it('leaves a question that names two things without a second question to the AI', async () => {
    const a = activityWith(q({ id: 'q1', text: 'How happy are you with the price and the quality of the boxes?' }))
    expect(findingsOf(a, 'q1', 'QLT-L1')).toHaveLength(1)
    ask.mockResolvedValueOnce({ text: 'How happy are you with the price of the boxes?' })
    await fixWithAI(a, findingsOf(a, 'q1', 'QLT-L1'))
    expect(ask).toHaveBeenCalledTimes(1)
  })
})
