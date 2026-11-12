import { createContext, useContext } from 'react'
import type { Improvement, Question } from './types'

export interface ImprovementsApi {
  improvements: Record<string, Improvement>
  /** Puts the researcher's original back (and the tag goes). */
  revert: (keys: string | string[]) => void
  /** Keeps the improved text and stops marking it (a thumbs up). */
  keep: (keys: string | string[]) => void
  /** A thumbs down: what the researcher wants instead goes to the AI chat as their own message. */
  reject: (keys: string | string[], wanted: string) => void
  /** A question whose wording the AI wrote (not improved from the researcher's): a thumbs up keeps it, a thumbs down sends what they want to the chat (Tamy, 2026-11-12). */
  keepWritten?: (question: Question) => void
  rejectWritten?: (question: Question, wanted: string) => void
}

const none: ImprovementsApi = { improvements: {}, revert: () => undefined, keep: () => undefined, reject: () => undefined }
export const ImprovementsContext = createContext<ImprovementsApi>(none)
export const useImprovements = () => useContext(ImprovementsContext)

/** The improvement under `key`, only while the text is still the one the AI wrote (once the researcher edits it, it is theirs and the tag goes). */
export const improvedFor = (improvements: Record<string, Improvement>, key: string, current: string): Improvement | undefined => {
  const i = improvements[key]
  return i && i.improved === current ? i : undefined
}
