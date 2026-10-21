import { detectResearchType, typeForMethod, type ResearchTypeId } from '../researchTypes'
import type { Proposal } from '../ai/intake'
import type { ResearchMethod } from '../types'

/** What the research type is read from: the name, the goal and the questions of the proposal. */
export const briefOf = (p: Pick<Proposal, 'name' | 'goal' | 'questions'>) => [p.name, p.goal, ...p.questions.map((q) => q.text)].filter(Boolean).join('\n')

/**
 * Auto mode, once the method is chosen: the research type for it. The AI reads the brief (rules read it when no model answers), and a type the method cannot do becomes Not sure with
 * a line that says so (`typeForMethod`). The type the AI named while it read the first message is the starting point, so one call is enough when it already knows.
 */
export async function chooseResearchType(
  proposal: Pick<Proposal, 'name' | 'goal' | 'questions' | 'researchType'>,
  method: ResearchMethod,
  askAi: (brief: string) => Promise<ResearchTypeId>,
): Promise<{ type: ResearchTypeId; note?: string }> {
  const brief = briefOf(proposal)
  let named: ResearchTypeId | undefined = proposal.researchType
  if (!named) {
    try {
      named = await askAi(brief)
    } catch {
      named = detectResearchType(brief)
    }
  }
  return typeForMethod(method, named)
}
