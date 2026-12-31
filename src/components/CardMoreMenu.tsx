import { useRef, useState, type SyntheticEvent } from 'react'
import { AskAiToggle, Button, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger, Tooltip, TooltipContent, TooltipTrigger } from '@discuss-ds/ui'
import { ArrowDown, ArrowUp, CopySimple, DotsThreeVertical, Eye, ImageSquare, Plus, SlidersHorizontal } from '@phosphor-icons/react'
import { moveInPlace } from '../moveInPlace'

/** What is picked in the menu doesn't reach the card; opening it selects the card (`tapInside`). */
const stop = (e: SyntheticEvent) => e.stopPropagation()

interface Props {
  /** For a screen reader: "question 2", "welcome screen". */
  name: string
  /**
   * Tags the card in the Ask AI box and goes there. A tap on the card does it (Tamy, 2026-12-31), but the card can't be reached by keyboard, so a button shows beside the menu, taking no room,
   * only while the keyboard is on it (WCAG 2.1.1). The press has tagged the card by then (`tapInside`), so it only ever turns on. None in the drag preview.
   */
  askAi?: { label: string; pressed: boolean; onPress: () => void }
  /** A question's 0-based place among the others, to move it up or down. */
  order?: { index: number; count: number; onMove: (toIndex: number) => void }
  /** Phones: opens the card's settings, as selecting the card doesn't there. */
  onSettings?: () => void
  /** Opens the question's settings at Stimulus, to add one (Tamy, 2026-12-31). */
  onAddStimulus?: () => void
  /** Adds a question right below this card. */
  onAddBelow?: () => void
  onDuplicate?: () => void
  onDelete?: () => void
}

/**
 * Tablets and phones only: the actions of a card that has more than one (a question, the welcome, the goodbye) behind one icon button like the studies' More menu (Tamy, 2026-12-31). Without a handler an action isn't offered. There a question is moved by dragging its tag; Move up and Move down are
 * here because dragging can't be the only way (WCAG 2.5.7). They keep the menu open, to move several places, and the study scrolls with the card so the menu stays under the finger.
 */
export function CardMoreMenu({ name, order, askAi, onSettings, onAddStimulus, onAddBelow, onDuplicate, onDelete }: Props) {
  const button = useRef<HTMLButtonElement>(null)
  const [moved, setMoved] = useState(false)
  /** What goes on elsewhere once the menu has closed. */
  const next = useRef<(() => void) | undefined>(undefined)
  const move = (e: Event, by: -1 | 1) => {
    e.preventDefault()
    if (!order) return
    moveInPlace(button.current, () => {
      setMoved(true)
      order.onMove(order.index + by)
    })
  }
  // Preview does nothing yet, so on its own it is no reason for a menu (the goodbye card on a tablet).
  const hasMenu = !!(order || onSettings || onAddBelow || onDuplicate || onDelete)
  return (
    <span className="relative inline-flex">
      {askAi && (
        <span className={`pointer-events-none absolute rounded-sm bg-surface opacity-0 has-focus-visible:opacity-100 ${hasMenu ? 'right-full mr-1' : 'top-1/2 right-0 -translate-y-1/2'}`}>
          <AskAiToggle aria-label={askAi.label} type="action" pressed={askAi.pressed} onPressedChange={askAi.onPress} />
        </span>
      )}
      {hasMenu && (
        <DropdownMenu onOpenChange={() => setMoved(false)}>
          <Tooltip>
            <TooltipTrigger asChild>
              <DropdownMenuTrigger asChild>
                <Button ref={button} type="button" variant="ghost" size="icon-sm" aria-label={`More for ${name}`} onClick={stop} onKeyDown={stop}>
                  {/* Bold: the regular dots are hard to see beside the other icons. */}
                  <DotsThreeVertical size={16} weight="bold" aria-hidden />
                </Button>
              </DropdownMenuTrigger>
            </TooltipTrigger>
            <TooltipContent>More</TooltipContent>
          </Tooltip>
          <DropdownMenuContent
            align="end"
            collisionPadding={16}
            // Scrolls where the screen is shorter than the menu, as on a phone held sideways.
            className="max-h-(--radix-dropdown-menu-content-available-height) overflow-y-auto"
            onClick={stop}
            onKeyDown={stop}
            onCloseAutoFocus={(e) => {
              const then = next.current
              if (!then) return
              // Only once the menu has given the focus back to its button: the settings take it from there, and give it back when they close; and giving it back stopped the scroll to a new question.
              next.current = undefined
              e.preventDefault()
              button.current?.focus({ preventScroll: true })
              then()
            }}
          >
            {onSettings && <DropdownMenuItem icon={<SlidersHorizontal aria-hidden />} onSelect={() => { next.current = onSettings }}>Settings</DropdownMenuItem>}
            {onSettings && <DropdownMenuSeparator />}
            {order && (
              <>
                <DropdownMenuItem icon={<ArrowUp aria-hidden />} disabled={order.index === 0} onSelect={(e) => move(e, -1)}>Move up</DropdownMenuItem>
                <DropdownMenuItem icon={<ArrowDown aria-hidden />} disabled={order.index === order.count - 1} onSelect={(e) => move(e, 1)}>Move down</DropdownMenuItem>
                <span role="status" className="sr-only">{moved ? `Moved to question ${order.index + 1} of ${order.count}` : ''}</span>
                <DropdownMenuSeparator />
              </>
            )}
            {/* Does nothing yet, as the card's Preview button on desktop. */}
            <DropdownMenuItem icon={<Eye aria-hidden />} disabled>Preview (coming soon)</DropdownMenuItem>
            {/* Groups with a line between them, as the studies' menu on the Overview (Tamy, 2026-12-31): what adds a question, then Delete on its own. */}
            {(onAddStimulus || onAddBelow || onDuplicate) && <DropdownMenuSeparator />}
            {onAddStimulus && <DropdownMenuItem icon={<ImageSquare aria-hidden />} onSelect={() => { next.current = onAddStimulus }}>Add stimulus</DropdownMenuItem>}
            {onAddBelow && <DropdownMenuItem icon={<Plus aria-hidden />} onSelect={() => { next.current = onAddBelow }}>Add question below</DropdownMenuItem>}
            {onDuplicate && <DropdownMenuItem icon={<CopySimple aria-hidden />} onSelect={onDuplicate}>Duplicate</DropdownMenuItem>}
            {onDelete && <DropdownMenuSeparator />}
            {onDelete && <DropdownMenuItem variant="destructive" onSelect={onDelete}>Delete</DropdownMenuItem>}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </span>
  )
}
