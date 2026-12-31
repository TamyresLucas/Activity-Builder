import { useEffect, useRef, useState } from 'react'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@discuss-ds/ui'
import { focusToggle } from './PanelToggle'
import { COLLAPSE_PAST, RESIZE_STEP, SIDE_PANEL, doubleClickWidth } from '../narrowPanels'

/** How long a click waits for a second one before it opens the menu, ms. */
const DOUBLE_CLICK_MS = 300

/**
 * A side panel's edge toward the study: drag it, or use the arrow keys, to change the panel's width between `min` and `max`. A double-click goes back to the default width, or from the default
 * to the widest this window allows, for people who can't drag (Tamy, 2026-12-29; QUAL-2894). The chat has had it since 2026-12-04, every side panel since 2026-12-30.
 * A click opens a menu to set the width in steps, so every width can be reached without dragging (WCAG 2.5.7). The line is 4px, its pointer target 24px (WCAG 2.5.8): the study keeps clear of it
 * (EDGE_GUTTER in narrowPanels.ts).
 * Dragged past its least width (or one more arrow key at it), the panel collapses (Tamy, 2026-12-30); it opens again at the width it had before that drag.
 */
export function ResizeEdge({ label, side, width, min, max, onResize, onCollapse, reopen, onDragging, className = '' }: {
  label: string
  /** Where the panel is: its edge is on the other side, so dragging toward the study widens it. */ side: 'left' | 'right'
  width: number
  min: number
  max: number
  onResize: (width: number) => void
  /** Hides the panel; its button shows it again. */ onCollapse: () => void
  /** The label of the button that shows it again: it takes the focus after the keyboard collapses the panel. */ reopen: string
  /** The panel follows the pointer without its slide animation meanwhile. */ onDragging: (dragging: boolean) => void
  className?: string
}) {
  const [held, setHeld] = useState(false)
  /** Where the edge was clicked: the menu stays there while the edge moves, so Wider can be clicked again. */
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null)
  const edge = useRef<HTMLDivElement>(null)
  const click = useRef<number>(undefined)
  useEffect(() => () => window.clearTimeout(click.current), [])
  const toward = side === 'left' ? 1 : -1
  const resize = (next: number) => onResize(Math.round(Math.min(max, Math.max(min, next))))
  const start = (e: React.PointerEvent) => {
    if (e.button !== 0) return
    e.preventDefault()
    const from = e.clientX
    const at = { x: e.clientX, y: e.clientY }
    window.clearTimeout(click.current)
    setHeld(true)
    onDragging(true)
    // A click's small slip is not a drag, so a double-click finds the width it started from.
    let dragging = false
    const move = (ev: PointerEvent) => {
      dragging ||= Math.abs(ev.clientX - from) > 3
      if (!dragging) return
      const next = width + toward * (ev.clientX - from)
      if (next < min - COLLAPSE_PAST) {
        end()
        onResize(width)
        onCollapse()
      } else resize(next)
    }
    const up = () => {
      end()
      // A second click within the wait is a double-click instead.
      if (!dragging) click.current = window.setTimeout(() => setMenu(at), DOUBLE_CLICK_MS)
    }
    const end = () => {
      setHeld(false)
      onDragging(false)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', end)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', end)
  }
  return (
    <>
    <div
      ref={edge}
      role="separator"
      aria-orientation="vertical"
      aria-label={label}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={width}
      tabIndex={0}
      onPointerDown={start}
      onDoubleClick={() => {
        window.clearTimeout(click.current)
        resize(doubleClickWidth(width, max))
      }}
      onKeyDown={(e) => {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return
        const wider = (e.key === 'ArrowRight') === (side === 'left')
        // A held key stops at the least width; a new press there collapses the panel.
        if (!wider && width <= min) {
          if (e.repeat) return
          onCollapse()
          focusToggle(reopen)
        } else resize(width + (wider ? 16 : -16))
      }}
      className={`group z-10 flex w-6 shrink-0 cursor-col-resize touch-none outline-none ${side === 'left' ? '' : 'pl-3'} ${className}`}
    >
      <span aria-hidden className={`w-1 transition-colors group-hover:bg-border group-focus-visible:bg-accent-foreground ${held || menu ? 'bg-accent-foreground' : ''}`} />
    </div>
    {/* Beside the edge, not in it: its clicks and keys would reach the edge's own handlers. */}
    <DropdownMenu open={!!menu} onOpenChange={(open) => !open && setMenu(null)}>
      <DropdownMenuTrigger asChild>
        <span aria-label={label} tabIndex={-1} className="pointer-events-none fixed size-0" style={{ left: menu?.x, top: menu?.y }} />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        className="w-48"
        onCloseAutoFocus={(e) => {
          e.preventDefault()
          edge.current?.focus({ preventScroll: true })
        }}
      >
        {/* These two keep the menu open, to click again. */}
        <DropdownMenuItem disabled={width >= max} onSelect={(e) => { e.preventDefault(); resize(width + RESIZE_STEP) }}>Wider</DropdownMenuItem>
        <DropdownMenuItem disabled={width <= min} onSelect={(e) => { e.preventDefault(); resize(width - RESIZE_STEP) }}>Narrower</DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem disabled={width === SIDE_PANEL} onSelect={() => resize(SIDE_PANEL)}>Default width</DropdownMenuItem>
        <DropdownMenuItem disabled={width >= max} onSelect={() => resize(max)}>Widest</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
    </>
  )
}
