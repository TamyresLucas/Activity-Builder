import type { Activity } from './types'

/** The most background text the AI is given (typed text and the uploaded documents together), so a long document can't crowd out the study itself. */
export const BACKGROUND_MAX_CHARS = 8000

/** The study-level background context for the AI: what the researcher typed, then the text of each uploaded document. Empty when there is none. */
export function backgroundText(a: Pick<Activity, 'backgroundContext' | 'backgroundFiles'>): string {
  const parts = [a.backgroundContext?.trim() ?? '', ...(a.backgroundFiles ?? []).filter((f) => f.text?.trim()).map((f) => `${f.name}:\n${f.text!.trim()}`)].filter(Boolean)
  const text = parts.join('\n\n')
  return text.length > BACKGROUND_MAX_CHARS ? `${text.slice(0, BACKGROUND_MAX_CHARS).trimEnd()}…` : text
}

/** The line every AI input carries when the study has background context (none otherwise). */
export const backgroundLine = (a: Pick<Activity, 'backgroundContext' | 'backgroundFiles'>): string[] => {
  const text = backgroundText(a)
  return text ? [`Background context (study level; use it as context, do not quote it): ${text}`] : []
}
