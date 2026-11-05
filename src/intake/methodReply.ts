import type { ResearchTypeId } from '../researchTypes'

/** What the research method step offers beside the types: leave it open. */
export const SKIP_METHOD = 'Not sure, skip for now'
export const SHOW_ALL_METHODS = 'Show all methods'

/** What the chat says when the researcher skips the research method (it is set to Custom: a general open-ended interview). */
export const SKIP_REPLY = 'No problem, I’ll plan it as a general interview; you can pick a method later in Settings.'

/** What the chat says when asked to pick but nothing in what was said points at a method. */
export const NO_PICK_REPLY = 'I can’t tell which method fits best from what you wrote, so I won’t guess. Pick one from the list, or skip for now.'

export type MethodReply = 'skip' | 'pick'

const SKIP = /^(?:(?:ok(?:ay)?|hmm+|um+|well|no|nope|sorry)[,.! ]+)?(?:skip(?: (?:it|this|that|the method))?(?: for now)?|not sure(?:,? skip(?: for now)?)?|i(?:’|')?m not sure|(?:i )?do(?:n(?:’|')?t| not) know|i have no idea|no idea|idk|no preference|later|not now|pass)$/i
const PICK = /^(?:(?:ok(?:ay)?|hmm+|um+|well|sure)[,.! ]+)?(?:you (?:pick|choose|decide|select)(?: for me)?|pick (?:one |it )?for me|choose (?:one |it )?for me|you(?:’|')?re the expert|(?:it(?:’|')?s )?up to you|your call|(?:whatever|what ever) (?:you (?:suggest|recommend|think(?: is best)?|prefer)|works|is best)|(?:go|going) with (?:your|the) (?:recommendation|suggestion|pick)|(?:the )?recommended(?: one| method)?|use (?:the )?recommended(?: one| method)?|whichever (?:you (?:think|suggest|recommend)|fits best))$/i

/**
 * What the researcher typed at the research method step, read by rules before anything is asked of a model (decided 2026-11-04): "skip", "don't know", "not sure" and the like leave the
 * method open; "you pick", "whatever you suggest" and the like take the top-ranked method. Only a short message that says nothing else counts, so "I don't know, maybe a usability test" is left to the assistant.
 */
export function readMethodReply(text: string): MethodReply | null {
  const t = text.trim().replace(/[.!…\s]+$/, '')
  if (!t || t.length > 60) return null
  if (SKIP.test(t)) return 'skip'
  if (PICK.test(t)) return 'pick'
  return null
}

/**
 * The research method step outside a clear fit: the first method the ranking found is the recommendation, the next three are alternatives, and the rest wait behind Show all methods.
 * `listed` are the methods the data collection mode offers; `ranked` is the order the AI (or the rules) gave. With nothing ranked there is no recommendation.
 */
export function methodTiers(listed: ResearchTypeId[], ranked: ResearchTypeId[]): { recommended?: ResearchTypeId; alternatives: ResearchTypeId[] } {
  const order = [...new Set(ranked)].filter((id) => listed.includes(id))
  return { ...(order[0] ? { recommended: order[0] } : {}), alternatives: order.slice(1, 4) }
}
