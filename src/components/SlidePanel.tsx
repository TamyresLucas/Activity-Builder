import { useEffect, useState, type ReactNode } from 'react'

/** How long a panel takes to slide in or out (keep in step with `duration-500` below). */
export const SLIDE_MS = 500

/** True once a panel has been hidden for the whole slide (false again as soon as it is shown), so its "show" button waits for the panel to be gone. */
export function useSlidHidden(hidden: boolean) {
  const [done, setDone] = useState(hidden)
  useEffect(() => {
    if (!hidden) {
      setDone(false)
      return
    }
    const timer = window.setTimeout(() => setDone(true), SLIDE_MS)
    return () => window.clearTimeout(timer)
  }, [hidden])
  return hidden && done
}

/**
 * A side panel that slides to its screen edge when hidden (and back in when shown): its width animates to 0 while the panel keeps its own
 * width, anchored to the edge it leaves through, so it moves off-screen instead of squashing. Hidden content stays mounted but inert.
 */
export function SlidePanel({ open, side, children }: { open: boolean; side: 'left' | 'right'; children: ReactNode }) {
  return (
    <div
      className={`flex shrink-0 overflow-hidden transition-[width] duration-500 ease-in-out motion-reduce:transition-none ${side === 'left' ? 'justify-end' : 'justify-start'}`}
      style={{ width: open ? 419 : 0 }}
      inert={!open}
      aria-hidden={!open}
    >
      {children}
    </div>
  )
}
