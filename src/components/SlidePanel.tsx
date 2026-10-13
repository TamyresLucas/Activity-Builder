import type { ReactNode } from 'react'

/** The width of a side panel, and of the chat when it is expanded (half the screen, at most 720px). */
export const PANEL_WIDTH = '419px'
export const WIDE_PANEL_WIDTH = 'min(720px, 50vw)'

/** How long a panel takes to slide in or out (keep in step with `duration-500` below). */
export const SLIDE_MS = 500

/**
 * A side panel that slides to its screen edge when hidden (and back in when shown): its width animates to 0 while the panel keeps its own
 * width, anchored to the edge it leaves through, so it moves off-screen instead of squashing. Hidden content stays mounted but inert.
 */
export function SlidePanel({ open, side, width = PANEL_WIDTH, children }: { open: boolean; side: 'left' | 'right'; width?: string; children: ReactNode }) {
  return (
    <div
      className={`flex shrink-0 overflow-hidden transition-[width] duration-500 ease-in-out motion-reduce:transition-none ${side === 'left' ? 'justify-end' : 'justify-start'}`}
      style={{ width: open ? width : 0 }}
      inert={!open}
      aria-hidden={!open}
    >
      {children}
    </div>
  )
}
