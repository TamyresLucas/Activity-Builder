import { describe, expect, it } from 'vitest'
import { contextFor, labelFrom, standardOptions } from '../intake/templates'

const GOAL = 'Understand why subscribers cancel a meal kit so that we can improve retention.'

describe('standard answer options', () => {
  it('knows the lists that are the same in every study', () => {
    expect(standardOptions('What is your age group?')).toEqual(['Under 18', '18–24', '25–34', '35–44', '45–54', '55–64', '65 or older'])
    expect(standardOptions('What is your gender?')).toContain('Prefer not to say')
    expect(standardOptions('What is your household income?')).toContain('$150,000 or more')
    expect(standardOptions('How many people live in your household?')).toEqual(['1', '2', '3', '4', '5 or more'])
    expect(standardOptions('What is your employment status?')).toContain('Employed full-time')
    expect(standardOptions('What is your highest level of education?')).toContain('Graduate degree')
    expect(standardOptions('How long have you been a subscriber?')).toContain('1–3 months')
    expect(standardOptions('How many orders did you place last month?')).toEqual(['None', '1', '2', '3–4', '5 or more'])
    expect(standardOptions('Which devices do you use to order?')).toContain('Smartphone')
    expect(standardOptions('How often do you cook at home?')).toEqual(['Never', 'Rarely', 'Sometimes', 'Often', 'Always'])
    expect(standardOptions('How satisfied are you with delivery?')).toContain('Very satisfied')
    expect(standardOptions('Did you ever skip a delivery?')).toEqual(['Yes', 'No', 'Not sure'])
  })

  it('has nothing for options that depend on the study', () => {
    expect(standardOptions('Which factor mattered most when you signed up?')).toBeNull()
    expect(standardOptions('What would bring you back?')).toBeNull()
  })
})

describe('an internal label', () => {
  it('is made of the question’s key words', () => {
    expect(labelFrom('Why did you cancel your subscription to the meal kit?')).toBe('Cancel subscription meal kit')
    expect(labelFrom('How important is price when choosing a meal kit subscription?')).toBe('Important price choosing meal')
    expect(labelFrom('?')).toBe('')
  })
})

describe('the Context for AI', () => {
  it('says what to listen for, by how the question is asked, tied to the goal', () => {
    expect(contextFor('Why did you cancel your subscription?', 'open-end', GOAL)).toBe('Listen for the main reasons behind the answer and a concrete example, as it relates to why subscribers cancel a meal kit. If the answer is vague or lacks a concrete example, probe for it.')
    expect(contextFor('Tell me about your last order.', 'open-end', GOAL)).toContain('a specific recent example: what happened, when, and how they felt about it')
    expect(contextFor('How did you decide what to cook?', 'open-end', GOAL)).toContain('how it happened, step by step')
    expect(contextFor('Did you ever skip a delivery?', 'open-end', GOAL)).toContain('the reason behind their yes or no')
    expect(contextFor('Which factor mattered most?', 'select-one', GOAL)).toContain('the reason behind their choice')
  })

  it('works without a goal, and always meets the minimum length', () => {
    const text = contextFor('Hmm?', 'open-end', '')
    expect(text.length).toBeGreaterThanOrEqual(20)
    expect(text).toContain('probe for it')
    expect(text).not.toContain('as it relates to')
  })
})
