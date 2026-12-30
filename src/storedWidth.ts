import { useState } from 'react'

/** A panel's width as this viewer dragged it, kept in the browser. `ignore` is a saved width nobody chose (an old default). */
export function useStoredWidth(key: string, { initial, min, max, ignore }: { initial: number; min: number; max: number; ignore?: number }) {
  const [width, setWidth] = useState(() => {
    try {
      const saved = Number(localStorage.getItem(key))
      return saved >= min && saved <= max && saved !== ignore ? saved : initial
    } catch {
      return initial
    }
  })
  const change = (next: number) => {
    setWidth(next)
    try {
      localStorage.setItem(key, String(next))
    } catch {
      // The width is only a convenience.
    }
  }
  return [width, change] as const
}
