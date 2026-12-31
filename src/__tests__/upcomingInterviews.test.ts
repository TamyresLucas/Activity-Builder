import { describe, expect, it } from 'vitest'
import { timezoneName, timezones, UPCOMING_INTERVIEWS, whenIn } from '../upcomingInterviews'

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

describe('the timezone selector', () => {
  it("starts with the researcher's own timezone, without repeating it", () => {
    expect(timezones('Asia/Tokyo')).toEqual(['Asia/Tokyo', 'America/Toronto', 'America/Sao_Paulo', 'Europe/London'])
    expect(timezones('Europe/London')).toEqual(['Europe/London', 'America/Toronto', 'America/Sao_Paulo'])
  })
  it('names a timezone by its city and offset, for the time of year', () => {
    const [winter, summer] = [new Date('2027-01-05T12:00:00Z'), new Date('2027-07-05T12:00:00Z')]
    expect(timezoneName('America/Toronto', winter)).toBe('Toronto (EST, GMT-5)')
    expect(timezoneName('America/Toronto', summer)).toBe('Toronto (EDT, GMT-4)')
    expect(timezoneName('America/Sao_Paulo', winter)).toBe('São Paulo (GMT-3)')
    expect(timezoneName('Europe/London', winter)).toBe('London (GMT)')
    expect(timezoneName('Asia/Kolkata', winter)).toBe('Kolkata (GMT+5:30)')
    expect(timezoneName('Asia/Calcutta', winter)).toBe('Kolkata (GMT+5:30)')
    expect(timezoneName('UTC', winter)).toBe('UTC (GMT)')
  })
})
