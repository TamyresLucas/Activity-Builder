import type { Band, Finding, Impact } from './types'

/** Points an open content mistake or quality issue deducts from the quality score. A starting proposal to calibrate against real guides. */
export const DEDUCTION: Record<Impact, number> = { high: 10, medium: 5, low: 2, none: 0 }
/** An open error deducts like a high-impact issue, so a question that can't run also pulls the score down. */
export const ERROR_DEDUCTION = 10
/** One question (or the welcome message, the goodbye message, the interview as a whole) can't deduct more than this. */
export const MAX_DEDUCTION_PER_TARGET = 20

/** Where each band starts. */
export const HIGH_FROM = 85
export const MEDIUM_FROM = 60

export const BAND_MESSAGES: Record<Band, string> = {
  high: 'Ready to launch. Review the remaining suggestions if you have time.',
  medium: 'Review before launching. These issues may weaken your results.',
  low: 'Likely to hurt data quality. Fix the high-impact issues first.',
}

export const bandOf = (score: number): Band => (score >= HIGH_FROM ? 'high' : score >= MEDIUM_FROM ? 'medium' : 'low')

/** 100 minus each open issue's deduction: Blocking findings, warnings and advisories alike, until they are fixed or dismissed (Blocking ones can't be). */
export function scoreOf(byTarget: Record<string, Finding[]>): number {
  let deducted = 0
  for (const findings of Object.values(byTarget)) {
    const sum = findings.reduce((n, f) => n + (f.severity === 'blocking' ? ERROR_DEDUCTION : DEDUCTION[f.impact]), 0)
    deducted += Math.min(sum, MAX_DEDUCTION_PER_TARGET)
  }
  return Math.max(0, 100 - deducted)
}
