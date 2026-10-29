import { InferredTag } from './InferredTag'
import type { Proposal } from '../ai/intake'

/**
 * The Inferred tag, with a thumbs up (keep it) and a thumbs down (say what to change or add, sent to the chat as the researcher's own message), on the research goal, the audience profile or the learning objectives when the
 * AI wrote them itself. Nothing when the researcher's own words are there, or once they kept it (`kept` holds the keys of what they kept).
 */
export function briefTag(
  proposal: Pick<Proposal, 'inferredBrief' | 'inferredFields' | 'inferredAudience'>,
  field: 'goal' | 'audience' | 'objectives',
  text: string,
  name: string,
  kept: string[],
  onKeep: (key: string) => void,
  onAdjust: (request: string) => void,
) {
  const key = `${field}:${text}`
  const written = field === 'audience' ? !!proposal.inferredAudience : proposal.inferredBrief && (proposal.inferredFields ?? ['goal', 'objectives']).includes(field)
  return written && !kept.includes(key) ? <InferredTag onConfirm={() => onKeep(key)} onReject={(wanted) => onAdjust(`Change the ${name}: ${wanted}`)} /> : undefined
}
