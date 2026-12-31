import { describe, expect, it } from 'vitest'
import { canJoin, timeToJoin, timezoneName, timezones, upcomingInterviews, whenIn } from '../upcomingInterviews'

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
  it('comes soonest first, with only the first one about to start, whatever the time', () => {
    for (const time of ['2026-12-31T19:00:00Z', '2026-12-31T19:04:59Z', '2026-12-31T23:52:00Z', '2027-02-27T00:01:00Z']) {
      const now = Date.parse(time)
      const interviews = upcomingInterviews(now)
      const starts = interviews.map((i) => i.start)
      expect(starts).toEqual([...starts].sort())
      expect(Date.parse(starts[0])).toBeGreaterThan(now)
      expect(interviews.map((i) => timeToJoin(i, now))).toEqual([true, false, false, false])
    }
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

describe('time to join', () => {
  const interview = { start: '2027-01-05T19:00:00Z', minutes: 60 }
  const at = (time: string) => timeToJoin(interview, Date.parse(`2027-01-05T${time}Z`))
  it('is from 15 minutes before the start until the end', () => {
    expect(['18:44:59', '18:45:00', '19:00:00', '19:59:59', '20:00:00'].map(at)).toEqual([false, true, true, true, false])
  })
})

describe('joining an interview', () => {
  it('is for its moderator, and for an invited observer or guest', () => {
    expect(canJoin({ moderator: 'You' })).toBe(true)
    expect(canJoin({ moderator: 'Ana Souza', invitedAs: 'observer' })).toBe(true)
    expect(canJoin({ moderator: 'Ana Souza', invitedAs: 'guest' })).toBe(true)
    expect(canJoin({ moderator: 'Ana Souza' })).toBe(false)
  })
})
