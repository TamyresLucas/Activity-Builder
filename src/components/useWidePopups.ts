import { useEffect } from 'react'

/** A mark's card with more text than this (its message and suggestions together) is made as wide as the card of the text it is on; a short one keeps the design system's width. */
export const WIDE_POPUP_FROM = 280

/**
 * The card the design system opens on a marked text is a fixed 18rem wide, which squeezes a long note and its rewrite into a tall column. The design system has no width option for
 * it, so when one opens with long text this gives it the width of the question or message card the marked text is in (it stays as wide as that card, never wider).
 */
export function useWidePopups() {
  useEffect(() => {
    const widen = (dialog: HTMLElement) => {
      if ((dialog.innerText ?? '').length <= WIDE_POPUP_FROM) return
      const trigger = document.querySelector<HTMLElement>('[data-mark][aria-expanded="true"]')
      const card = trigger?.closest<HTMLElement>('.rounded-xl.border')
      if (!card) return
      dialog.style.width = `${Math.round(card.getBoundingClientRect().width)}px`
      dialog.style.maxWidth = '100%'
    }
    const observer = new MutationObserver((records) => {
      for (const record of records)
        for (const node of record.addedNodes) {
          if (!(node instanceof HTMLElement)) continue
          const wrapper = node.matches('[data-radix-popper-content-wrapper]') ? node : node.querySelector<HTMLElement>('[data-radix-popper-content-wrapper]')
          const dialog = wrapper?.querySelector<HTMLElement>('[role="dialog"]')
          // The trigger's aria-expanded is set as the card opens: look once it has settled.
          if (dialog) requestAnimationFrame(() => widen(dialog))
        }
    })
    observer.observe(document.body, { childList: true, subtree: true })
    // A card on a marked text closes when anything outside it is clicked (another card, a field, the page). The cards of the app stop the click before the design system's own outside-click check, so it is caught here, first.
    const closeOnOutside = (e: PointerEvent) => {
      const target = e.target
      if (!(target instanceof Element) || !document.querySelector('[data-mark][aria-expanded="true"]')) return
      if (target.closest('[role="dialog"], [data-mark]')) return
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    }
    // Clicking a highlight also selects the card it is on (the question, or the welcome or goodbye message), as a click anywhere else on the card does.
    const selectCard = (e: MouseEvent) => {
      const mark = e.target instanceof Element ? e.target.closest<HTMLElement>('[data-mark]') : null
      const card = mark?.closest<HTMLElement>('.rounded-xl.border')
      if (card && mark?.getAttribute('aria-expanded') !== 'true') card.click()
    }
    document.addEventListener('pointerdown', closeOnOutside, true)
    document.addEventListener('click', selectCard, true)
    return () => {
      document.removeEventListener('click', selectCard, true)
      observer.disconnect()
      document.removeEventListener('pointerdown', closeOnOutside, true)
    }
  }, [])
}
