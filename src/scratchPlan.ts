import type { AttachedFile } from './ai/attachedFile'
import type { ProposedQuestion } from './ai/intake'
import type { ResearchTypeId } from './researchTypes'
import { MAX_OBJECTIVE_LENGTH, MAX_OBJECTIVES, MIN_OBJECTIVE_LENGTH, MIN_OBJECTIVES, NAME_LENGTH } from './types'

/**
 * What the researcher fills in when they create a study from scratch (Tamy, 2026-11-09): the same parts as the Study Plan of the AI-guided setup. The first step only imports a file (optional),
 * which is analyzed to pre-fill the rest; the second takes the name, research goal and audience profile (all required); the third the learning objectives, which the AI drafts from them and the file; the fourth the research method (Tamy, 2026-11-09). The name,
 * goal, audience and research method are required; the learning objectives can be left for later (they are then empty in the builder).
 */
export interface ScratchPlan {
  name: string
  goal: string
  /** One line per objective; empty lines are dropped when the study is created. */
  objectives: string[]
  /** A profile of the project (`src/projectAudiences.ts`), when the researcher chose one. */
  audienceSelection?: string
  /** The audience in the researcher's words, when they described a new one. */
  audience: string
  researchType?: ResearchTypeId
  /** The file they imported (a brief, a discussion guide): kept with the study for the assistants, like the AI-guided setup's attachments. */
  file?: AttachedFile
  /** The questions read from the imported file: the study starts with them. */
  questions?: ProposedQuestion[]
}

export const EMPTY_SCRATCH_PLAN: ScratchPlan = { name: '', goal: '', objectives: ['', ''], audience: '' }

export type ScratchStep = 'import' | 'details' | 'objectives' | 'method'

export const SCRATCH_STEPS: { id: ScratchStep; title: string; optional: boolean }[] = [
  { id: 'import', title: 'Import a file', optional: true },
  { id: 'details', title: 'Study details', optional: false },
  { id: 'objectives', title: 'Learning objectives', optional: true },
  { id: 'method', title: 'Research method', optional: false },
]

/** The shortest goal worth keeping: a few words that say what the study should learn. */
export const MIN_GOAL_LENGTH = 10

export const filledObjectives = (plan: Pick<ScratchPlan, 'objectives'>) => plan.objectives.map((o) => o.trim()).filter(Boolean)

const nameProblem = (plan: ScratchPlan) => {
  const n = plan.name.trim().length
  if (n < NAME_LENGTH.min) return `Give your study a name of at least ${NAME_LENGTH.min} characters.`
  if (n > NAME_LENGTH.max) return `Keep the name to ${NAME_LENGTH.max} characters.`
  return undefined
}

const goalProblem = (plan: ScratchPlan) => (!plan.goal.trim() ? 'Write the research goal: what the study should help you learn or decide.' : plan.goal.trim().length < MIN_GOAL_LENGTH ? 'Say a little more about what the study should learn.' : undefined)

/** The shortest audience worth keeping: who takes part, in a few words. */
export const MIN_AUDIENCE_LENGTH = 10

const audienceProblem = (plan: ScratchPlan) => (!plan.audience.trim() ? 'Describe who will take part in this study.' : plan.audience.trim().length < MIN_AUDIENCE_LENGTH ? 'Say a little more about who will take part.' : undefined)

function objectivesProblem(plan: ScratchPlan): string | undefined {
  const filled = filledObjectives(plan)
  if (!filled.length) return undefined
  if (filled.length < MIN_OBJECTIVES) return `Add at least ${MIN_OBJECTIVES} learning objectives, or leave them all empty.`
  if (filled.length > MAX_OBJECTIVES) return `Keep it to ${MAX_OBJECTIVES} learning objectives.`
  if (filled.some((o) => o.length < MIN_OBJECTIVE_LENGTH)) return `Each objective needs at least ${MIN_OBJECTIVE_LENGTH} characters.`
  if (filled.some((o) => o.length > MAX_OBJECTIVE_LENGTH)) return `Keep each objective to ${MAX_OBJECTIVE_LENGTH} characters.`
  return undefined
}

const methodProblem = (plan: ScratchPlan) => (plan.researchType ? undefined : 'Choose a research method.')

/** What is wrong with each field of the details step (name, research goal and audience profile, all required since 2026-11-09), by field, so each shows under its own control. Empty when it can go on. */
export function detailsProblems(plan: ScratchPlan): Partial<Record<'name' | 'goal' | 'audience', string>> {
  const all = { name: nameProblem(plan), goal: goalProblem(plan), audience: audienceProblem(plan) }
  return Object.fromEntries(Object.entries(all).filter(([, v]) => v)) as Partial<Record<'name' | 'goal' | 'audience', string>>
}

/** What is wrong with the step as filled in, or nothing when it can go on. */
export function stepProblem(step: ScratchStep, plan: ScratchPlan): string | undefined {
  if (step === 'details') return Object.values(detailsProblems(plan))[0]
  if (step === 'objectives') return objectivesProblem(plan)
  if (step === 'method') return methodProblem(plan)
  return undefined
}

/** Every required part is filled and nothing typed is invalid: the study can be created. */
export const planReady = (plan: ScratchPlan) => SCRATCH_STEPS.every((s) => !stepProblem(s.id, plan))
