import { describe, expect, it } from 'vitest'
import { decodeActivity, encodeActivity, toRespondentActivity } from '../respondentLink'
import { seedActivity } from '../data/seed'

describe('respondent link', () => {
  it('carries a built activity to the Respondent Experience and back', async () => {
    const activity = seedActivity()
    const r = toRespondentActivity(activity)
    expect(r.questions.map((q) => q.id)).toEqual(activity.questions.map((q) => q.id))
    expect(await decodeActivity(await encodeActivity(r))).toEqual(r)
  })

  it('says whether the interview records video, so the device check shows the camera', () => {
    const activity = seedActivity()
    expect(toRespondentActivity({ ...activity, options: { ...activity.options, recordVideo: true } }).options.recordVideo).toBe(true)
    expect(toRespondentActivity({ ...activity, options: { ...activity.options, recordVideo: false } }).options.recordVideo).toBe(false)
  })

  it('lets an open-ended question flip the camera only where the study records video and allows phones', () => {
    const activity = seedActivity()
    const open = activity.questions.find((q) => q.kind === 'open-end')!
    const questions = activity.questions.map((q) => (q.id === open.id ? { ...q, cameraFlip: true } : q))
    const flips = (options: Partial<typeof activity.options>) =>
      toRespondentActivity({ ...activity, questions, options: { ...activity.options, ...options } }).questions.find((q) => q.id === open.id)?.cameraFlip
    expect(flips({ recordVideo: true, mobile: true })).toBe(true)
    expect(flips({ recordVideo: false, mobile: true })).toBeUndefined()
    expect(flips({ recordVideo: true, mobile: false })).toBeUndefined()
  })
})
