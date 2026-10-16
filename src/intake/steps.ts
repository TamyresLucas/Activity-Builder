import type { Proposal } from '../ai/intake'
import { METHODS } from '../methods'
import type { IntakeMode } from '../ai/intake'
import type { ResearchMethod } from '../types'

export type SettingsStep = 'language' | 'video'

/**
 * The settings with the biggest impact, asked one input at a time: the default language (unless it was read from the researcher's own text or document)
 * and, for an AI interview, video recording. No steps means everything is already known. Auto mode asks nothing: what the researcher said or the AI inferred is used, and
 * everything else is inherited from the project's settings.
 */
export function settingsSteps(method: ResearchMethod, proposal: Proposal | null, mode: IntakeMode = 'as-written'): SettingsStep[] {
  if (mode === 'review') return []
  return [...(proposal?.settings.language?.stated ? [] : (['language'] as const)), ...(METHODS[method].options.recordVideo ? (['video'] as const) : [])]
}
