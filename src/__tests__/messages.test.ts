import { describe, expect, it } from 'vitest'
import { goodbyeMessage, topicOf, welcomeMessage, welcomeSentence } from '../messages'
import { missingWelcomeItems } from '../quality/welcome'
import { seedActivityFor, seedActivity } from '../data/seed'

const GOAL = 'Understand why subscribers choose to remain subscribed to your meal kit service rather than switching to a competitor — and which factors most influence that decision.'

describe('what the study is about', () => {
  it('takes the main clause of the research goal, without its lead-in or its "why it matters"', () => {
    expect(topicOf(GOAL)).toBe('why subscribers choose to remain subscribed to the meal kit service rather than switching to a competitor')
    expect(topicOf('I want to understand why customers cancel their subscription so that we can improve retention.')).toBe('why customers cancel their subscription')
    expect(topicOf('To learn how families decide what to cook each week; the findings feed the menu.')).toBe('how families decide what to cook each week')
  })

  it('falls back to the study name when the goal says too little', () => {
    expect(topicOf('Churn', 'Meal kit cancellations.')).toBe('meal kit cancellations')
    expect(topicOf('', '')).toBe('')
  })

  it('keeps it short', () => {
    expect(topicOf(`Understand ${'why people do many different things in their weekly routines '.repeat(5)}`).length).toBeLessThanOrEqual(110)
  })
})

describe('the welcome message', () => {
  const a = seedActivity() // an AI interview
  const welcome = welcomeMessage(a)

  it('says what it is about, how long it takes, that an AI moderator asks, and why they were invited', () => {
    expect(welcome.title).toBe('Welcome')
    expect(welcome.body).toContain('an AI moderator will ask you a few questions about why subscribers choose to remain subscribed')
    expect(welcome.body).toMatch(/In about \d+ minutes/)
    expect(welcome.body).toContain('You were invited because you have subscribed to a meal kit service for at least three months.')
  })

  it('says it is voluntary, confidential and recorded', () => {
    expect(welcome.body).toContain('Taking part is voluntary')
    expect(welcome.body).toContain('Your answers stay confidential')
    expect(welcome.body).toContain('recorded (audio only)')
  })

  it('meets every requirement the quality check has for a welcome message', () => {
    expect(missingWelcomeItems({ ...a, welcomeTitle: welcome.title, welcome: welcome.body })).toEqual([])
    for (const method of ['ai-interview', 'live-interview', 'self-paced'] as const) {
      const made = seedActivityFor(method)
      const message = welcomeMessage(made)
      expect(missingWelcomeItems({ ...made, welcomeTitle: message.title, welcome: message.body }), method).toEqual([])
    }
  })

  it('is written for the method', () => {
    expect(welcomeMessage(seedActivityFor('live-interview')).body).toContain('an interviewer will talk with you about')
    const self = welcomeMessage(seedActivityFor('self-paced')).body
    expect(self).toMatch(/It takes about \d+ minutes? to answer \d+ questions?/)
    expect(self).not.toContain('recorded')
    expect(self).not.toContain('AI moderator')
  })
})

describe('a study with no questions yet', () => {
  it('says a few minutes and a few questions, and still meets every requirement', () => {
    for (const method of ['ai-interview', 'live-interview', 'self-paced'] as const) {
      const made = { ...seedActivityFor(method), questions: [] }
      const message = welcomeMessage(made)
      expect(message.body, method).toContain('a few minutes')
      expect(message.body, method).not.toMatch(/\b0 questions\b/)
      expect(missingWelcomeItems({ ...made, welcomeTitle: message.title, welcome: message.body }), method).toEqual([])
    }
    expect(welcomeSentence({ ...seedActivityFor('self-paced'), questions: [] }, 'time')).toBe('It only takes a few minutes.')
  })
})

describe('the goodbye message', () => {
  it('thanks them and says what the answers are for', () => {
    const a = seedActivity()
    expect(goodbyeMessage(a)).toEqual({ title: 'Thank you', body: expect.stringContaining('Your answers will help us understand why subscribers choose') })
    expect(goodbyeMessage({ ...a, goal: 'Learn about churn so that we can improve the first-week experience.' }).body).toContain('Your answers will help us improve the first-week experience.')
  })
})

describe('the sentences added to an existing welcome message', () => {
  it('are in the words of the study', () => {
    const a = seedActivity()
    expect(welcomeSentence(a, 'topic')).toBe('This conversation is about why subscribers choose to remain subscribed to the meal kit service rather than switching to a competitor.')
    expect(welcomeSentence(a, 'time')).toMatch(/^It takes about \d+ minutes\.$/)
    expect(welcomeSentence(a, 'recording')).toContain('audio only')
    expect(welcomeSentence({ ...a, goal: '', name: '' }, 'topic')).toBeUndefined()
  })
})
