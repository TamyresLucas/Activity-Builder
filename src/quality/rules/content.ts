import { finding, quote, type Ctx, type Rule } from './helpers'

/**
 * Content mistakes: the activity runs, but respondents would see or hear something wrong. Placeholder text, repeated punctuation, sentence case and
 * typos are not checked here any more: the text fields underline them where they are written (see `src/proofread.ts`), with a card to fix or dismiss each one.
 */

/** Placeholder text in [brackets], {braces} or as TBD, XXX and lorem ipsum. Used by the text fields to underline it. */
export const PLACEHOLDER = /\[[^\]\n]{1,40}\]|\{[^}\n]{1,40}\}|\bX{3,}\b|\bTBD\b|lorem ipsum/i

const TRANSITION = /\b(?:now,? let[’']?s (?:move on|turn|talk|look)(?: on)?(?: to)?|next,? we[’']?ll (?:talk|move|turn|look)(?: about| on| to)?|let[’']?s move on(?: to)?|moving on to|let[’']?s now (?:talk|turn|look)(?: about| to)?)/i

/** CNT-6: scripted transition text; the AI moderator moves between questions itself (low). The recommendation shows the question without the lead-in. */
/** CNT-6: scripted transition text; the AI moderator moves between questions itself (low). Apply shows the question without the lead-in. */
const transitions: Rule = ({ activity, config }) => {
  if (!config.aiModerator) return []
  return activity.questions.flatMap((q) => {
    const hit = q.text.match(TRANSITION)?.[0]
    if (!hit) return []
    const rest = q.text.replace(hit, '').replace(/^[\s,:;.\-–—]+/, '').trim()
    const example = rest.length >= 10 ? `${rest.charAt(0).toUpperCase()}${rest.slice(1)}` : undefined
    return [
      finding({
        rule: 'CNT-6',
        category: 'content',
        impact: 'low',
        target: q.id,
        headline: `Drop lead-ins like ${quote(hit)}; the moderator moves between questions itself.`,
        suggestion: example ? { field: 'text', value: example, label: 'Use the wording without the lead-in' } : undefined,
        fix: 'text',
        about: hit,
      }),
    ]
  })
}

export const contentRules: Rule[] = [transitions]

export type { Ctx }
