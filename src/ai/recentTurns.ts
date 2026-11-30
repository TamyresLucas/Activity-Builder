import type { Content } from '@google/genai'

/**
 * The server refuses a conversation of more than 100 parts (`MAX_CONTENTS` in api/chat.ts), before any model or log sees it, and the chat then says only "The AI didn't answer". Each turn
 * adds several parts (the message, the tool calls, their results, the reply), so a long chat failed on every message (Tamy, 2026-11-30: "I am only getting The AI didn't answer").
 * Both chats send the plan or the study with every turn, so the older turns are not needed: only the recent ones are sent, cut where a researcher's message starts, so a tool call is
 * never separated from its result. The full history stays in the chat.
 */
export const MAX_SENT_PARTS = 80

/** A researcher's message: a user part with text and no tool results. */
const startsATurn = (c: Content) => c.role === 'user' && (c.parts ?? []).some((p) => p.text) && !(c.parts ?? []).some((p) => p.functionResponse)

export function recentTurns(history: Content[], max = MAX_SENT_PARTS): Content[] {
  if (history.length <= max) return history
  for (let i = history.length - max; i < history.length; i++) if (startsATurn(history[i])) return history.slice(i)
  // A single turn longer than the limit (never seen): its last researcher message onwards.
  const last = history.findLastIndex(startsATurn)
  return last > 0 ? history.slice(last) : history.slice(-max)
}
