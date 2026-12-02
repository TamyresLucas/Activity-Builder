import { useCallback, useEffect, useState, type RefObject } from 'react'

/**
 * Whether an element is at least partly visible inside a scrolling container: returns a callback ref for the element, the element itself (to scroll to) and whether it shows. True while
 * the element is missing, so a pointer to it ("Needs your input") shows only when there is something out of view to go back to.
 */
export function useInView<T extends HTMLElement>(root: RefObject<HTMLElement | null>): { ref: (el: T | null) => void; el: T | null; inView: boolean } {
  const [el, setEl] = useState<T | null>(null)
  const [inView, setInView] = useState(true)
  const ref = useCallback((node: T | null) => setEl(node), [])
  useEffect(() => {
    if (!el || !root.current || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), { root: root.current, threshold: 0.1 })
    observer.observe(el)
    return () => observer.disconnect()
  }, [el, root])
  return { ref, el, inView: !el || inView }
}
