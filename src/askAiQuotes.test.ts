import { describe, expect, it } from 'vitest'
import { chatPlaceholder } from './askAiQuotes'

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
