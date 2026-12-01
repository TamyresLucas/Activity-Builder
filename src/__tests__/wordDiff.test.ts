import { describe, expect, it } from 'vitest'
import { listRows, wordDiff } from '../wordDiff'

const read = (before: string, after: string) => wordDiff(before, after).map((p) => `${p.space ? ' ' : ''}${p.kind === 'del' ? `-[${p.text}]` : p.kind === 'ins' ? `+[${p.text}]` : p.text}`).join('')

describe('a rewording read inline', () => {
  it('marks only the words that change, removed first', () => {
    expect(read('If you answered yes to the last question, tell us why.', 'Thinking about your answer to the last question, tell us why.')).toBe(
      '-[If you answered yes] +[Thinking about your answer] to the last question, tell us why.',
    )
  })
  it('keeps the numbers an option range shares', () => {
    expect(read('18 to 25', '18–24')).toBe('18 -[to 25] +[–24]')
  })
  it('marks only the punctuation that changes', () => {
    expect(read('Thanks for joining!', 'Thanks for joining.')).toBe('Thanks for joining-[!]+[.]')
  })
})

describe('a proposed list of answer options', () => {
  it('drops duplicates and blanks as removed rows', () => {
    expect(listRows(['Price', 'price ', '', 'Other'], ['Price', 'Other'])).toEqual([
      { kind: 'same', index: 0 },
      { kind: 'del', index: 1 },
      { kind: 'del', index: 2 },
      { kind: 'same', index: 3 },
    ])
  })
  it('shows a replaced option in its own row, and a new one where it falls', () => {
    expect(listRows(['18 to 25', '25-34', '35-44'], ['18–24', '25–34', '35–44', '45 or older'])).toEqual([
      { kind: 'change', index: 0, to: '18–24' },
      { kind: 'change', index: 1, to: '25–34' },
      { kind: 'change', index: 2, to: '35–44' },
      { kind: 'ins', text: '45 or older' },
    ])
  })
})
