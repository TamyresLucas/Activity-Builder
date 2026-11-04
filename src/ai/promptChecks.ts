import { createHash } from 'node:crypto'
import { varsOf } from '../../server/template'

/**
 * What can go wrong when a prompt is edited in Braintrust instead of in the code (user, 2026-10-30: Zolin and Tamy both edit the saved prompts). The text is the code's to render and
 * its reply is the code's to read, so an edit breaks the app when it (1) uses a {{{value}}} or section the code does not give, (2) leaves braces Braintrust would read as its own
 * tags, or (3) stops mentioning a field of the JSON reply the parser reads. Used by `scripts/braintrust-prompt.test.ts` (status) and `scripts/flow-sync.test.ts` (the weekday sync).
 */

/** The fields a template names for its JSON reply: every `"field":` it spells out. A field starts with a lower-case letter, so a capitalised word in an example ("Price": ...) is not one. */
export const replyFieldsOf = (template: string): string[] => [...new Set([...template.matchAll(/"([a-z_][\w]*)"\s*:/g)].map((m) => m[1]))]

/** What is wrong with the saved text, given the code's template for the same prompt (and the reply fields the parser reads beyond it, `PromptEntry.alsoReads`); empty when nothing is. */
export function problemsWith(codeTemplate: string, saved: string, alsoReads: string[] = []): string[] {
  const out: string[] = []
  const given = varsOf(codeTemplate)
  const unknown = varsOf(saved).filter((v) => !given.includes(v))
  if (unknown.length) out.push(`uses values the code does not give: ${unknown.join(', ')} (it gives: ${given.join(', ') || 'none'})`)
  const stripped = saved.replace(/\{\{\{[\w.-]+\}\}\}|\{\{[#^/][\w.-]+\}\}/g, '')
  if (/\{\{|\}\}/.test(stripped)) out.push('has braces Braintrust would read as its own tags (only {{{value}}} and {{#section}} are used)')
  const dropped = [...new Set([...replyFieldsOf(codeTemplate), ...alsoReads])].filter((f) => !saved.includes(`"${f}"`))
  if (dropped.length) out.push(`no longer mentions reply fields the app reads: ${dropped.join(', ')}`)
  return out
}

/** The fingerprint of a saved prompt: its text, model and reasoning effort. The same one as in docs/ai-flow-sync.json. */
export const promptFingerprint = (p: { template: string; model?: string | null; reasoningEffort?: string | null }): string =>
  createHash('sha1').update(JSON.stringify([p.template, p.model ?? '', p.reasoningEffort ?? ''])).digest('hex').slice(0, 12)
