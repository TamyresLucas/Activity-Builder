import { createContext, useContext } from 'react'
import { AskAiToggle } from '@discuss-ds/ui'
import { IconTip } from './IconTip'

/**
 * What the study's text cards (research goal, audience profile, learning objectives, a question's Context for AI) share with the canvas's Ask AI toggles (Tamy, 2026-11-25): the ids picked
 * for the chat and how to pick one. App provides it; without it the cards show no toggle.
 */
export const AskAiContext = createContext<{ ids: string[]; toggle: (id: string, pressed: boolean) => void } | null>(null)

/** The ids the chat box's prefix names for the study's texts. A question's Context for AI is `context:<question id>`. */
export const ASK_AI_TEXT_IDS = { goal: 'goal', audience: 'audience', objectives: 'objectives', background: 'background' } as const
export const contextAskAiId = (questionId: string) => `context:${questionId}`

/** The Ask AI toggle on a text card's label line: shown while the card is hovered or focused, or while it is on, as on the canvas's cards. Always below 1024px, where there is often no hover. */
export function CardAskAi({ id, label }: { id: string; label: string }) {
  const ask = useContext(AskAiContext)
  if (!ask) return null
  return (
    <IconTip label="Edit with AI" wrap>
      <AskAiToggle
        aria-label={`Edit the ${label} with AI`}
        type="action"
        pressed={ask.ids.includes(id)}
        onPressedChange={(pressed) => ask.toggle(id, pressed)}
        onClick={(e) => e.stopPropagation()}
        onMouseDown={(e) => e.stopPropagation()}
        className="opacity-0 max-lg:opacity-100 transition-opacity group-hover/ask:opacity-100 group-focus-within/ask:opacity-100 focus-visible:opacity-100 data-[state=on]:opacity-100"
      />
    </IconTip>
  )
}
