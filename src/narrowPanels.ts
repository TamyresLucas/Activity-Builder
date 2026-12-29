import { useSyncExternalStore } from 'react'

/** The left rail's width, px. */
const RAIL = 64
/** A side panel's width, px (PANEL_WIDTH in SlidePanel.tsx). */
export const SIDE_PANEL = 419
/** The least the study keeps between the panels, px; with less, the right column opens as a drawer over it. */
export const MIN_STUDY = 285
/** Below this window width the left panel doesn't fit beside the study either: both sides are drawers that fill the window, one at a time. */
const FULL_WIDTH_BELOW = RAIL + SIDE_PANEL + MIN_STUDY

export interface PanelLayout {
  /** The right column doesn't fit beside the study: it opens as a drawer over it. */
  drawer: boolean
  /** Both panels are drawers, each covering the study; the page starts with only the study. */
  fullWidth: boolean
}

/** How the right column is shown, from the window's width and the width the left panel takes (0 when hidden). */
export function panelLayout(windowWidth: number, leftWidth: number): PanelLayout {
  const study = windowWidth - RAIL - leftWidth
  const drawer = study - SIDE_PANEL < MIN_STUDY
  return { drawer, fullWidth: drawer && windowWidth < FULL_WIDTH_BELOW }
}

/** The widest the chat can be in this window with the study still keeping MIN_STUDY, up to `max`. */
export const widestChat = (windowWidth: number, max: number) => Math.max(SIDE_PANEL, Math.min(max, windowWidth - RAIL - MIN_STUDY))

/** A double-click on the chat's edge: back to its default width when it is wider, else the widest this window allows. */
export const doubleClickWidth = (width: number, widest: number) => (width > SIDE_PANEL ? SIDE_PANEL : widest)

const subscribe = (onChange: () => void) => {
  window.addEventListener('resize', onChange)
  return () => window.removeEventListener('resize', onChange)
}

/** A phone (Tailwind's max-md): the builder shows one view at a time. */
export const isPhone = (windowWidth: number) => windowWidth < FULL_WIDTH_BELOW

export const useWindowWidth = () => useSyncExternalStore(subscribe, () => window.innerWidth)
