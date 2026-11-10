import { finding, quote, type Ctx, type Rule } from './helpers'

/**
 * Content mistakes: the activity runs, but respondents would see or hear something wrong. Placeholder text, repeated punctuation, sentence case and
 * typos are not checked here any more: the text fields underline them where they are written (see `src/proofread.ts`), with a card to fix or dismiss each one.
 */

/** Placeholder text in [brackets], {braces} or as TBD, XXX and lorem ipsum. Used by the text fields to underline it. */
export const PLACEHOLDER = /\[[^\]\n]{1,40}\]|\{[^}\n]{1,40}\}|\bX{3,}\b|\bTBD\b|lorem ipsum/i

const TRANSITION = /\b(?:now,? let[’']?s (?:move on|turn|talk|look)(?: on)?(?: to)?|next,? we[’']?ll (?:talk|move|turn|look)(?: about| on| to)?|let[’']?s move on(?: to)?|moving on to|let[’']?s now (?:talk|turn|look)(?: about| to)?)/i

/** CNT-6: scripted transition text; the AI moderator moves between questions itself (low). Apply shows the question without the lead-in. */
const transitions: Rule = ({ activity, config }) => {
  if (!config.aiModerator) return []
  return activity.questions.flatMap((q) => {
    const found = q.text.match(TRANSITION)?.[0]
    if (!found) return []
    const at = q.text.indexOf(found)
    // A lead-in that is a sentence of its own ("Now let's move on to delivery. Tell me …") goes whole, so no stub ("Delivery.") is left before the question (live test, 2026-11-10).
    const after = q.text.slice(at + found.length)
    const end = after.search(/[.!](?:\s|$)/)
    const own = end >= 0 && !after.slice(0, end).includes('?') && after.slice(end + 1).trim().length >= 10
    const hit = own ? `${found}${after.slice(0, end + 1)}` : found
    const rest = q.text.replace(hit, '').replace(/^[\s,:;.\-–—]+/, '').trim()
    const example = rest.length >= 10 ? `${rest.charAt(0).toUpperCase()}${rest.slice(1)}` : undefined
    // The lead-in and the first letter after it are marked on the text; applying drops the lead-in and capitalises that letter. With no usable remainder only the lead-in is marked.
    const next = example ? q.text.slice(at + hit.length).match(/^[\s,:;.\-–—]*(\p{L})/u) : null
    const inline = next ? { text: `${hit}${next[0]}`, replacement: next[1].toUpperCase() } : { text: hit }
    return [
      finding({
        rule: 'CNT-6',
        category: 'content',
        impact: 'low',
        target: q.id,
        headline: `Drop lead-ins like ${quote(found)}; the moderator moves between questions itself.`,
        suggestion: example ? { field: 'text', value: example, label: 'Use the wording without the lead-in' } : undefined,
        inline,
        fix: 'text',
        about: hit,
      }),
    ]
  })
}

export const contentRules: Rule[] = [transitions]

export type { Ctx }
