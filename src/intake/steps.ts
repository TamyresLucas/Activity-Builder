import type { IntakeMode, Proposal } from '../ai/intake'
import { METHODS, hasFollowUps } from '../methods'
import type { ResearchMethod } from '../types'

type ProposedQuestion = Proposal['questions'][number]

/** What the researcher is asked to confirm about one question in Manual mode: the details the AI chose that the researcher did not give. */
export function questionDetails(method: ResearchMethod, mode: IntakeMode, proposal: Proposal | null) {
  const asked = mode === 'as-written' ? (proposal?.questions ?? []) : []
  const has = (q: ProposedQuestion, f: 'label' | 'aiContext' | 'followUps') => !q.stated?.includes(f) && (f !== 'label' || !!q.label)
  const probed = (q: ProposedQuestion) => METHODS[method].aiModerator && hasFollowUps(method, q.kind)
  const shown = (q: ProposedQuestion) => has(q, 'label') || (probed(q) && (has(q, 'followUps') || has(q, 'aiContext')))
  return { asked, has, probed, shown }
}

export type SettingsStep = 'language' | 'video' | 'details'

/**
 * The settings with the biggest impact, asked one input at a time: the default language (unless it was read from the researcher's own text or document),
 * video recording (AI interview) and, in Manual mode, the details the AI chose for each question. No steps means everything is already known.
 */
export function settingsSteps(method: ResearchMethod, proposal: Proposal | null, mode: IntakeMode): SettingsStep[] {
  const { asked, shown } = questionDetails(method, mode, proposal)
  return [
    ...(proposal?.settings.language?.stated ? [] : (['language'] as const)),
    ...(METHODS[method].options.recordVideo ? (['video'] as const) : []),
    ...(asked.some(shown) ? (['details'] as const) : []),
  ]
}
