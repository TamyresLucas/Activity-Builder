import { createContext, useContext } from 'react'

/**
 * The new wording the open review step proposes, shown on the card that holds the text (Tamy, 2026-12-01: "this should be in the question card in canvas", then the welcome, goodbye,
 * research goal and audience profile too): the current text crossed out in the secondary foreground and the new wording under it, until Apply. `id` is a question's id, or `welcome`,
 * `goodbye`, `goal` or `audience`.
 */
export type ReviewProposal = { id: string; text?: string; /** A question's new answer options. */ options?: string[]; /** A question's new guidance for the AI moderator, shown in its settings. */ context?: string; /** The question is to be removed: all of it shows crossed out. */ remove?: boolean; /** Fewer follow-ups: the card's follow-ups tag shows the change. */ followUps?: number; /** The question made closed: shown as it would be, in its place. */ convert?: { to: import('./types').QuestionKind; text: string; options: string[] }; /** A question to add: shown as a ghost card where Apply adds it, at the end (id "new") or right after the question `id` (a split). */ add?: { kind: import('./types').QuestionKind; text: string; options?: string[] } } | null

export const ReviewProposalContext = createContext<ReviewProposal>(null)

/** The proposed wording for this text, when it differs from the current one. */
export function useProposal(id: string, current: string): string | undefined {
  const proposal = useContext(ReviewProposalContext)
  return proposal && proposal.id === id && proposal.text !== undefined && proposal.text.trim() !== current.trim() ? proposal.text : undefined
}
