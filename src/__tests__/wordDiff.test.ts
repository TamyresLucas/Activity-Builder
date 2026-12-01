import { describe, expect, it } from 'vitest'
import { wordDiff } from '../wordDiff'

describe('a rewording read inline', () => {
  it('marks only the words that change, removed first', () => {
    expect(wordDiff('If you answered yes to the last question, tell us why.', 'Thinking about your answer to the last question, tell us why.')).toEqual([
      { kind: 'del', text: 'If you answered yes' },
      { kind: 'ins', text: 'Thinking about your answer' },
      { kind: 'same', text: 'to the last question, tell us why.' },
    ])
  })
  it('keeps line breaks', () => {
    const parts = wordDiff('Hello there.\n\nBye now.', 'Hello there.\n\nGoodbye now.')
    expect(parts.map((p) => p.text).join('|')).toBe('Hello there.\n\n|Bye|Goodbye|now.')
  })
})
