import { createContext, useContext, type MouseEvent, type PointerEvent } from 'react'
import { AskAiToggle } from '@discuss-ds/ui'
import { IconTip } from './IconTip'

/**
 * What the study's text cards (research goal, audience profile, learning objectives, a question's Context for AI) share with the canvas's Ask AI toggles (Tamy, 2026-11-25): the ids picked
 * for the chat and how to pick one. App provides it; without it the cards show no toggle.
 */
export const AskAiContext = createContext<{ ids: string[]; toggle: (id: string, pressed: boolean) => void; /** Tablets and phones: a tap on the card tags it in the Ask AI box. */ tap?: (id: string) => void } | null>(null)

/** The ids the chat box's prefix names for the study's texts. A question's Context for AI is `context:<question id>`. */
export const ASK_AI_TEXT_IDS = { goal: 'goal', audience: 'audience', objectives: 'objectives', background: 'background' } as const
export const contextAskAiId = (questionId: string) => `context:${questionId}`

/**
 * A tap on anything in a card, before the control tapped gets it, as several keep their clicks to themselves. What a card's menus and tooltips hold is outside it on the page, though React sends
 * their clicks through it too: those don't count. A menu's button counts when it is pressed: the menu opens then and takes the rest of the tap, so no click follows.
 * A click the app makes itself to open an underlined mistake's card on hover (`useWidePopups`) doesn't count: hovering selects nothing.
 */
export const tapInside = (onTap: () => void) => ({
  onClickCapture: (e: MouseEvent) => {
    if (!e.isTrusted && (e.target as Element).closest('[data-mark]')) return
    if (e.currentTarget.contains(e.target as Node)) onTap()
  },
  onPointerDownCapture: (e: PointerEvent) => {
    const target = e.target as Element
    if (e.button === 0 && e.currentTarget.contains(target) && target.closest('[aria-haspopup="menu"]')) onTap()
  },
})

/**
 * Tablets and phones (Tamy, 2026-12-31): a tap anywhere in a text card tags it in the Ask AI box, as on a question's card, and the card shows as selected while it is. What was tapped still does
 * its own thing: the text is edited, the info icon says what the card is for. Null where a click edits the card instead (a wide window, the phone's menu).
 */
export function useTapToAsk(id?: string) {
  const ask = useContext(AskAiContext)
  if (!ask?.tap || !id) return null
  return { tagged: ask.ids.includes(id), handlers: tapInside(() => ask.tap!(id)) }
}

/** The Ask AI toggle on a text card's label line: shown while the card is hovered or focused, or while it is on, as on the canvas's cards. Always in the phone's menu, where there is often no hover.
 * Where a tap on the card does the same, it shows only when the keyboard reaches it: the card itself can't be reached, so without it there would be no way but a pointer (WCAG 2.1.1). */
export function CardAskAi({ id, label }: { id: string; label: string }) {
  const ask = useContext(AskAiContext)
  if (!ask) return null
  return (
    <IconTip label="Edit with AI" wrap>
      <AskAiToggle
        aria-label={`Edit the ${label} with AI`}
        type="action"
        pressed={ask.ids.includes(id)}
        // Where a tap tags the card, the press has done so by now (`tapInside`): it only ever turns on.
        onPressedChange={(pressed) => ask.toggle(id, !!ask.tap || pressed)}
        onClick={(e) => e.stopPropagation()}
        onMouseDown={(e) => e.stopPropagation()}
        className={ask.tap ? 'pointer-events-none opacity-0 focus-visible:opacity-100' : 'opacity-0 max-lg:opacity-100 transition-opacity group-hover/ask:opacity-100 group-focus-within/ask:opacity-100 focus-visible:opacity-100 data-[state=on]:opacity-100'}
      />
    </IconTip>
  )
}
