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
})
