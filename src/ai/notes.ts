/**
 * Spelling, grammar, punctuation and capitalisation are the spellcheck's job (`src/proofread.ts`: underlined where the text is written, with a card to fix or dismiss each one),
 * never a recommendation. The AI is told so, and a note that is about one anyway is dropped.
 */
export const MECHANICAL_RULE = 'Never report spelling, grammar, punctuation or capitalisation mistakes: a separate spellcheck handles them, so read the text as correctly spelled and punctuated.'

const MECHANICAL = /\b(?:grammar|grammatical\w*|spelling|spelled|misspell\w*|typos?|typographical|punctuation|capitali[sz]ation|capital letters?)\b/i

/** Whether a note (or its header) is about spelling, grammar, punctuation or capitalisation. */
export const isMechanical = (...texts: (string | undefined)[]) => texts.some((t) => !!t && MECHANICAL.test(t))

/**
 * How the AI writes the header of a recommendation card: what to change and what it gains, so the card can be read without its support text.
 * Rules have their own headers; this is for the notes only the AI can write.
 */
export const TITLE_RULE = `Also give "title": the card's header, at most 8 words, ending with a full stop. It names the specific change and what it gains, as an instruction ("Use a warmer header to increase engagement.", "Say who ‘Ours’ refers to.", "Ask about one week, not ‘lately’."). Never a category such as "Improve wording." or "Improve engagement.", and it must not repeat the note.`

/** A header from the AI, kept only when it is short, specific enough to read, and not about spelling or grammar. */
export function cleanTitle(v: unknown): string | undefined {
  if (typeof v !== 'string') return undefined
  const t = v.trim().replace(/\s+/g, ' ')
  if (!t || t.length > 80 || t.split(' ').length > 12 || isMechanical(t)) return undefined
  return /[.!?…]$/.test(t) ? t : `${t}.`
}

/** What the AI is asked to add to a note so it can sit on the words it is about (the question's text, or an option): the exact words and what to write instead. */
export const SPAN_RULE = `Also give "quote": the exact words (copied character for character, at most 8 words) of the question's text that the note is about, and "replacement": those words rewritten as the note recommends, ready to put in their place (not the whole text). Give both or neither: use null for both when the note is about the text as a whole.`

/** The words a note sits on: kept only when they are exactly in the text and a different replacement for just those words came with them (otherwise the note stays a card). */
export function spanOf(quote: unknown, replacement: unknown, text: string | undefined): { quote?: string; replacement?: string } {
  const q = typeof quote === 'string' && quote.trim() ? quote.trim() : undefined
  const r = typeof replacement === 'string' ? replacement.trim() : undefined
  return q && r !== undefined && r !== q && text?.includes(q) ? { quote: q, replacement: r } : {}
}
