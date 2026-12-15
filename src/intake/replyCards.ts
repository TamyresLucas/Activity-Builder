import type { Proposal } from '../ai/intake'
import { isReadCheck } from './agent'
import { planCards } from './planCards'

export type PlanCardKey = 'goal' | 'audience' | 'objectives'

/** What a plan card shows, to tell a changed part from one already shown. */
const cardText = (p: Proposal, key: PlanCardKey): string =>
  key === 'goal' ? p.goal.trim() : key === 'audience' ? `${p.audienceSelection ?? ''}|${p.audience.trim()}` : (p.objectives ?? []).join('\n')

/**
 * Without the Study Plan panel (first release, `FEATURES.studyPlanPanel` off; Tamy, 2026-12-15, as the handoff's "Plan cards in the reply" says): which plan cards each AI reply shows.
 * A part shows as a card in the reply that writes it, once it is complete by the plan's own rules (`planCards`), and again in a later reply only when its text changed; earlier cards stay as
 * history. Like the panel, no card shows in the reply that reads back a file ("Did I get that right?"), nor, before the first card, in a reply that asks a pick question settling the goal.
 */
export function replyPlanCards(messages: readonly { id: string; role: 'user' | 'ai'; proposal?: Proposal }[]): Map<string, PlanCardKey[]> {
  const shown: Partial<Record<PlanCardKey, string>> = {}
  const out = new Map<string, PlanCardKey[]>()
  for (const m of messages) {
    const p = m.role === 'ai' ? m.proposal : undefined
    if (!p) continue
    if (p.clarifications.some((c) => isReadCheck(c.question))) continue
    const anyShown = Object.keys(shown).length > 0
    if (!anyShown && p.clarifications.some((c) => c.about && c.choices?.length)) continue
    const done = planCards(p)
    // The plan opens with the research goal (Tamy, 2026-12-08): an audience alone doesn't show a card.
    if (!anyShown && !done.goal) continue
    const keys = (['goal', 'audience', 'objectives'] as const).filter((key) => done[key] && shown[key] !== cardText(p, key))
    for (const key of keys) shown[key] = cardText(p, key)
    if (keys.length) out.set(m.id, keys)
  }
  return out
}
