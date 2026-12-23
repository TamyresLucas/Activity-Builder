import { existsSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { usabilitySeedActivity, withThirdFollowUp } from '../data/seed'
import { estimateMinutes } from '../methods'
import { publishBlocked } from '../studyStatus'
import { MAX_STIMULUS_CHARS, toRespondentActivity } from '../respondentLink'

describe('the usability test study (Zolin and Tamy, 2026-12-18)', () => {
  const a = usabilitySeedActivity()

  it('has three questions: an open end, a select multiple on an image and a select one on a video (Tamy, 2026-12-23)', () => {
    expect(a.method).toBe('ai-interview')
    expect(a.name).not.toMatch(/follow-up|usability/i)
    expect(a.questions.map((q) => [q.kind, q.stimulus?.kind])).toEqual([['open-end', undefined], ['select-multiple', 'image'], ['select-one', 'video']])
    expect(a.questions[1].options).toHaveLength(4)
    expect(a.questions[1].options.at(-1)).toBe('None of the above')
    expect(a.questions[2].options).toHaveLength(3)
  })

  it('plays a video served with the app, which the respondent link carries', () => {
    const url = a.questions[2].stimulus!.url!
    expect(existsSync(`public${new URL(url).pathname}`)).toBe(true)
    expect(toRespondentActivity(a).questions[2].stimulus?.url).toBe(url)
  })

  it('shows an image stimulus on one question, small enough for the respondent link', () => {
    const withImage = a.questions.filter((q) => q.stimulus?.kind === 'image')
    expect(withImage).toHaveLength(1)
    expect(withImage[0].stimulus!.url!.length).toBeLessThan(MAX_STIMULUS_CHARS)
    expect(toRespondentActivity(a).questions.find((q) => q.id === withImage[0].id)?.stimulus?.url).toBe(withImage[0].stimulus!.url)
  })

  it('asks follow-ups only on the open end, records video and is long enough to be published (three follow-ups bring it to the 5-minute minimum)', () => {
    expect(a.questions.map((q) => q.followUps)).toEqual([3, 0, 0])
    expect(a.options.recordVideo).toBe(true)
    expect(a.welcome).not.toMatch(/follow-up/i)
    expect(estimateMinutes(a)).toBe(5)
    expect(a.welcome).toContain('about 5 minutes')
    expect(publishBlocked(a)).toBeFalsy()
  })

  it('gives a copy saved with two follow-ups the third, once, and keeps its other edits', () => {
    const old = { ...a, name: 'My coffee study', welcome: a.welcome!.replace('5 minutes', '4 minutes'), questions: a.questions.map((q) => (q.id === 'c0' ? { ...q, followUps: 2 } : q)) }
    const fixed = withThirdFollowUp(old)
    expect(fixed).toEqual({ ...a, name: 'My coffee study' })
    const chosen = { ...fixed, questions: old.questions }
    expect(withThirdFollowUp(chosen)).toBe(chosen)
  })
})
