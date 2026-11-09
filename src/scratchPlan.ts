import type { AttachedFile } from './ai/attachedFile'
import type { ResearchTypeId } from './researchTypes'
import { MAX_OBJECTIVE_LENGTH, MAX_OBJECTIVES, MIN_OBJECTIVE_LENGTH, MIN_OBJECTIVES, NAME_LENGTH } from './types'

/**
 * What the researcher fills in when they create a study from scratch (Tamy, 2026-11-09): the same parts as the Study Plan of the AI-guided setup, one step each. The name and the research method
 * are required; the goal, the learning objectives and the audience profile can be left for later (they are then empty in the builder, as before).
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
}

export const EMPTY_SCRATCH_PLAN: ScratchPlan = { name: '', goal: '', objectives: ['', ''], audience: '' }

export type ScratchStep = 'start' | 'goal' | 'objectives' | 'audience' | 'method'

export const SCRATCH_STEPS: { id: ScratchStep; title: string; optional: boolean }[] = [
  { id: 'start', title: 'Study name', optional: false },
  { id: 'goal', title: 'Research goal', optional: true },
  { id: 'objectives', title: 'Learning objectives', optional: true },
  { id: 'audience', title: 'Audience profile', optional: true },
  { id: 'method', title: 'Research method', optional: false },
]

/** The shortest goal worth keeping: a few words that say what the study should learn. */
export const MIN_GOAL_LENGTH = 10

export const filledObjectives = (plan: Pick<ScratchPlan, 'objectives'>) => plan.objectives.map((o) => o.trim()).filter(Boolean)

/** What is wrong with the step as filled in, or nothing when it can go on. An optional step left empty can be skipped, so only what was typed is checked there. */
export function stepProblem(step: ScratchStep, plan: ScratchPlan): string | undefined {
  switch (step) {
    case 'start': {
      const n = plan.name.trim().length
      if (n < NAME_LENGTH.min) return `Give your study a name of at least ${NAME_LENGTH.min} characters.`
      if (n > NAME_LENGTH.max) return `Keep the name to ${NAME_LENGTH.max} characters.`
      return undefined
    }
    case 'goal':
      return plan.goal.trim() && plan.goal.trim().length < MIN_GOAL_LENGTH ? 'Say a little more about what the study should learn.' : undefined
    case 'objectives': {
      const filled = filledObjectives(plan)
      if (!filled.length) return undefined
      if (filled.length < MIN_OBJECTIVES) return `Add at least ${MIN_OBJECTIVES} learning objectives, or skip this step.`
      if (filled.length > MAX_OBJECTIVES) return `Keep it to ${MAX_OBJECTIVES} learning objectives.`
      if (filled.some((o) => o.length < MIN_OBJECTIVE_LENGTH)) return `Each objective needs at least ${MIN_OBJECTIVE_LENGTH} characters.`
      if (filled.some((o) => o.length > MAX_OBJECTIVE_LENGTH)) return `Keep each objective to ${MAX_OBJECTIVE_LENGTH} characters.`
      return undefined
    }
    case 'audience':
      return undefined
    case 'method':
      return plan.researchType ? undefined : 'Choose a research method.'
  }
}

/** Whether the step has nothing in it, so its primary button says Skip rather than Next. */
export function stepEmpty(step: ScratchStep, plan: ScratchPlan): boolean {
  switch (step) {
    case 'goal':
      return !plan.goal.trim()
    case 'objectives':
      return filledObjectives(plan).length === 0
    case 'audience':
      return !plan.audienceSelection && !plan.audience.trim()
    default:
      return false
  }
}

/** Every required step is filled and nothing typed is invalid: the study can be created. */
export const planReady = (plan: ScratchPlan) => SCRATCH_STEPS.every((s) => !stepProblem(s.id, plan))
