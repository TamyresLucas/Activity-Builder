import { describe, expect, it } from 'vitest'
import { UPCOMING_INTERVIEWS, whenIn } from '../upcomingInterviews'

describe("an upcoming interview's time", () => {
  const evening = { start: '2027-01-08T01:30:00Z', minutes: 60 }
  it('is in the timezone picked, its day too', () => {
    expect(whenIn('America/Toronto', evening)).toBe('Jan 7, 2027 · 8:30-9:30pm EST')
    expect(whenIn('America/Sao_Paulo', evening)).toBe('Jan 7, 2027 · 10:30-11:30pm GMT-3')
    expect(whenIn('Europe/London', evening)).toBe('Jan 8, 2027 · 1:30-2:30am GMT')
  })
  it('says am and pm when it crosses noon', () => {
    expect(whenIn('Europe/London', { start: '2027-01-05T11:30:00Z', minutes: 60 })).toBe('Jan 5, 2027 · 11:30am-12:30pm GMT')
  })
  it('comes soonest first', () => {
    const starts = UPCOMING_INTERVIEWS.map((i) => i.start)
    expect(starts).toEqual([...starts].sort())
  })
})
