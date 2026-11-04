import { describe, expect, it } from 'vitest'
import { tidy, usable } from '../suggestionText'
import { finding } from '../quality/rules/helpers'
import { normalizeMessages } from '../ai/wording'
import { seedActivity } from '../data/seed'

describe('what the AI offers to write is clean and fits the field', () => {
  it('removes stray spaces and doubled punctuation, keeping line breaks and an ellipsis', () => {
    expect(tidy('Thanks for joining  your experience with .  This  works ,fine.')).toBe('Thanks for joining your experience with. This works,fine.')
    expect(tidy('One. \n\n  Two...  ')).toBe('One.\n\nTwo...')
    expect(tidy('Really,, yes..')).toBe('Really, yes.')
  })

  it('does not offer a text over its field’s limit', () => {
    expect(usable('welcome', 'x'.repeat(4000))).toHaveLength(4000)
    expect(usable('welcome', 'x'.repeat(4001))).toBeUndefined()
    expect(usable('goodbye', 'x'.repeat(4000))).toHaveLength(4000)
    expect(usable('option', 'x'.repeat(251))).toBeUndefined()
  })

  it('a finding’s suggestion and whole-text replacement are tidied, and dropped when too long', () => {
    const f = finding({ rule: 'QLT-AI', category: 'quality', impact: 'low', target: 'welcome', part: 'body', headline: 'h', about: 'a', fix: 'welcome', suggestion: { field: 'welcome', value: 'Hi  there .', label: 'x' }, inline: { text: 'Hi', replacement: 'Hi  there .', primary: true } })
    expect(f.suggestion?.value).toBe('Hi there.')
    expect(f.inline?.replacement).toBe('Hi there.')
    const long = 'y'.repeat(4001)
    const g = finding({ rule: 'QLT-AI', category: 'quality', impact: 'low', target: 'welcome', part: 'body', headline: 'h', about: 'a', fix: 'welcome', suggestion: { field: 'welcome', value: long, label: 'x' }, inline: { text: 'Hi', replacement: long, primary: true } })
    expect(g.suggestion).toBeUndefined()
    expect(g.inline?.replacement).toBeUndefined()
  })

  it('a message review keeps no suggestion over the welcome limit and cleans the rest', () => {
    const review = normalizeMessages({ welcome: { note: 'Use a warmer welcome.', suggestion: 'z'.repeat(4020) }, goodbye: { note: 'Say what happens next.', suggestion: 'Thank you  so much .' } }, seedActivity())
    expect(review.welcome?.suggestion).toBeUndefined()
    expect(review.goodbye?.suggestion).toBe('Thank you so much.')
  })
})
