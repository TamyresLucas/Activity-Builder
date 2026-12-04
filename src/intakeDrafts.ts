import type { IntakeSnapshot } from './ai/useIntake'

/**
 * The New study chats of studies still in it, by the Draft study's id (Tamy, 2026-12-04: a new study is listed as a Draft from its first message, and clicking it while it is still in the
 * chat shows the chat again). Kept in memory and saved, so they are there after a reload; a chat too big to save stays for this visit only.
 */
const KEY = 'activity-builder:intake-drafts:v1'

let chats: Record<string, IntakeSnapshot> | null = null

function all(): Record<string, IntakeSnapshot> {
  if (chats) return chats
  try {
    chats = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, IntakeSnapshot>
  } catch {
    chats = {}
  }
  return chats
}

function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(all()))
  } catch {
    /* too big or private mode: kept in memory for this visit */
  }
}

/** The chat a Draft study was left in, if any. */
export const draftChat = (id: string): IntakeSnapshot | undefined => all()[id]

export function saveDraftChat(id: string, chat: IntakeSnapshot) {
  all()[id] = chat
  save()
}

/** The study was built (or deleted): its chat is no longer picked up from the Overview. */
export function removeDraftChat(id: string) {
  if (!(id in all())) return
  delete all()[id]
  save()
}

/** Only for tests. */
export function resetDraftChats() {
  chats = null
}
