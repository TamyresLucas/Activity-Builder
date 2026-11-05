import type { Finding, FixTarget } from './types'

/**
 * The other ways out a note offers beside its main button (Tamy, 2026-11-05: when more than one action is possible, every one is shown, on the canvas card and in Optimize). Each opens the
 * field the researcher would change themselves, through `QualityState.edit`.
 * - Not linked to a learning objective (QLT-5): Link to objective, beside Remove.
 * - A blank question (ERR-2): Write the question, beside Remove.
 * - Context for AI missing (ERR-7): Write it yourself, beside Add context (which has the AI write it).
 */
export function editActions(findings: Finding[]): { label: string; fix: FixTarget }[] {
  const rule = findings[0]?.rule
  if (!rule || findings.some((f) => f.rule !== rule)) return []
  if (rule === 'QLT-5') return [{ label: 'Link to objective', fix: 'objectives' }]
  if (rule === 'ERR-2') return [{ label: 'Write the question', fix: 'text' }]
  if (rule === 'ERR-7') return [{ label: 'Write it yourself', fix: 'context' }]
  return []
}
