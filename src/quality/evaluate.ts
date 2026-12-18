import { type Activity } from '../types'
import { contentRules } from './rules/content'
import { errorRules } from './rules/errors'
import { localRules } from './rules/local'
import { makeCtx, severityOf, type Rule } from './rules/helpers'
import { qualityRules } from './rules/quality'
import { BAND_MESSAGES, bandOf, scoreOf } from './score'
import { isInlineWording } from './inline'
import { onUneditedAiContent } from './aiNotes'
import type { Finding, Impact, Report } from './types'

const RULES: Rule[] = [...errorRules, ...contentRules, ...qualityRules, ...localRules]

const IMPACT_ORDER: Record<Impact, number> = { high: 0, medium: 1, low: 2, none: 3 }
const CATEGORY_ORDER = { error: 0, content: 1, quality: 2 } as const

/** Blocking first, then the rest by category and from the highest impact down. */
export const bySeverity = (a: Finding, b: Finding) => Number(b.severity === 'blocking') - Number(a.severity === 'blocking') || CATEGORY_ORDER[a.category] - CATEGORY_ORDER[b.category] || IMPACT_ORDER[a.impact] - IMPACT_ORDER[b.impact]

/**
 * Errors about the wording of text the researcher supplied. When the activity was created 'as-written' that text is kept exactly, so these are shown but do not
 * block launch. Structural errors (a missing type, too many options, an empty question, a missing goal) always block.
 */
// ERR-9 ("Other, please specify") is not here: it is not supported, so it blocks launch even in a study built as written (Tamy, 2026-11-10).
export const VERBATIM_RULES = new Set(['ERR-13', 'ERR-14', 'ERR-15', 'ERR-17'])

/**
 * The errors (they block launch and show in red): probes on with no Context for AI (Tamy, 2026-11-16), and a welcome without the instructions respondents must follow (ERR-20: a quiet place,
 * not while driving, microphone and camera, connection; Tamy, 2026-12-18). Every other rule the spec calls an error is a high-impact warning: still checked, not shown as an error.
 */
export const ERROR_RULES = new Set(['ERR-7', 'ERR-20'])

const withSeverity = (f: Finding, activity: Activity): Finding => {
  if (f.category === 'error' && !ERROR_RULES.has(f.rule)) return { ...f, impact: 'high', severity: 'warning' }
  if (f.category === 'error' && activity.handling === 'as-written' && VERBATIM_RULES.has(f.rule)) return { ...f, impact: 'high', severity: 'warning' }
  return { ...f, severity: severityOf(f.category, f.impact) }
}

/** Every finding on the written-language activity, dismissed or not. Pass the activity as written, never a translated view. */
export function allFindings(activity: Activity): Finding[] {
  const ctx = makeCtx(activity)
  return RULES.flatMap((rule) => rule(ctx)).filter((f) => !onUneditedAiContent(activity, f)).map((f) => withSeverity(f, activity)).sort(bySeverity)
}

/** Runs every check. Warnings and advisories the researcher dismissed (for the text they are still about) stay out of the score; Blocking findings can't be dismissed. */
/**
 * A highlight on a text the researcher has edited since the last quality check is gone until the check is run again (the note was about the text as it was): `edited` holds the question ids whose
 * text was edited, 'welcome:body', 'goodbye:body' and 'goal'. Typos are not findings (the spellcheck marks them), so they stay.
 */
const staleMark = (f: Finding, edited: ReadonlySet<string>) =>
  !!f.inline && isInlineWording(f) && ((f.option === undefined && edited.has(f.target)) || (f.part === 'body' && edited.has(`${f.target}:body`)) || (f.fix === 'goal' && edited.has('goal')))

export function evaluate(activity: Activity, edited?: ReadonlySet<string>, fresh?: string | null): Report {
  const skip = new Set(activity.dismissed ?? [])
  const all = allFindings(activity).filter((f) => !edited?.size || !staleMark(f, edited))
  // A question just added and not written yet shows no notes until its text is saved or the researcher moves on (it would start with "Question is blank."); it still holds launch.
  const held = fresh ? all.filter((f) => f.target === fresh && f.severity === 'blocking').length : 0
  const findings = all.filter((f) => f.target !== fresh && (f.severity === 'blocking' || !skip.has(f.key)))
  const dismissed = all.filter((f) => f.severity !== 'blocking' && skip.has(f.key))
  const byTarget: Record<string, Finding[]> = {}
  // An empty question or answer option is not called out on its card or in the Outline (`unlisted`); it still holds launch.
  for (const f of findings) if (!f.unlisted) (byTarget[f.target] ??= []).push(f)
  const byImpact = { high: 0, medium: 0, low: 0 }
  for (const f of findings) if (f.severity !== 'blocking' && f.impact !== 'none') byImpact[f.impact] += 1
  const bySev = { blocking: 0, warning: 0, advisory: 0 }
  for (const f of findings) bySev[f.severity] += 1
  const errors = bySev.blocking
  const score = scoreOf(byTarget)
  const band = bandOf(score)
  return { findings, dismissed, byTarget, errors, byImpact, score, band, message: BAND_MESSAGES[band], canLaunch: errors + held === 0, bySeverity: bySev }
}

/** The rules about the activity as a whole, shown in the Summary: how big it is (its completion time QLT-4, too many open-ended questions QLT-11, the question limit ERR-12) and whether its method can do its research type (QLT-RTM). */
export const ACTIVITY_RULES = ['QLT-4', 'QLT-11', 'ERR-12', 'QLT-RTM']

/**
 * The open findings about the activity as a whole, one per rule (the first, which is the one the others follow), for the Summary under the metric cards. QLT-11 and ERR-12 sit on a
 * question each, so the Summary shows them once; their cards keep them too.
 */
export const activityFindings = (findings: Finding[]): Finding[] => ACTIVITY_RULES.flatMap((rule) => findings.filter((f) => f.rule === rule).slice(0, 1))

/** The worst thing open on a target, for the tag on its card: a Blocking finding, else the highest impact. */
export function worstOf(findings: Finding[] | undefined): 'error' | Exclude<Impact, 'none'> | null {
  if (!findings?.length) return null
  if (findings.some((f) => f.severity === 'blocking')) return 'error'
  const top = findings.map((f) => f.impact).sort((a, b) => IMPACT_ORDER[a] - IMPACT_ORDER[b])[0]
  return top === 'none' ? null : top
}
