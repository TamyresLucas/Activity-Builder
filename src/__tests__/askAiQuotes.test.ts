import { describe, expect, it } from 'vitest'
import { quoteLabel, quotedMessage } from '../askAiQuotes'
import { seedActivity } from '../data/seed'

describe('Ask AI quotes in the chat (Tamy, 2026-12-02)', () => {
  const a = seedActivity()
  const q = a.questions[1]
  it('names what the quote is about', () => {
    expect(quoteLabel(a, 'goal')).toBe('The research goal')
    expect(quoteLabel(a, q.id)).toBe(`Question 2 (“${q.text}”)`)
  })
  it('reads one quote without a comment as the old prefix did', () => {
    expect(quotedMessage(a, [{ id: 'goal', comment: '' }], 'make it shorter')).toBe('the research goal: make it shorter')
  })
  it('puts each quote with its comment on a line, then what was typed', () => {
    expect(quotedMessage(a, [{ id: 'goal', comment: 'too long' }, { id: q.id, comment: '' }], 'and check the tone')).toBe(
      `the research goal: too long\nQuestion 2 (“${q.text}”)\nand check the tone`,
    )
  })
  it('leaves a message with no quotes alone', () => {
    expect(quotedMessage(a, [], 'hello')).toBe('hello')
  })
})
