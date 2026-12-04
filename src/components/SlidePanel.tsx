import type { ReactNode } from 'react'

/** The width of a side panel. */
export const PANEL_WIDTH = '419px'

/** The right column's width: fixed (Tamy, 2026-12-04: it can no longer be dragged; it could since 2026-11-13). Panels in the column read the variable. */
export const RIGHT_PANEL_WIDTH = 'var(--right-panel-width, 419px)'

/** The Ask AI panel's width on the left, which the researcher can widen by dragging its edge (Tamy, 2026-12-04), from the panels' width up to this. */
export const ASK_AI_WIDTH = 'var(--ask-ai-width, 419px)'
export const MIN_ASK_AI = 419
export const MAX_ASK_AI = 720

/** How long a panel takes to slide in or out (keep in step with `duration-500` below). */
export const SLIDE_MS = 500

/**
 * A side panel that slides to its screen edge when hidden (and back in when shown): its width animates to 0 while the panel keeps its own
 * width, anchored to the edge it leaves through, so it moves off-screen instead of squashing. Hidden content stays mounted but inert.
 */
export function SlidePanel({ open, side, width = PANEL_WIDTH, resizing = false, children }: { open: boolean; side: 'left' | 'right'; width?: string; /** While the researcher drags its edge: no slide animation, so the width follows the pointer. */ resizing?: boolean; children: ReactNode }) {
  return (
    <div
      className={`flex shrink-0 overflow-hidden ${resizing ? '' : 'transition-[width] duration-500 ease-in-out motion-reduce:transition-none'} ${side === 'left' ? 'justify-end' : 'justify-start'}`}
      style={{ width: open ? width : 0 }}
      inert={!open}
      aria-hidden={!open}
    >
      {children}
    </div>
  )
}
