import { useEffect, useRef, useState } from 'react'

/** The only line between columns: on the left of the row menu's column, while it covers other columns (Tamy, 2026-12-24). */
export const COVERING =
  '[&_tr>*:last-child:not(:first-child)]:before:absolute [&_tr>*:last-child:not(:first-child)]:before:inset-y-0 [&_tr>*:last-child:not(:first-child)]:before:left-0 [&_tr>*:last-child:not(:first-child)]:before:w-px [&_tr>*:last-child:not(:first-child)]:before:bg-border'

/** Whether the pinned last column covers others: the table scrolls sideways and isn't at its end. Pass what mounts another table, so that one is watched. */
export function useCovering(remounted?: unknown) {
  const viewport = useRef<HTMLDivElement>(null)
  const [covering, setCovering] = useState(false)
  useEffect(() => {
    const el = viewport.current
    if (!el) return
    const update = () => setCovering(el.scrollLeft + el.clientWidth < el.scrollWidth - 1)
    update()
    el.addEventListener('scroll', update, { passive: true })
    const observer = new ResizeObserver(update)
    observer.observe(el)
    const table = el.querySelector('table')
    if (table) observer.observe(table)
    return () => {
      el.removeEventListener('scroll', update)
      observer.disconnect()
    }
  }, [remounted])
  return { viewport, covering }
}
