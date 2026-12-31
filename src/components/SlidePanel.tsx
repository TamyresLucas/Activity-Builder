import type { ReactNode, Ref } from 'react'
import { SIDE_PANEL } from '../narrowPanels'

/** The width of a side panel. */
export const PANEL_WIDTH = `${SIDE_PANEL}px`

/** The right column's width, which the researcher can drag (Tamy, 2026-12-30; it was fixed from 2026-12-04). Panels in the column read the variable. */
export const RIGHT_PANEL_WIDTH = `var(--right-panel-width, ${PANEL_WIDTH})`

/** The Ask AI panel's width on the left, which the researcher can widen by dragging its edge (Tamy, 2026-12-04), from the panels' width up to this. */
export const ASK_AI_WIDTH = `var(--ask-ai-width, ${PANEL_WIDTH})`
export const MIN_ASK_AI = SIDE_PANEL
export const MAX_ASK_AI = 720

/** The card an open panel is in on tablet widths; the panel scrolls in what is left of the window's height. */
export const FLOATING_CARD = 'pointer-events-auto relative flex max-h-full min-h-0 w-full flex-col overflow-hidden rounded-lg border border-border bg-surface [&>aside]:min-h-0 [&>aside]:w-full! [&>aside]:shrink [&>aside]:border-x-0'

/** How long a panel takes to slide in or out (keep in step with `duration-500` below). */
export const SLIDE_MS = 500

/**
 * A side panel that slides to its screen edge when hidden (and back in when shown): its width animates to 0 while the panel keeps its own
 * width, anchored to the edge it leaves through, so it moves off-screen instead of squashing. The right one isn't clipped: what overflows is past the window's edge, and its resize edge reaches over the study. Hidden content stays mounted but inert.
 */
export function SlidePanel({ open, side, width = PANEL_WIDTH, resizing = false, drawer = false, covered = false, floating = false, half, ref, children }: { open: boolean; side: 'left' | 'right'; width?: string; /** While the researcher drags its edge: no slide animation, so the width follows the pointer. */ resizing?: boolean; /** Over the study instead of beside it (a window too narrow for every column); the content stays mounted when this changes. */ drawer?: boolean; /** Open, but under another panel (a phone's chat): it can't be reached. */ covered?: boolean; /** It holds a floating card (tablet widths): it opens and closes at once, and the study can be reached around the card. */ floating?: boolean; /** A phone's review: this panel takes only the top or the bottom half of the screen. */ half?: 'top' | 'bottom'; ref?: Ref<HTMLDivElement>; children: ReactNode }) {
  return (
    <div
      ref={ref}
      tabIndex={drawer || floating ? -1 : undefined}
      className={`flex shrink-0 outline-none ${side === 'left' ? 'overflow-hidden' : ''} ${drawer ? `absolute ${half === 'top' ? 'top-0 bottom-1/2' : half === 'bottom' ? 'top-1/2 bottom-0 border-t border-border' : 'inset-y-0'} ${side === 'left' ? `left-0 z-30 ${open ? 'sheet-enter' : ''}` : 'right-0 z-20'} ${open && !floating ? 'shadow-lg' : ''}` : 'relative'} ${floating ? 'pointer-events-none' : ''} ${resizing || floating ? '' : 'transition-[width] duration-500 ease-in-out motion-reduce:transition-none'} ${side === 'left' ? 'justify-end' : 'justify-start'}`}
      style={{ width: open ? width : 0 }}
      inert={!open || covered}
      aria-hidden={!open || covered}
    >
      {children}
    </div>
  )
}
