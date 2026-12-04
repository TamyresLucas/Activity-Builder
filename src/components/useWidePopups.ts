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
    // A highlight's card opens when the pointer is over the highlight (the design system opens it on a click), stays while the pointer is over the highlight or the card, and closes shortly after it
    // leaves both. Hovering does not select the card; a click on the highlight does (and never closes the card that the hover opened).
    let closeTimer: number | undefined
    let hoverOpening = false
    const expanded = () => document.querySelector<HTMLElement>('[data-mark][aria-expanded="true"]')
    const escape = () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    const cancelClose = () => window.clearTimeout(closeTimer)
    const onOver = (e: MouseEvent) => {
      const target = e.target instanceof Element ? e.target : null
      if (!target) return
      if (target.closest('[role="dialog"]')) return cancelClose()
      const mark = target.closest<HTMLElement>('[data-mark]')
      if (!mark) return
      cancelClose()
      const open = expanded()
      if (open === mark) return
      if (open) escape()
      requestAnimationFrame(() => {
        if (!mark.isConnected || expanded() === mark) return
        hoverOpening = true
        mark.click()
        hoverOpening = false
      })
    }
    const onOut = (e: MouseEvent) => {
      const target = e.target instanceof Element ? e.target : null
      if (!target || !(target.closest('[role="dialog"]') || target.closest('[data-mark]'))) return
      const to = e.relatedTarget instanceof Element ? e.relatedTarget : null
      if (to && (to.closest('[role="dialog"]') || to.closest('[data-mark]'))) return
      cancelClose()
      closeTimer = window.setTimeout(() => expanded() && escape(), 250)
    }
    // Clicking a highlight also selects the card it is on (the question, or the welcome or goodbye message), as a click anywhere else on the card does.
    const selectCard = (e: MouseEvent) => {
      if (hoverOpening) return
      const mark = e.target instanceof Element ? e.target.closest<HTMLElement>('[data-mark]') : null
      const card = mark?.closest<HTMLElement>('.rounded-xl.border')
      if (!mark || !card) return
      // The card is already open from the hover: the click must not toggle it shut.
      if (mark.getAttribute('aria-expanded') === 'true') {
        e.stopPropagation()
        e.preventDefault()
      }
      // A text card (research goal, background context …) has nothing to select, and a click on it starts the edit: there the mark's card opens alone (Tamy, 2026-12-04).
      if (!card.hasAttribute('data-text-card')) card.click()
    }
    document.addEventListener('pointerdown', closeOnOutside, true)
    document.addEventListener('click', selectCard, true)
    document.addEventListener('mouseover', onOver)
    document.addEventListener('mouseout', onOut)
    return () => {
      cancelClose()
      document.removeEventListener('mouseover', onOver)
      document.removeEventListener('mouseout', onOut)
      document.removeEventListener('click', selectCard, true)
      observer.disconnect()
      document.removeEventListener('pointerdown', closeOnOutside, true)
    }
  }, [])
}
