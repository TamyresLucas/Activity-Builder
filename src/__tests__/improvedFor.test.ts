import { describe, expect, it } from 'vitest'
import { improvedFor } from '../improvements'

describe('the Inferred tag on improved content', () => {
  const improvements = { goal: { original: 'a', improved: 'Better goal', reason: 'Clearer.' } }
  it('shows while the text is still the improved one', () => {
    expect(improvedFor(improvements, 'goal', 'Better goal')?.original).toBe('a')
  })
  it('goes once the researcher edits the text, or when there is none', () => {
    expect(improvedFor(improvements, 'goal', 'Better goal, edited')).toBeUndefined()
    expect(improvedFor(improvements, 'welcome', 'x')).toBeUndefined()
  })
})
