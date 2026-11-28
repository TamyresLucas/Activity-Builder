import { MIN_OBJECTIVES, hasStudyDetails } from '../types'
import type { Clarification, Proposal } from '../ai/intake'

/** Which Study Plan cards have what they need to be shown. */
export interface PlanCards {
  goal: boolean
  objectives: boolean
  audience: boolean
  details: boolean
}

/** A question about the study's focus: the goal written so far is a guess the answer may change. */
const ASKS_FOCUS = /\bfocus\b/i

/**
 * Each card of the Study Plan shows as soon as the chat has collected what it holds (Tamy, 2026-11-27), instead of the whole plan once everything is in:
 * - the research goal once it is written, except while the chat asks about the study's focus (the goal is then a guess the answer may change);
 * - the learning objectives once there are at least `MIN_OBJECTIVES` in the plan (objectives offered as checkboxes are held on `Proposal.suggested`, not here, until picked);
 * - the audience profile once it is written or chosen from the project's profiles;
 * - the study details once there is any.
 * Build study still waits for the whole plan (`planGaps`): this only decides what is on screen.
 */
export function planCards(proposal: Proposal | null | undefined, pending?: Clarification | null): PlanCards {
  if (!proposal) return { goal: false, objectives: false, audience: false, details: false }
  return {
    goal: !!proposal.goal.trim() && !ASKS_FOCUS.test(pending?.question ?? ''),
    objectives: (proposal.objectives?.length ?? 0) >= MIN_OBJECTIVES,
    audience: !!proposal.audience.trim() || !!proposal.audienceSelection,
    details: hasStudyDetails(proposal.details),
  }
}

/** Whether any card of the three the plan is made of (goal, objectives, audience) is ready: the plan opens with the first one. */
export const anyPlanCard = (cards: PlanCards) => cards.goal || cards.objectives || cards.audience

/** The Study Plan's items the Ask AI toggle can pick (Tamy, 2026-11-28), in the plan's order, with the words the chat box's prefix uses for each. */
export const PLAN_ASK_ITEMS = [
  { id: 'goal', words: 'the research goal' },
  { id: 'audience', words: 'the audience profile' },
  { id: 'objectives', words: 'the learning objectives' },
  { id: 'details', words: 'the study details' },
] as const

/** "the research goal, the audience profile: " for the items picked with Ask AI, as the builder's cards put it in front of the message (`askAiPrefix` in App.tsx). */
export function planAskPrefix(ids: string[]): string {
  const parts = PLAN_ASK_ITEMS.filter((i) => ids.includes(i.id)).map((i) => i.words)
  return parts.length ? `${parts.join(', ')}: ` : ''
}
