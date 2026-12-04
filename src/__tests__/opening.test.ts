import { describe, expect, it } from 'vitest'
import { OPENING, openingGreeting, openingText } from '../intake/opening'
import { isOpeningText } from '../components/OpeningMessage'

describe('the New study chat opening message', () => {
  it('names the three things, with the plan checklist labels, in order', () => {
    expect(OPENING.needs.map((n) => n.label)).toEqual(['Research goal', 'Audience profile', 'Learning objectives'])
  })

  it('keeps the same words as plain text for the conversation saved with the study', () => {
    const text = openingText()
    expect(text.startsWith(`Hello 👋\n\n${OPENING.intro}`)).toBe(true)
    expect(text).toContain('• Research goal: what you want to learn, and why')
    expect(text.endsWith(OPENING.question)).toBe(true)
  })

  it('greets by first name when there is one', () => {
    expect(openingGreeting('Tamy')).toBe('Hello, Tamy 👋')
    expect(openingGreeting('  ')).toBe('Hello 👋')
  })

  it('is recognised in the kept conversation, so the AI assistant draws it as the New study chat does', () => {
    expect(isOpeningText(openingText())).toBe(true)
    expect(isOpeningText('Hello 👋')).toBe(false)
  })
})
