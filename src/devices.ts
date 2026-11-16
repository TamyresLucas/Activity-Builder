import type { Activity } from './types'
import { METHODS } from './methods'

/** Screen recording works on desktop only (respondents share their computer screen), so a study with a screen recording question is desktop only. */
export const SCREEN_RECORDING_DEVICE_REASON = 'Screen recording works on desktop only, so mobile is off while this study has a screen recording question.'

export const hasScreenRecording = (a: Pick<Activity, 'questions'>): boolean => a.questions.some((q) => q.kind === 'screen-recording')

/**
 * The devices follow the questions (Zolin's code change 5, added to the prototype by Tamy on 2026-11-16): a screen recording question switches mobile off and computer on, so mobile respondents
 * never reach a question they cannot answer; when the last one goes, mobile comes back if this rule was what switched it off. Applies only where respondents choose devices (the AI interview).
 */
export function withQuestionDevices(a: Activity): Activity {
  if (!METHODS[a.method]?.options.devices) return a
  if (hasScreenRecording(a)) {
    if (a.options.computer && !a.options.mobile) return a
    return { ...a, options: { ...a.options, computer: true, mobile: false }, ...(a.options.mobile ? { mobileOffForRecording: true } : {}) }
  }
  if (!a.mobileOffForRecording) return a
  const { mobileOffForRecording: _, ...rest } = a
  return { ...rest, options: { ...a.options, mobile: true } }
}
