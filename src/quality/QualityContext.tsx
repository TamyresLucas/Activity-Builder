import { createContext, useContext } from 'react'
import { evaluate } from './evaluate'
import type { Finding, Report } from './types'

export interface QualityState {
  report: Report
  /** A translation is being shown: findings are listed but the researcher fixes them in the written language. */
  readOnly: boolean
  dismiss: (finding: Finding) => void
  /** Applies the finding's suggestion; only ever called from the researcher's click. */
  apply: (finding: Finding) => void
  /** The AI resolves a message's findings by rewriting what they are about (falling back to the ready suggestion, or to opening the field, when it can't); only ever from the researcher's click. */
  fix: (findings: Finding[]) => Promise<void>
  /** Fixes every note on one card (a question id, 'goal', 'audience', 'objectives', 'welcome', 'goodbye'), one at a time, except the ones that remove the card; only ever from the researcher's click. */
  applyAll: (target: string) => Promise<void>
  /** Fixes every error that stops launch, one at a time (the Errors card's button); only ever from the researcher's click. */
  fixAllErrors: () => Promise<void>
  /** Opens the control that fixes the finding. */
  edit: (finding: Finding) => void
  /** Scrolls the canvas to a question (by id), the welcome screen or the goodbye message and selects it. */
  goTo: (target: string) => void
  /** Opens the Optimize tab of the left bar on the first note about this card (a click on a question's red tag). */
  showNotes: (target: string) => void
}

const empty: QualityState = { report: evaluate({ questions: [], goal: 'x', audienceDescription: 'x', method: 'ai-interview' } as never), readOnly: true, dismiss: () => undefined, apply: () => undefined, fix: async () => undefined, applyAll: async () => undefined, fixAllErrors: async () => undefined, edit: () => undefined, goTo: () => undefined, showNotes: () => undefined }

export const QualityContext = createContext<QualityState>(empty)

export const useQuality = () => useContext(QualityContext)
