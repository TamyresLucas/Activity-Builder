import { useEffect } from 'react'

/** The room left under the field, and over one too tall to fit, px. */
const ROOM = 24
const TEXT_FIELD = 'textarea, [contenteditable="true"], input:not([type="checkbox"], [type="radio"], [type="file"], [type="range"], [type="button"])'

const scrollerOf = (el: Element) => {
  let box = el.parentElement
  while (box && !(/auto|scroll/.test(getComputedStyle(box).overflowY) && box.clientHeight > 0)) box = box.parentElement
  return box
}

/** How far to scroll so a field shows between `top` and `bottom`, px: its end when it fits, else its start. 0 when it already shows. */
export function scrollToShow(field: { top: number; bottom: number }, top: number, bottom: number): number {
  if (field.bottom - field.top > bottom - top - 2 * ROOM) return field.top - top - ROOM
  if (field.bottom + ROOM > bottom) return field.bottom + ROOM - bottom
  if (field.top - ROOM < top) return field.top - ROOM - top
  return 0
}

/**
 * Tablets and phones (Tamy, 2026-12-31): scrolls what holds a text field being written in, so neither the on-screen keyboard nor the Ask AI box covers it. The keyboard doesn't make the page
 * shorter (iPhone, and Android since 2022), only the part of it that shows (`visualViewport`), so `--keyboard` gives the scrollers the room to bring their last field up too.
 */
export function useFieldAboveKeyboard(on: boolean) {
  useEffect(() => {
    const view = window.visualViewport
    if (!on || !view) return
    const root = document.documentElement
    let timer = 0
    const keep = () => {
      const active = document.activeElement
      const field = active?.matches(TEXT_FIELD) ? active : null
      // Pinched in, the visible part is smaller for another reason.
      const covered = field && view.scale < 1.05 ? Math.max(0, window.innerHeight - view.height) : 0
      root.style.setProperty('--keyboard', `${Math.round(covered)}px`)
      const box = field && scrollerOf(field)
      if (!field || !box || view.scale >= 1.05) return
      const area = box.getBoundingClientRect()
      const askAi = document.querySelector('.phone-ask-ai form')
      const askAiTop = askAi && !askAi.contains(field) ? askAi.getBoundingClientRect().top : Infinity
      const by = scrollToShow(field.getBoundingClientRect(), Math.max(area.top, view.offsetTop), Math.min(area.bottom, view.offsetTop + view.height, askAiTop))
      if (by) box.scrollBy({ top: by, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
    }
    // Once the keyboard has stopped moving.
    const soon = () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(keep, 120)
    }
    view.addEventListener('resize', soon)
    document.addEventListener('focusin', soon)
    document.addEventListener('focusout', soon)
    // A field that grows as it is written in.
    document.addEventListener('input', soon)
    return () => {
      window.clearTimeout(timer)
      view.removeEventListener('resize', soon)
      document.removeEventListener('focusin', soon)
      document.removeEventListener('focusout', soon)
      document.removeEventListener('input', soon)
      root.style.removeProperty('--keyboard')
    }
  }, [on])
}
