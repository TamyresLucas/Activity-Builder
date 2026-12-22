import { describe, expect, it } from 'vitest'
import { activityReducer } from '../state/activityReducer'
import type { Activity } from '../types'

const study = (local: string, completedAt?: string) =>
  ({ updatedAt: 'then', completedAt, questions: [{ id: 'q', text: 'Q?', stimulus: { name: 'ad.mp4', size: '1 MB', kind: 'video', local } }] }) as unknown as Activity

describe('a video kept in this browser', () => {
  it('gets its object URL back without counting as an edit', () => {
    const next = activityReducer({ activity: study('k1', '2026-12-20'), past: [] }, { type: 'SET_STIMULUS_URL', id: 'q', local: 'k1', url: 'blob:x' }).activity
    expect(next.questions[0].stimulus?.url).toBe('blob:x')
    expect(next.updatedAt).toBe('then')
    expect(next.completedAt).toBe('2026-12-20')
  })
  it('is left alone when the stimulus is another video now', () => {
    const before = { activity: study('k2'), past: [] }
    expect(activityReducer(before, { type: 'SET_STIMULUS_URL', id: 'q', local: 'k1', url: 'blob:x' })).toBe(before)
  })
})
