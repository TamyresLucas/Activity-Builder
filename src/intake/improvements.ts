import { statesAsWritten } from './asWritten'
import { probeNote } from '../suggestions'
import type { SuggestedChange } from '../types'

/** What the researcher decided about the suggested improvements before the study is built. */
export type ImprovementChoice = { kind: 'asWritten' } | { kind: 'all' } | { kind: 'some'; numbers: number[] }

export const BUILD_AS_WRITTEN = 'Build as written'
export const BUILD_WITH_IMPROVEMENTS = 'Build with these improvements'

const WORD_NUMBERS: Record<string, number> = { first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6 }

/**
 * Reads the researcher's answer to "as written, or with these improvements": the two options, or their own words ("all", "only 1 and 3", "all except 2", "keep them as I wrote them"). Null when it is none of
 * those, or names an improvement that is not in the list (`count` improvements).
 */
export function parseImprovementReply(text: string, count: number): ImprovementChoice | null {
  const t = text.trim().toLowerCase()
  if (!t) return null
  if (t === BUILD_AS_WRITTEN.toLowerCase()) return { kind: 'asWritten' }
  if (t === BUILD_WITH_IMPROVEMENTS.toLowerCase()) return { kind: 'all' }
  const numbers = [...t.matchAll(/\b(\d+)\b/g)].map((m) => Number(m[1])).concat([...t.matchAll(/\b(first|second|third|fourth|fifth|sixth)\b/g)].map((m) => WORD_NUMBERS[m[1]]))
  if (numbers.some((n) => n < 1 || n > count)) return null
  const unique = [...new Set(numbers)].sort((a, b) => a - b)
  if (unique.length) {
    // "all except 2", "everything but 1 and 3", "skip 2": every improvement but the ones named.
    if (/\b(except|but not|but|skip|without|not)\b/.test(t)) {
      const rest = Array.from({ length: count }, (_, i) => i + 1).filter((n) => !unique.includes(n))
      return rest.length ? { kind: 'some', numbers: rest } : { kind: 'asWritten' }
    }
    return { kind: 'some', numbers: unique }
  }
  if (statesAsWritten(t) || /\b(none|nothing|no thanks|no thank you|keep (them|it|mine|my)|leave (them|it|mine)|skip (them|it|all)|don'?t (apply|use|make))\b/.test(t)) return { kind: 'asWritten' }
  if (/\b(all|everything|apply all|yes|yep|sure|improve|improvements|incorporate|go ahead|sounds good|ok|okay|do it)\b/.test(t)) return { kind: 'all' }
  return null
}

/** The sentence before the suggested improvements, and the question after them (the chat shows the changes between them as cards). */
export const suggestionsIntro = (n: number) => `I reviewed what you wrote and have ${n === 1 ? 'a suggestion' : `${n} suggestions`}:`
export const suggestionsOutro = (n: number) => `Shall I build your study as written, or with ${n === 1 ? 'this improvement' : 'these improvements'}? You can also tell me which ones, for example “only 1 and 3”.`

/** The suggested improvements as the AI says them, numbered, with the question that follows: nothing is built until the researcher answers. The text of the message (copied, and read by the AI as the conversation). */
export function suggestionsText(changes: SuggestedChange[]): string {
  const lines = changes.map((c, i) => `${i + 1}. ${c.label}${c.size === 'minor' ? ' (small fix)' : ''}\n   Now: ${c.original.replace(/\n/g, ' / ')}\n   Suggested: ${c.improved.replace(/\n/g, ' / ')}${probeNote(c)}\n   ${c.reason}`)
  return `${suggestionsIntro(changes.length)}\n\n${lines.join('\n\n')}\n\n${suggestionsOutro(changes.length)}`
}

/** The ids of the improvements a choice keeps (all when it is `all`; none when as written). */
export function chosenIds(choice: ImprovementChoice, changes: SuggestedChange[]): string[] | undefined {
  if (choice.kind === 'all') return undefined
  if (choice.kind === 'asWritten') return []
  return choice.numbers.map((n) => changes[n - 1]?.id).filter((id): id is string => !!id)
}

/** The most findings named before the choice; the rest are counted. */
const PREVIEW_MAX = 5

/** The question once the chat has listed what it would change. */
export const MODE_QUESTION_AFTER_CHANGES = 'Do you want me to make these improvements, or build it as written?'

/** A quoted piece of the new wording, cut to stay readable at a glance. */
const quote = (text: string, max = 140) => {
  const t = text.replace(/\s+/g, ' ').trim()
  return `“${t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t}”`
}

/** The change itself, in a few words and the new wording: what the researcher would see in the plan. */
function concrete(c: SuggestedChange): string {
  if (c.key.startsWith('split:')) return `Split into ${c.improved.split('\n').filter(Boolean).map((t) => quote(t, 90)).join(' and ')}`
  if (c.key.startsWith('combine:')) return `Combine into ${quote(c.improved)}`
  if (c.key.endsWith(':options')) return `New answer options: ${c.improved.split('\n').filter(Boolean).join(' / ')}`
  if (c.key.endsWith(':focus')) return `New wording ${quote(c.improved)}, and the moderator asks the rest as follow-ups`
  return `New wording ${quote(c.improved)}`
}

/**
 * What the chat proposes to change, just before it asks "Make these improvements, or build it as written?" (Tamy, 2026-11-13: say whether it found improvements, so the choice is informed;
 * then: precise, not generic, and easy to scan). One block per question: the change itself (the new wording, answer options, a split) and why, with a blank line between blocks; at most
 * PREVIEW_MAX blocks. Empty when no model answered (the question is asked on its own).
 */
export function improvementsPreview(changes: SuggestedChange[] | null): string {
  if (!changes) return ''
  if (!changes.length) return 'I checked your questions against how an AI interview works and found nothing I’d change.'
  const byItem = new Map<string, { lines: string[]; why: string[] }>()
  for (const c of changes) {
    const item = c.label.match(/^Questions? \d+(?: and \d+)?/)?.[0] ?? c.label
    const block = byItem.get(item) ?? { lines: [], why: [] }
    block.lines.push(concrete(c))
    const why = c.reason.trim().replace(/\.?\s*$/, '.')
    if (why !== '.' && !block.why.includes(why)) block.why.push(why)
    byItem.set(item, block)
  }
  const items = [...byItem]
  const blocks = items.slice(0, PREVIEW_MAX).map(([item, b]) => {
    const said = b.lines.join('. ')
    // No full stop after a closing quote (“…?”.) or a sentence that already ends.
    return [`${item}: ${said}${/[”.?!]$/.test(said) ? '' : '.'}`, ...(b.why.length ? [`Why: ${b.why.join(' ')}`] : [])].join('\n')
  })
  const more = items.length > PREVIEW_MAX ? [`And ${items.length - PREVIEW_MAX} more.`] : []
  return ['Here’s what I’d change so your questions work in an AI interview:', ...blocks, ...more].join('\n\n')
}
