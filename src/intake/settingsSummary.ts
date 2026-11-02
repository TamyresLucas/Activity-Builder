import type { Proposal } from '../ai/intake'
import type { IntakeMode } from '../ai/intake'
import { settingsSteps } from './steps'
import { DEFAULT_OPTIONS, LANGUAGES } from '../options'
import { researchTypeChoices, researchTypeInfo, setsVideo, type ResearchTypeId } from '../researchTypes'
import type { ResearchMethod } from '../types'

export interface SettingsSummary {
  researchType: ResearchTypeId
  language: string
  /** Only for a research method that does not set the recording itself, in a data collection mode that records video. */
  recordVideo?: boolean
  /** The research method, the language and the recording, one line each, as the researcher reads them. */
  lines: string[]
  /** The same, in the words of the answer the chat shows as the researcher's own. */
  said: string
}

/**
 * One message that lists how the study would be set up (the research method most relevant to what they wrote, the language read from their text or the project's, and the recording) so they can
 * confirm it in one reply instead of answering each setting in turn. Null when there is nothing to offer: the research method is not asked (Auto), or no built-in method fits what they wrote.
 * `ranked` is the order the AI (or the rules) gave the methods in.
 */
export function settingsSummary(method: ResearchMethod, proposal: Proposal | null, mode: IntakeMode, ranked: ResearchTypeId[]): SettingsSummary | null {
  if (!proposal || !settingsSteps(method, proposal, mode).includes('researchType')) return null
  const top = researchTypeChoices(ranked, method).find((t) => t.id !== 'unknown' && t.suggested)
  if (!top) return null
  const language = proposal.settings.language?.value ?? DEFAULT_OPTIONS.language
  const languageLabel = LANGUAGES.find((l) => l.value === language)?.label ?? language
  const asksVideo = settingsSteps(method, proposal, mode).includes('video') && !setsVideo(top.id, method)
  const recordVideo = asksVideo ? (proposal.settings.recordVideo?.value ?? DEFAULT_OPTIONS.recordVideo) : undefined
  const lines = [`Research method: ${researchTypeInfo(top.id).label}`, `Translate from: ${languageLabel}`, ...(recordVideo === undefined ? [] : [`Video recording: ${recordVideo ? 'on' : 'off'}`])]
  return { researchType: top.id, language, ...(recordVideo === undefined ? {} : { recordVideo }), lines, said: lines.join(', ') }
}
