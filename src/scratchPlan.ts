import type { AttachedFile } from './ai/attachedFile'
import type { ProposedQuestion } from './ai/intake'
import type { ResearchTypeId } from './researchTypes'
import { NAME_LENGTH, type BriefField } from './types'

/**
 * What the researcher fills in when they create a study from scratch: one page (Tamy, 2026-11-12, from Zolin's feedback in the 2026-11-10 meeting) with the study name and research goal
 * (required), the audience profile (optional) and a file to import (optional). Create study opens the builder; with a file, it first reads the file, which fills the name, goal and
 * audience left empty, and its questions and the learning objectives the AI read from it are already in the study. The research method is Custom, picked later in Settings.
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
  /** Imported file: the brief fields the AI wrote because the file did not have them (tagged Inferred), and what could not be built exactly as written (said in the chat). */
  inferred?: BriefField[]
  importNotes?: string[]
  /** Imported file: the welcome and goodbye messages it has, kept as written (not tagged Inferred). */
  welcome?: string
  goodbye?: string
}

export const EMPTY_SCRATCH_PLAN: ScratchPlan = { name: '', goal: '', objectives: ['', ''], audience: '' }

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

/** The audience is optional (Zolin, 2026-11-10: only the name and goal are required); once typed it needs a few words. */
const audienceProblem = (plan: ScratchPlan) => (plan.audience.trim() && plan.audience.trim().length < MIN_AUDIENCE_LENGTH ? 'Say a little more about who will take part, or leave it empty.' : undefined)

/** What is wrong with each field of the page (the name and research goal are required, the audience only checked once typed), by field, so each shows under its own control. Empty when it can go on. */
export function detailsProblems(plan: ScratchPlan): Partial<Record<'name' | 'goal' | 'audience', string>> {
  const all = { name: nameProblem(plan), goal: goalProblem(plan), audience: audienceProblem(plan) }
  return Object.fromEntries(Object.entries(all).filter(([, v]) => v)) as Partial<Record<'name' | 'goal' | 'audience', string>>
}

/** The name and goal are filled and nothing typed is invalid: the study can be built. */
export const planReady = (plan: ScratchPlan) => Object.keys(detailsProblems(plan)).length === 0
