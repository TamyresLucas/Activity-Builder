import { useState } from 'react'
import { COLLAPSE_PAST, doubleClickWidth } from '../narrowPanels'

/**
 * A side panel's edge toward the study: drag it, or use the arrow keys, to change the panel's width between `min` and `max`. A double-click goes back to the default width, or from the default
 * to the widest this window allows, for people who can't drag (Tamy, 2026-12-29; QUAL-2894). The chat has had it since 2026-12-04, every side panel since 2026-12-30.
 * Dragged past its least width (or one more arrow key at it), the panel collapses (Tamy, 2026-12-30); it opens again at the width it had before that drag.
 */
export function ResizeEdge({ label, side, width, min, max, onResize, onCollapse, reopen, onDragging, className = '' }: {
  label: string
  /** Where the panel is: its edge is on the other side, so dragging toward the study widens it. */ side: 'left' | 'right'
  width: number
  min: number
  max: number
  onResize: (width: number) => void
  /** Hides the panel; the top bar's buttons show it again. */ onCollapse: () => void
  /** The label of the top bar's button that shows it again: it takes the focus after the keyboard collapses the panel. */ reopen: string
  /** The panel follows the pointer without its slide animation meanwhile. */ onDragging: (dragging: boolean) => void
  className?: string
}) {
  const [held, setHeld] = useState(false)
  const toward = side === 'left' ? 1 : -1
  const resize = (next: number) => onResize(Math.round(Math.min(max, Math.max(min, next))))
  const start = (e: React.PointerEvent) => {
    if (e.button !== 0) return
    e.preventDefault()
    const from = e.clientX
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
    const end = () => {
      setHeld(false)
      onDragging(false)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', end)
      window.removeEventListener('pointercancel', end)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', end)
    window.addEventListener('pointercancel', end)
  }
  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={label}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={width}
      tabIndex={0}
      onPointerDown={start}
      onDoubleClick={() => resize(doubleClickWidth(width, max))}
      onKeyDown={(e) => {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return
        const wider = (e.key === 'ArrowRight') === (side === 'left')
        // A held key stops at the least width; a new press there collapses the panel.
        if (!wider && width <= min) {
          if (e.repeat) return
          onCollapse()
          requestAnimationFrame(() => document.querySelector<HTMLElement>(`header button[aria-label="${reopen}"]`)?.focus())
        } else resize(width + (wider ? 16 : -16))
      }}
      className={`z-10 w-1 shrink-0 cursor-col-resize touch-none transition-colors hover:bg-border focus-visible:bg-accent-foreground focus-visible:outline-none ${held ? 'bg-accent-foreground' : ''} ${className}`}
    />
  )
}
