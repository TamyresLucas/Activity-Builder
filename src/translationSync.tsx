import { createContext, useContext } from 'react'
import type { OutOfSync, TranslateScope } from './ai/translate'

/**
 * What the cards need to know while a translation is shown: which questions and texts have changed in the written language since they were translated,
 * and a way to translate one of them. Translating happens only when the researcher asks; switching languages never retranslates what is out of sync.
 */
export interface TranslationSync {
  /** Null when no translation is shown. */
  stale: OutOfSync | null
  /** The scope being translated right now (as `scopeId` writes it), or null. */
  busy: string | null
  /** Why the last translation failed, in words for the researcher. */
  error: string | null
  /** The language the activity is written in, as a name ("English"). */
  defaultName: string
  translate: (scope: TranslateScope) => void
}

export const scopeId = (scope: TranslateScope) => JSON.stringify(scope)

export const TranslationSyncContext = createContext<TranslationSync>({ stale: null, busy: null, error: null, defaultName: '', translate: () => undefined })
export const useTranslationSync = () => useContext(TranslationSyncContext)
