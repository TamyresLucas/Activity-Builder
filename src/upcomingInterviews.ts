/**
 * The project's live interviews coming up, soonest first. Placeholder rows for the Meal kit retention project (Tamy, 2026-12-31), as its past ones are: the prototype holds no live sessions.
 * With none, the Overview's card shows its empty state.
 */
export interface UpcomingInterview {
  /** The session's own ID, in the same placeholder format as a past one's. */
  id: string
  study: string
  /** When it starts, in UTC, so it can be shown in any timezone. */
  start: string
  minutes: number
  respondent: string
  market: 'US' | 'BR'
  language: 'English' | 'Spanish' | 'Portuguese'
  moderator: string
  /** What the researcher was invited as, to an interview someone else moderates. */
  invitedAs?: 'observer' | 'guest'
}

/** When the placeholder ones start: the first 5 to 10 minutes from now, on a round time, so there is always one to join (Tamy, 2026-12-31); the others on the days after it. */
function startsFrom(now: number) {
  const soon = new Date(Math.ceil(now / 300_000 + 1) * 300_000)
  const later = (days: number, hour: number, minute = 0) => new Date(Date.UTC(soon.getUTCFullYear(), soon.getUTCMonth(), soon.getUTCDate() + days, hour, minute)).toISOString()
  return [soon.toISOString(), later(1, 14), later(3, 1, 30), later(3, 16)]
}

const SAMPLES: Omit<UpcomingInterview, 'start'>[] = [
  { id: 'INT-1214', study: 'Pausing a Subscription', minutes: 60, respondent: 'Alicia F.', market: 'US', language: 'English', moderator: 'You' },
  { id: 'INT-1216', study: 'Weekly Menu Choice', minutes: 45, respondent: 'Bruno S.', market: 'BR', language: 'Portuguese', moderator: 'Ana Souza' },
  { id: 'INT-1219', study: 'Reasons for Cancelling', minutes: 60, respondent: 'Hector V.', market: 'US', language: 'Spanish', moderator: 'You' },
  { id: 'INT-1222', study: 'Price and Value', minutes: 45, respondent: 'Grace T.', market: 'US', language: 'English', moderator: 'Priya Nair', invitedAs: 'observer' },
]

/** Whether the researcher can join: they moderate the interview, or were invited to it as an observer or guest; otherwise they can ask to (Tamy, 2026-12-31). */
export const canJoin = ({ moderator, invitedAs }: Pick<UpcomingInterview, 'moderator' | 'invitedAs'>) => moderator === 'You' || !!invitedAs

/** How long before its start an interview is close enough for joining it to be the thing to do. */
const JOIN_MINUTES = 15

/** Whether it is time to join: from 15 minutes before the start until the end (Tamy, 2026-12-31: primary "when the time is very close"). */
export function timeToJoin({ start, minutes }: Pick<UpcomingInterview, 'start' | 'minutes'>, now: number): boolean {
  const from = Date.parse(start)
  return now >= from - JOIN_MINUTES * 60_000 && now < from + minutes * 60_000
}

/** The interviews coming up at this time, soonest first. */
export const upcomingInterviews = (now: number): UpcomingInterview[] => SAMPLES.map((s, i) => ({ ...s, start: startsFrom(now)[i] }))

/** The project's live studies and people, to pick an interview's study and moderator from. Placeholders too. */
export const STUDIES = ['Family Plan Needs', 'First Box Experience', 'Pausing a Subscription', 'Price and Value', 'Reasons for Cancelling', 'Skipped Deliveries', 'Weekly Menu Choice', 'Win-Back Offers']
export const MODERATORS = ['You', 'Ana Souza', 'Mark Lee', 'Priya Nair', 'Tom Becker']

/** The timezones to pick from besides the researcher's own: the project's. */
const PROJECT_TIMEZONES = ['America/Toronto', 'America/Sao_Paulo', 'Europe/London']

/** The researcher's own timezone, from their device, first; then the project's. The first one is the one to start with (Tamy, 2026-12-31). */
export function timezones(own: string | undefined = Intl.DateTimeFormat().resolvedOptions().timeZone): string[] {
  return [...new Set([own || PROJECT_TIMEZONES[0], ...PROJECT_TIMEZONES])]
}

const zonePart = (timezone: string, at: Date, timeZoneName: 'short' | 'shortOffset') =>
  // Browsers write London's as "GMT+0".
  (new Intl.DateTimeFormat('en-US', { timeZone: timezone, timeZoneName }).formatToParts(at).find((p) => p.type === 'timeZoneName')?.value ?? '').replace(/^GMT[+-]0$/, 'GMT')

/** Cities whose code drops an accent, or that browsers still list under an old name. */
const CITIES: Record<string, string> = { 'Sao Paulo': 'São Paulo', Bogota: 'Bogotá', Calcutta: 'Kolkata', Katmandu: 'Kathmandu', Kiev: 'Kyiv', Rangoon: 'Yangon', Saigon: 'Ho Chi Minh City' }

/** "Toronto (EST, GMT-5)": a timezone's city, its short name when it has one, and its offset on that day. */
export function timezoneName(timezone: string, at = new Date()): string {
  const city = timezone.split('/').pop()!.replaceAll('_', ' ')
  const details = [...new Set([zonePart(timezone, at, 'short'), zonePart(timezone, at, 'shortOffset')])].filter((d) => d && d !== city)
  return `${CITIES[city] ?? city}${details.length ? ` (${details.join(', ')})` : ''}`
}

/** "Jan 5, 2027 · 2:00-3:00pm EST": the day and time of an interview in a timezone, written as the past ones are. */
export function whenIn(timezone: string, { start, minutes }: Pick<UpcomingInterview, 'start' | 'minutes'>): string {
  const from = new Date(start)
  const to = new Date(from.getTime() + minutes * 60_000)
  const part = (d: Date, options: Intl.DateTimeFormatOptions, type: Intl.DateTimeFormatPartTypes) => new Intl.DateTimeFormat('en-US', { timeZone: timezone, ...options }).formatToParts(d).find((p) => p.type === type)?.value ?? ''
  const clock = (d: Date) => {
    const time: Intl.DateTimeFormatOptions = { hour: 'numeric', minute: '2-digit', hour12: true }
    return { at: `${part(d, time, 'hour')}:${part(d, time, 'minute')}`, half: part(d, time, 'dayPeriod').toLowerCase() }
  }
  const [a, b] = [clock(from), clock(to)]
  const day = from.toLocaleDateString('en-US', { timeZone: timezone, month: 'short', day: 'numeric', year: 'numeric' })
  return `${day} · ${a.at}${a.half === b.half ? '' : a.half}-${b.at}${b.half} ${zonePart(timezone, from, 'short')}`
}
