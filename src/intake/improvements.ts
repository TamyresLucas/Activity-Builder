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

const IRREGULAR: Record<string, string> = { Is: 'be', Has: 'have', Does: 'do', Goes: 'go', Uses: 'use', Focuses: 'focus', Clarifies: 'clarify', Specifies: 'specify', Applies: 'apply', Simplifies: 'simplify' }
const toBase = (word: string) => IRREGULAR[word.charAt(0).toUpperCase() + word.slice(1)] ?? (/(?:ch|sh|ss|x|z)es$/.test(word) ? word.slice(0, -2) : /[^s]s$/.test(word) ? word.slice(0, -1) : word)

/**
 * A reason as improve-content writes it (what got better: "Sets a timeframe. Makes the options distinct.") as an instruction ("set a timeframe and make the options distinct"): each sentence's
 * first word, a verb in the third person, and a verb joined to it by "and", in the base form.
 */
export function asInstruction(reason: string): string {
  return reason
    .split(/(?<=\.)\s+/)
    .map((sentence) => sentence.trim().replace(/\.$/, ''))
    .filter(Boolean)
    .map((sentence) =>
      sentence
        .replace(/^([A-Z][a-z]+)\b/, (word) => toBase(word).toLowerCase())
        .replace(/\band (works|makes|asks|removes|adds|keeps|allows|avoids|uses|gives|lets|fits|sets|separates|replaces|clarifies)\b/g, (_, verb: string) => `and ${toBase(verb)}`)
        // "… and does not assume" in the same form: "and don't assume".
        .replace(/\band (?:does not|doesn['’]t)\b/g, 'and don’t'),
    )
    .join(' and ')
}

/** One question in the list of changes: a heading that says what the changes do, and each change as a step that starts with a verb. */
export interface PreviewItem {
  /** "Question 2: Set a timeframe and make response options distinct." */
  title: string
  /** "Reword to “…”", "Change answer options to: …", "Split into “…” and “…”". */
  steps: string[]
}

/** The change itself as a step that starts with a verb, with the new wording: what the researcher would see in the plan. */
function step(c: SuggestedChange): string[] {
  const options = (text: string) => text.split('\n').filter(Boolean).join(' / ')
  if (c.key.startsWith('split:')) return [`Split into ${c.improved.split('\n').filter(Boolean).map((t) => quote(t, 90)).join(' and ')}.`]
  if (c.key.startsWith('combine:')) return [`Combine them into ${quote(c.improved)}.`]
  if (c.key.endsWith(':options')) return [c.original.trim() ? `Change answer options to: ${options(c.improved)}.` : `Add answer options: ${options(c.improved)}.`]
  if (c.key.endsWith(':focus')) return [`Reword to ${quote(c.improved)}.`, 'Let the moderator ask the rest as follow-ups.']
  return [`Reword to ${quote(c.improved)}.`]
}

/**
 * What the chat proposes to change, just before it asks "Make these improvements, or build it as written?" (Tamy, 2026-11-13: say whether it found improvements, so the choice is informed;
 * precise, easy to scan; each question as a heading that says what the changes do, as an instruction, and the changes as steps that start with a verb). At most PREVIEW_MAX questions.
 */
export function previewItems(changes: SuggestedChange[]): { items: PreviewItem[]; more: number } {
  const byItem = new Map<string, { steps: string[]; why: string[] }>()
  for (const c of changes) {
    const item = c.label.match(/^Questions? \d+(?: and \d+)?/)?.[0] ?? c.label
    const block = byItem.get(item) ?? { steps: [], why: [] }
    for (const s of step(c)) if (!block.steps.includes(s)) block.steps.push(s)
    const why = asInstruction(c.reason)
    if (why && !block.why.includes(why)) block.why.push(why)
    byItem.set(item, block)
  }
  const all = [...byItem].map(([item, b]) => {
    const why = b.why.join(' and ')
    return { title: why ? `${item}: ${why.charAt(0).toUpperCase()}${why.slice(1)}.` : `${item}:`, steps: b.steps }
  })
  return { items: all.slice(0, PREVIEW_MAX), more: Math.max(0, all.length - PREVIEW_MAX) }
}

/**
 * The line before the list: it closes the questions about the study, says what was checked, how many questions it is about and that nothing changes yet (Tamy, 2026-11-13: the list
 * followed the objectives line with no transition). `suggested` counts the questions with a change; `total`, the researcher's questions.
 */
export function previewIntro(suggested: number, total: number): string {
  const which = total <= suggested ? (total === 1 ? 'it' : `all ${total}`) : `${suggested} of the ${total}`
  return `Before I set up the study, I checked your questions against how an AI interview works. Here are the changes I’d suggest for ${which}. Nothing changes unless you say so.`
}
/** What the chat says when it found nothing to change. */
export const PREVIEW_NONE = 'Before I set up the study, I checked your questions against how an AI interview works, and they’re ready as they are.'

/** The list as plain text (copied, and read by the assistant as the conversation). Empty when no model answered. */
export function improvementsPreview(changes: SuggestedChange[] | null, total = 0): string {
  if (!changes) return ''
  if (!changes.length) return PREVIEW_NONE
  const { items, more } = previewItems(changes)
  return [previewIntro(items.length + more, Math.max(total, items.length + more)), ...items.map((it) => [it.title, ...it.steps.map((s) => `- ${s}`)].join('\n')), ...(more ? [`And ${more} more.`] : [])].join('\n\n')
}
