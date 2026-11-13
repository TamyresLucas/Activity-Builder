import type { Proposal } from '../ai/intake'
import type { IntakeMode } from '../ai/intake'
import type { ResearchMethod } from '../types'
import { FEATURES } from '../features'

export type SettingsStep = 'researchType' | 'language'

/**
 * What the chat asks for, one input at a time: the research method (mandatory: picked from the templates), and the language to translate from only when what the researcher wrote or attached is in more than one
 * (decided 2026-11-02). Otherwise the language is the one found in their messages or document (else the project's), and the recording follows from the research method, so neither is asked. Auto mode asks
 * nothing: what the researcher said or the AI inferred is used, and everything else is inherited from the project's settings.
 */
export function settingsSteps(method: ResearchMethod, proposal: Proposal | null, mode: IntakeMode = 'as-written'): SettingsStep[] {
  // The research method is off for now (`FEATURES.researchMethod`, 2026-11-13): only the language is ever asked.
  if (!FEATURES.researchMethod) return mode !== 'review' && proposal?.languageConflict && !proposal.settings.language?.stated ? ['language'] : []
  // Improve it picks the research method itself; when it could not (the AI says Not sure), it asks, showing every method that works with the data collection mode, and the researcher can skip (Tamy, 2026-11-06).
  if (mode === 'review') return proposal?.researchType === 'unknown' ? ['researchType'] : []
  // The research method is always asked in Manual, from the templates offered with the data collection mode, whether or not the researcher brought questions.
  void method
  return [...(['researchType'] as const), ...(proposal?.languageConflict && !proposal.settings.language?.stated ? (['language'] as const) : [])]
}
