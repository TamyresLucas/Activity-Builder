import { useSyncExternalStore } from 'react'

export type Theme = 'light' | 'dark'

const KEY = 'activity-builder:theme'
const listeners = new Set<() => void>()

/** This viewer's saved theme; light until they pick one. */
const saved = (): Theme => {
  try {
    return localStorage.getItem(KEY) === 'dark' ? 'dark' : 'light'
  } catch {
    return 'light'
  }
}

let theme = saved()

/** Puts the theme on the page: the design system's colours follow `data-theme`. Called before the first render, so a dark page doesn't open light. */
export const applyTheme = () => {
  document.documentElement.dataset.theme = theme
}

/** Switches the whole app and keeps the choice for this viewer. */
export const setTheme = (next: Theme) => {
  theme = next
  try {
    localStorage.setItem(KEY, next)
  } catch {
    // Storage is off: the choice lasts until the page is reloaded.
  }
  applyTheme()
  listeners.forEach((listener) => listener())
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

export const useTheme = () => useSyncExternalStore(subscribe, () => theme)
