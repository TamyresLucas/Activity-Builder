import { useSyncExternalStore } from 'react'

/** The left rail's width, px. */
const RAIL = 64
/** A side panel's default width, px, left and right (Tamy, 2026-12-29: narrower, it was 419, so the study has more room). */
export const SIDE_PANEL = 328
/** How far the side panels can be dragged, px (Tamy, 2026-12-30: "allow me to resize the width … but having a minimum width"). The right one's least is its default: its tabs need it. */
export const MIN_OUTLINE = 264
export const MIN_RIGHT_PANEL = SIDE_PANEL
export const MAX_SIDE_PANEL = 560
/** How far past its least width a panel's edge is dragged before it collapses, px, so stopping at the least doesn't close it by accident (Tamy, 2026-12-30). */
export const COLLAPSE_PAST = 40
/** The least the study keeps between the panels, px; with less, the right column opens as a drawer over it. Its cards don't shrink to it: they keep MIN_CARD and the study scrolls sideways. */
export const MIN_STUDY = 285
/** Below this window width (Tailwind's max-md, a phone) both sides are drawers that fill the window, one at a time. */
const FULL_WIDTH_BELOW = 768
/** A card's least width beside the panels, px (Tamy, 2026-12-29). With less room the study scrolls sideways, so it never gets narrower; a phone's cards fit its screen instead. */
export const MIN_CARD = 440
/** The room right of a card for its buttons (`mr-10`) and the study's padding (`px-8`), px. */
const CARD_GUTTER = 40
const STUDY_PADDING = 64
/** The study's least width with its cards at MIN_CARD, px. */
export const MIN_STUDY_CONTENT = MIN_CARD + CARD_GUTTER + STUDY_PADDING

export interface PanelLayout {
  /** The right column doesn't fit beside the study: it opens as a drawer over it. */
  drawer: boolean
  /** Both panels are drawers, each covering the study; the page starts with only the study. */
  fullWidth: boolean
}

/** How the right column is shown, from the window's width and the least width the left panel takes (0 when hidden). */
export function panelLayout(windowWidth: number, leftWidth: number): PanelLayout {
  const study = windowWidth - RAIL - leftWidth
  const fullWidth = isPhone(windowWidth)
  return { drawer: fullWidth || study - SIDE_PANEL < MIN_STUDY, fullWidth }
}

/**
 * The Outline's and the right column's widths in this window, from the ones the researcher dragged them to: both give way (the Outline first) before the study gets less than MIN_STUDY, and
 * each one's most is what the other leaves. `left` is what is in the left panel (null when hidden); the chat has its own width and limits.
 */
export function panelWidths(windowWidth: number, { left, outline, right, rightShown }: { left: 'outline' | { chat: number } | null; outline: number; right: number; rightShown: boolean }) {
  const room = windowWidth - RAIL - MIN_STUDY
  const leftLeast = left === null ? 0 : left === 'outline' ? Math.min(outline, SIDE_PANEL) : left.chat
  const layout = panelLayout(windowWidth, leftLeast)
  const fit = (width: number, min: number, most: number) => Math.max(min, Math.min(width, MAX_SIDE_PANEL, most))
  // In a drawer the right column is over the study, so the left panel doesn't take from its room.
  const rightWidth = fit(right, MIN_RIGHT_PANEL, layout.drawer ? room : room - leftLeast)
  const maxOutline = fit(MAX_SIDE_PANEL, MIN_OUTLINE, room - (rightShown && !layout.drawer ? rightWidth : 0))
  const outlineWidth = Math.min(outline, maxOutline)
  const leftWidth = left === 'outline' ? outlineWidth : leftLeast
  return { layout, outline: outlineWidth, maxOutline, right: rightWidth, maxRight: fit(MAX_SIDE_PANEL, MIN_RIGHT_PANEL, layout.drawer ? room : room - leftWidth) }
}

/** The widest the chat can be in this window with the study still keeping MIN_STUDY, up to `max`. */
export const widestChat = (windowWidth: number, max: number) => Math.max(SIDE_PANEL, Math.min(max, windowWidth - RAIL - MIN_STUDY))

/** A double-click on a panel's edge: back to its default width when it has another, else the widest this window allows. */
export const doubleClickWidth = (width: number, widest: number) => (width !== SIDE_PANEL ? SIDE_PANEL : widest)

const subscribe = (onChange: () => void) => {
  window.addEventListener('resize', onChange)
  return () => window.removeEventListener('resize', onChange)
}

/** A phone (Tailwind's max-md): the builder shows one view at a time. */
export const isPhone = (windowWidth: number) => windowWidth < FULL_WIDTH_BELOW

export const useWindowWidth = () => useSyncExternalStore(subscribe, () => window.innerWidth)
