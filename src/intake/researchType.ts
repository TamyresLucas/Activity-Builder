import { detectResearchType, fitsMode, type ResearchTypeId } from '../researchTypes'
import type { ResearchMethod } from '../types'
import type { Proposal } from '../ai/intake'

/** What the research type is read from: the name, the goal and the questions of the proposal. */
export const briefOf = (p: Pick<Proposal, 'name' | 'goal' | 'questions'>) => [p.name, p.goal, ...p.questions.map((q) => q.text)].filter(Boolean).join('\n')

/**
 * Auto mode, once the data collection mode is chosen: the research method, from the ones offered with that mode. The AI reads the brief (rules read it when no model answers); The one the AI named while it read the first message is the starting point when it fits the mode, so one call is enough when it already knows.
 */
export async function chooseResearchType(
  proposal: Pick<Proposal, 'name' | 'goal' | 'questions' | 'researchType'>,
  method: ResearchMethod,
  askAi: (brief: string, method: ResearchMethod) => Promise<ResearchTypeId | { type: ResearchTypeId; reason?: string }>,
): Promise<{ type: ResearchTypeId; reason?: string }> {
  const brief = briefOf(proposal)
  // A method named while the first message was read counts only when it is offered with this data collection mode.
  let named: ResearchTypeId | undefined = proposal.researchType && proposal.researchType !== 'unknown' && fitsMode(proposal.researchType, method) ? proposal.researchType : undefined
  let reason: string | undefined
  if (!named) {
    try {
      const answer = await askAi(brief, method)
      named = typeof answer === 'string' ? answer : answer.type
      reason = typeof answer === 'string' ? undefined : answer.reason
    } catch {
      named = detectResearchType(brief, method)
    }
  }
  const type = named ?? 'unknown'
  return { type, ...(reason && type !== 'unknown' ? { reason } : {}) }
}
