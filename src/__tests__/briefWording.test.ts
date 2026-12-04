import { describe, expect, it } from 'vitest'
import { briefWording } from '../ai/useGeminiChat'
import type { Activity } from '../types'
import type { FixResult } from '../ai/fix'

const activity = { goal: 'Understand why subscribers stay.', audienceDescription: 'Adults who subscribe.' } as Activity
const fixWith = (result: FixResult | null | Error) => async () => {
  if (result instanceof Error) throw result
  return result
}

// A review note on the research goal or the audience profile with no rewording gets one before the step shows, so the Summary card shows the change (Tamy, 2026-12-04).
describe('briefWording', () => {
  it('returns the rewritten goal', async () => {
    expect(await briefWording(activity, 'goal', 'State the decision.', fixWith({ kind: 'meta', field: 'goal', value: 'Understand why subscribers stay, to decide which retention offers to test.' }))).toBe('Understand why subscribers stay, to decide which retention offers to test.')
  })
  it('returns the rewritten audience profile', async () => {
    expect(await briefWording(activity, 'audience', 'Name who to leave out.', fixWith({ kind: 'meta', field: 'audienceDescription', value: 'Adults who subscribe, not employees.' }))).toBe('Adults who subscribe, not employees.')
  })
  it('gives nothing when the rewrite is for another field, unchanged, missing or the AI fails', async () => {
    expect(await briefWording(activity, 'goal', 'x', fixWith({ kind: 'meta', field: 'audienceDescription', value: 'Other' }))).toBeUndefined()
    expect(await briefWording(activity, 'goal', 'x', fixWith({ kind: 'meta', field: 'goal', value: activity.goal }))).toBeUndefined()
    expect(await briefWording(activity, 'goal', 'x', fixWith(null))).toBeUndefined()
    expect(await briefWording(activity, 'goal', 'x', fixWith(new Error('offline')))).toBeUndefined()
  })
  it('asks nothing for an empty text', async () => {
    let asked = false
    await briefWording({ ...activity, goal: ' ' }, 'goal', 'x', async () => ((asked = true), null))
    expect(asked).toBe(false)
  })
})
