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
    expect(toRespondentActivity({ ...activity, options: { ...activity.options, recordVideo: false } }).options).not.toHaveProperty('recordVideo')
  })
})
