import { describe, expect, it } from 'vitest'
import { geminiDailyReset, nextMidnight, openRouterDailyReset } from '../server/limits.ts'

const NOW = Date.UTC(2026, 9, 16, 14, 0, 0) // 16 Oct 2026, 14:00 UTC
const headers = (values: Record<string, string> = {}) => ({ get: (name: string) => values[name.toLowerCase()] ?? null })

describe('geminiDailyReset', () => {
  it('reads the wait Google gives for a daily quota', () => {
    expect(geminiDailyReset('Quota exceeded for metric: generate_content_free_tier_requests, limit: 20\nPlease retry in 6h57m36.34s.', NOW)).toBe(NOW + (6 * 3600 + 57 * 60 + 36.34) * 1000)
    expect(geminiDailyReset('Please retry in 7h28.5s', NOW)).toBe(NOW + (7 * 3600 + 28.5) * 1000)
  })

  it('does not treat a short wait as a daily limit', () => {
    expect(geminiDailyReset('Please retry in 25.4s.', NOW)).toBeNull()
    expect(geminiDailyReset('Please retry in 4m10s', NOW)).toBeNull()
    expect(geminiDailyReset('status 429', NOW)).toBeNull()
  })

  it('falls back to midnight Pacific time for a per-day quota with no usable wait', () => {
    // 14:00 UTC is 07:00 in Pacific daylight time: 17 hours to midnight.
    expect(geminiDailyReset('Quota exceeded: GenerateRequestsPerDayPerProjectPerModel-FreeTier', NOW)).toBe(NOW + 17 * 3600 * 1000)
  })
})

describe('openRouterDailyReset', () => {
  const body = (reset?: string) => JSON.stringify({ error: { message: 'Rate limit exceeded: free-models-per-day.', code: 429, metadata: { headers: reset ? { 'X-RateLimit-Reset': reset } : {} } } })

  it('uses the reset time the response gives, from the header or the error', () => {
    expect(openRouterDailyReset(body(), headers({ 'x-ratelimit-reset': String(NOW + 5000) }), NOW)).toBe(NOW + 5000)
    expect(openRouterDailyReset(body(String(NOW + 9000)), headers(), NOW)).toBe(NOW + 9000)
  })

  it('falls back to midnight UTC when it gives none, and ignores a time already past', () => {
    expect(openRouterDailyReset(body(), headers(), NOW)).toBe(NOW + 10 * 3600 * 1000)
    expect(openRouterDailyReset(body(String(NOW - 1000)), headers(), NOW)).toBe(NOW + 10 * 3600 * 1000)
  })

  it('is null for a short rate limit', () => {
    expect(openRouterDailyReset(JSON.stringify({ error: { message: 'Rate limit exceeded: free-models-per-min.' } }), headers(), NOW)).toBeNull()
    expect(openRouterDailyReset('', headers(), NOW)).toBeNull()
  })
})

describe('nextMidnight', () => {
  it('counts to midnight in the given zone', () => {
    expect(nextMidnight('UTC', NOW)).toBe(NOW + 10 * 3600 * 1000)
    expect(nextMidnight('America/Los_Angeles', NOW)).toBe(NOW + 17 * 3600 * 1000)
  })
})
