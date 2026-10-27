import { detectResearchType, type ResearchTypeId } from '../researchTypes'
import type { Proposal } from '../ai/intake'

/** What the research type is read from: the name, the goal and the questions of the proposal. */
export const briefOf = (p: Pick<Proposal, 'name' | 'goal' | 'questions'>) => [p.name, p.goal, ...p.questions.map((q) => q.text)].filter(Boolean).join('\n')

/**
 * Auto mode, once the method is chosen: the research type. The AI reads the brief (rules read it when no model answers). Every type is available for every method, so what is named is what is
 * used. The type the AI named while it read the first message is the starting point, so one call is enough when it already knows.
 */
export async function chooseResearchType(
  proposal: Pick<Proposal, 'name' | 'goal' | 'questions' | 'researchType'>,
  askAi: (brief: string) => Promise<ResearchTypeId>,
): Promise<{ type: ResearchTypeId }> {
  const brief = briefOf(proposal)
  let named: ResearchTypeId | undefined = proposal.researchType
  if (!named) {
    try {
      named = await askAi(brief)
    } catch {
      named = detectResearchType(brief)
    }
  }
  return { type: named ?? 'unknown' }
}
