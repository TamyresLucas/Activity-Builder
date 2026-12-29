import { describe, expect, it } from 'vitest'
import { chatPlaceholder, quoteName } from './askAiQuotes'

describe('chatPlaceholder', () => {
  it('names the one item selected, without its text', () => {
    expect(chatPlaceholder([{ label: 'Question 5 (“Which aspect (if any) do you enjoy?”)', comment: '' }])).toBe('Ask for changes to question 5…')
    expect(chatPlaceholder([{ label: 'The goodbye message', comment: '' }])).toBe('Ask for changes to the goodbye message…')
  })
  it('stays general with nothing selected, or with a comment already written', () => {
    expect(chatPlaceholder([])).toBe('Add context or ask for changes…')
    expect(chatPlaceholder([{ label: 'Question 5 (“…”)', comment: 'shorter' }])).toBe('Add context or ask for changes…')
  })
})

describe('quoteName', () => {
  it('is the name of the card alone', () => {
    expect(quoteName('Question 5 (“Which aspect (if any) do you enjoy?”)')).toBe('Question 5')
    expect(quoteName('The research goal')).toBe('Research goal')
    expect(quoteName('The goodbye message')).toBe('Goodbye message')
    expect(quoteName('The guidance for the AI moderator of question 3')).toBe('Question 3 guidance')
  })
})
