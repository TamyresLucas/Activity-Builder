/**
 * Telling a daily limit from a short rate limit, and when it resets, from what the providers say. A daily limit is the one the researcher can only wait out:
 * the UI then says when AI will be available again instead of "try again in a moment".
 */

/** A wait this long is not a per-minute rate limit. */
const DAILY_MIN_WAIT_MS = 30 * 60 * 1000

/** Gemini's 429 says how long until the quota is back ("Please retry in 6h57m36.3s"), and names a per-day quota in its details. Returns when it resets, or null for a short rate limit. */
export function geminiDailyReset(errorText: string, now = Date.now()): number | null {
  const wait = errorText.match(/retry in (?:(\d+)h)?(?:(\d+)m)?(?:(\d+(?:\.\d+)?)s)?/i)
  const waitMs = wait ? ((Number(wait[1] ?? 0) * 60 + Number(wait[2] ?? 0)) * 60 + Number(wait[3] ?? 0)) * 1000 : 0
  const perDay = /PerDay/i.test(errorText)
  if (waitMs >= DAILY_MIN_WAIT_MS) return now + waitMs
  // A per-day quota with no usable wait: the free tier resets at midnight Pacific time.
  return perDay ? nextMidnight('America/Los_Angeles', now) : null
}

/**
 * OpenRouter's free models share one daily allowance ("free-models-per-day"); its 429 carries when it resets (X-RateLimit-Reset, in milliseconds), in a header
 * or in the error's metadata. Returns when it resets, or null for a short rate limit.
 */
export function openRouterDailyReset(bodyText: string, headers: { get(name: string): string | null }, now = Date.now()): number | null {
  if (!/per-day/i.test(bodyText)) return null
  let fromBody: unknown
  try {
    fromBody = (JSON.parse(bodyText) as { error?: { metadata?: { headers?: Record<string, string> } } }).error?.metadata?.headers?.['X-RateLimit-Reset']
  } catch {
    /* not JSON: the header or the default below */
  }
  const reset = Number(headers.get('x-ratelimit-reset') ?? fromBody)
  return Number.isFinite(reset) && reset > now ? reset : nextMidnight('UTC', now)
}

/**
 * Groq's 429 names the limit that was hit ("... on requests per day (RPD)" or "tokens per day (TPD)") and says how long to wait in Retry-After (seconds). A per-day limit is the
 * one to wait out: it resets in the Retry-After time when that is long, else at midnight UTC. Returns when it resets, or null for a short per-minute limit.
 */
export function groqDailyReset(bodyText: string, headers: { get(name: string): string | null }, now = Date.now()): number | null {
  if (!/per day|\(RPD\)|\(TPD\)/i.test(bodyText)) return null
  const wait = Number(headers.get('retry-after')) * 1000
  return Number.isFinite(wait) && wait >= DAILY_MIN_WAIT_MS ? now + wait : nextMidnight('UTC', now)
}

/** The next midnight in a time zone, as milliseconds since the epoch (the zone's offset is found from how it formats the current time). */
export function nextMidnight(timeZone: string, now = Date.now()): number {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(now).map((p) => [p.type, p.value]))
  const local = Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day), Number(parts.hour), Number(parts.minute), Number(parts.second))
  const sinceMidnight = local - Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day))
  return now + (24 * 60 * 60 * 1000 - sinceMidnight)
}
