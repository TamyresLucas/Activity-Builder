import { describe, expect, it } from 'vitest'
import { actionFirst } from '../actionFirst'

describe('review notes lead with the action (Tamy, 2026-12-01)', () => {
  it('moves the action ahead of the reason', () => {
    expect(actionFirst('‘You mentioned’ assumes an earlier answer, but every respondent sees every question. Reword it so it doesn’t rely on a prior answer.')).toBe(
      'Reword it so it doesn’t rely on a prior answer. ‘You mentioned’ assumes an earlier answer, but every respondent sees every question.',
    )
    expect(actionFirst('Options 1 and 2 overlap at 25. Rephrase the ranges so each answer fits exactly one option, or merge them.')).toBe(
      'Rephrase the ranges so each answer fits exactly one option, or merge them. Options 1 and 2 overlap at 25.',
    )
  })
  it('leaves a note that already leads with the action, or has none', () => {
    expect(actionFirst('Remove the duplicate “Price” and “price” options so respondents can tell them apart.')).toBe('Remove the duplicate “Price” and “price” options so respondents can tell them apart.')
    expect(actionFirst('Combining keeps Option 1 and removes the repeats.')).toBe('Combining keeps Option 1 and removes the repeats.')
  })
})
