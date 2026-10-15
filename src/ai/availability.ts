import { useSyncExternalStore } from 'react'

/** The last thing the AI service said: null while it answers, else why it couldn't (the error code from `api/chat`, or 'unreachable'). */
let problem: string | null = null
const listeners = new Set<() => void>()

const set = (next: string | null) => {
  if (next === problem) return
  problem = next
  listeners.forEach((l) => l())
}

/** Called after every AI request: a good answer clears the notice, a failure sets it. */
export const noteAiResult = (error?: unknown) => set(error === undefined ? null : error instanceof Error ? error.message : 'unreachable')

const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}

/** Plain words for the researcher when the AI can't answer, or null when it can. Everything that isn't AI (editing, the checks, the score) keeps working. */
export function useAiNotice(): string | null {
  const code = useSyncExternalStore(subscribe, () => problem)
  if (code === null) return null
  const why =
    code === 'rate_limited' ? 'is receiving too many requests right now' : code === 'busy' ? 'is overloaded at the moment' : code === 'not_configured' ? 'isn’t set up (no API key)' : code === 'key_rejected' || code === 'model_unavailable' ? 'rejected the request' : 'can’t be reached'
  return `The AI service ${why}. You can keep editing: the checks above and the score don’t need it.`
}
