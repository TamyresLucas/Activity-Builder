import { describe, expect, it } from 'vitest'
import { labelledLines } from '../components/LabelledLines'

describe('labelledLines', () => {
  it('splits labelled lines into label and body, with their offsets', () => {
    const text = 'Decision: Keep subscribers (assumed, confirm).\nListen for: What keeps them.'
    const lines = labelledLines(text)!
    expect(lines.map((l) => l.label)).toEqual(['Decision', 'Listen for'])
    expect(lines[1].body).toBe('What keeps them.')
    expect(text.slice(lines[1].bodyStart, lines[1].bodyStart + 4)).toBe('What')
  })
  it('leaves free text alone', () => {
    expect(labelledLines('New grocery checkout is planned for a March launch. Participants receive a $10 gift card.')).toBeNull()
    expect(labelledLines('Note: one label only.\nThe rest is prose.')).toBeNull()
  })
  it('does not take a sentence with a colon for a label', () => {
    const lines = labelledLines('Decision: a.\nTerms: b.\nWe found this, in short: nothing.')!
    expect(lines[2].label).toBeUndefined()
  })
})
