import { useSyncExternalStore } from 'react'

const LIMIT_KEY = 'activity-builder:ai-daily-limit:v1'

/** The AI service's daily limit is out until this time (milliseconds since the epoch), kept across reloads; null when it is not. */
const loadLimit = (): number | null => {
  try {
    const at = Number(localStorage.getItem(LIMIT_KEY))
    return at > Date.now() ? at : null
  } catch {
    return null
  }
}
const saveLimit = (at: number | null) => {
  try {
    if (at === null) localStorage.removeItem(LIMIT_KEY)
    else localStorage.setItem(LIMIT_KEY, String(at))
  } catch {
    /* storage can be blocked: the notice just won't survive a reload */
  }
}

/** The last thing the AI service said: null while it answers, else why it couldn't (the error code from `api/chat`, or 'unreachable'). */
let problem: string | null = null
let limitUntil: number | null = loadLimit()
let limitTimer: number | undefined
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

const set = (next: string | null) => {
  if (next === problem) return
  problem = next
  emit()
}

/** Remembers when the daily limit resets, and lifts it by itself at that moment. */
const setLimit = (at: number | null) => {
  limitUntil = at
  saveLimit(at)
  window.clearTimeout(limitTimer)
  if (at !== null) {
    limitTimer = window.setTimeout(() => setLimit(null), Math.max(0, at - Date.now()) + 1000)
  }
  emit()
}
if (limitUntil !== null) setLimit(limitUntil)

/** Called after every AI request: a good answer clears the notice (and any daily limit), a failure sets it. */
export const noteAiResult = (error?: unknown) => {
  if (error === undefined) {
    if (limitUntil !== null) setLimit(null)
    return set(null)
  }
  const resetAt = (error as { resetAt?: unknown } | null)?.resetAt
  if (error instanceof Error && error.message === 'daily_limit' && typeof resetAt === 'number') setLimit(resetAt)
  set(error instanceof Error ? error.message : 'unreachable')
}

/** An error for a reply the server function refused: the code it gave, and when the daily limit resets if that is the reason. */
/** The last AI call failed (the service is unreachable or refused): work that only polishes what is already usable skips its calls instead of retrying through pauses. */
export const aiFailingNow = () => problem !== null

export const aiError = (reply: { error?: string; resetAt?: number }) => Object.assign(new Error(reply.error ?? 'upstream_failed'), reply.resetAt === undefined ? {} : { resetAt: reply.resetAt })

/** When AI is available again, in the researcher's own time zone ("October 17, 3:00 AM PDT"). */
export const formatReset = (at: number) => new Intl.DateTimeFormat(undefined, { month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' }).format(at)

const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}

/** Whether the daily AI limit is out right now (for code that is not a component). */
export const aiLimitedNow = () => limitUntil !== null && limitUntil > Date.now()

/** When the daily AI limit resets, or null while it has not been reached. */
export function useAiLimit(): number | null {
  return useSyncExternalStore(subscribe, () => limitUntil)
}

/** Plain words for the researcher when the AI can't answer, or null when it can. Everything that isn't AI (editing, the checks, the score) keeps working. */
export function useAiNotice(): string | null {
  const code = useSyncExternalStore(subscribe, () => problem)
  if (code === null) return null
  if (code === 'daily_limit' && limitUntil !== null) return `The daily AI limit has been reached. AI will be available again on ${formatReset(limitUntil)}. You can keep editing: the checks above and the score don’t need it.`
  const why =
    code === 'rate_limited' ? 'is receiving too many requests right now' : code === 'busy' ? 'is overloaded at the moment' : code === 'not_configured' ? 'isn’t set up (no API key)' : code === 'key_rejected' || code === 'model_unavailable' ? 'rejected the request' : 'can’t be reached'
  return `The AI service ${why}. You can keep editing: the checks above and the score don’t need it.`
}
