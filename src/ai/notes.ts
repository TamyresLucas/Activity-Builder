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
