import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { AskAiInput, Badge, Button, DiffText } from '@discuss-ds/ui'
import { ArrowCounterClockwise, ThumbsDown, ThumbsUp } from '@phosphor-icons/react'

interface Props {
  /** A thumbs up confirms what the AI inferred (the tag goes). */
  onConfirm?: () => void
  /** A thumbs down opens a box for what the researcher wants instead; sending it calls this (and the tag goes). */
  onReject?: (wanted: string) => void
  /** A thumbs down that needs no words (the choice is made elsewhere, for example from a list): it calls this instead of opening the box. */
  onRejectNow?: () => void
  /** Content the AI improved in Auto mode: clicking the tag opens a card with what the researcher wrote and why it changed, with a button to put it back. */
  improved?: { label?: string; original: string; improved: string; reason: string }[]
  onRevert?: () => void
}

type Place = { left: number; top?: number; bottom?: number }

/**
 * Where a card drawn over the page goes: under the element, kept inside the window, and following the element when the page (or any panel in it) scrolls, so it stays where it was opened instead of
 * sticking to the screen.
 */
function useAnchored(anchor: React.RefObject<HTMLElement | null>, active: boolean, width: number, gap: number) {
  const [at, setAt] = useState<Place>()
  useLayoutEffect(() => {
    if (!active) return
    const place = () => {
      if (!anchor.current) return
      const r = anchor.current.getBoundingClientRect()
      const left = Math.max(8, Math.min(r.left, window.innerWidth - width))
      // At the bottom of a card low on the screen there is more room above it.
      setAt(r.bottom > window.innerHeight * 0.6 ? { left, bottom: window.innerHeight - r.top + gap } : { left, top: r.bottom + gap })
    }
    place()
    // Scrolling does not bubble: the capture phase hears every panel that scrolls.
    window.addEventListener('scroll', place, true)
    window.addEventListener('resize', place)
    return () => {
      window.removeEventListener('scroll', place, true)
      window.removeEventListener('resize', place)
    }
  }, [anchor, active, width, gap])
  return active ? at : undefined
}

/** The bottom of a card, where its Inferred tag sits (Tamy, 2026-12-31; it was beside the title). The box for what they want instead opens above the tag there, as the card ends under it. */
export function InferredRow({ children }: { children: ReactNode }) {
  return (
    <div data-inferred-row="" className="flex flex-wrap items-center gap-2">
      {children}
    </div>
  )
}

/**
 * Marks a setting the AI chose from its own understanding rather than because the researcher asked for it, with a thumbs up and down, always both (Tamy, 2026-12-01). A screen that
 * gives no handler for one still shows it: that thumb takes the tag away there, as a thumb up or a thumbs down that needs no words would.
 */
export function InferredTag({ onConfirm, onReject, onRejectNow, improved, onRevert }: Props) {
  const [dismissed, setDismissed] = useState(false)
  const [open, setOpen] = useState(false)
  const [card, setCard] = useState(false)
  const cardBox = useRef<HTMLSpanElement>(null)
  const cardPopup = useRef<HTMLDivElement>(null)
  // The card opens when the pointer is over the tag, stays while it is over the tag or the card, and closes a moment after it leaves both (like a highlighted text's card); a click or the keyboard opens it too.
  const closeTimer = useRef<number>(undefined)
  const showCard = () => {
    window.clearTimeout(closeTimer.current)
    // The box for what they want instead is open under the tag: the card stays out of its way.
    if (!open) setCard(true)
  }
  const hideCard = () => {
    window.clearTimeout(closeTimer.current)
    closeTimer.current = window.setTimeout(() => setCard(false), 250)
  }
  useEffect(() => () => window.clearTimeout(closeTimer.current), [])
  // The card is drawn over the page (a card on the canvas clips what is inside it), at the tag.
  const at = useAnchored(cardBox, card, 296, 4)
  useEffect(() => {
    if (!card) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setCard(false)
    const onDown = (e: PointerEvent) => !cardBox.current?.contains(e.target as Node) && !cardPopup.current?.contains(e.target as Node) && setCard(false)
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onDown)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onDown)
    }
  }, [card])
  const [wanted, setWanted] = useState('')
  // On a card of the canvas (which clips what is inside it) the box is drawn over the page, at the tag.
  const floating = !!improved?.length
  const boxAt = useAnchored(cardBox, open && floating, 356, 8)
  // The box opens under the tag, shifted left when it would run past the edge of its panel (the settings drawer is at the right edge).
  const box = useRef<HTMLDivElement>(null)
  const [shift, setShift] = useState(0)
  useLayoutEffect(() => {
    if (!open || !box.current) return
    const el = box.current
    // The panel is still settling when the box opens (its width animates), so it is measured again once it has.
    const fit = () => {
      const right = el.getBoundingClientRect().right
      // Kept inside the drawer or panel the tag is in (or the window), so it never makes it scroll sideways.
      const limit = Math.min(el.closest('aside')?.getBoundingClientRect().right ?? Infinity, window.innerWidth)
      setShift((current) => current + Math.min(0, limit - 28 - right))
    }
    const frame = requestAnimationFrame(fit)
    const later = window.setTimeout(fit, 150)
    return () => {
      cancelAnimationFrame(frame)
      window.clearTimeout(later)
    }
  }, [open])
  const send = () => {
    if (!wanted.trim()) return
    onReject?.(wanted.trim())
    setOpen(false)
    setWanted('')
  }
  // What is written here is sent to the AI chat on the researcher's behalf (the design system's Ask AI input; its send button is round in the design, so it is rounded here until the design system does it).
  const askBox = (fixed: Place | undefined) => (
    <div ref={box} role="dialog" aria-label="What do you want instead?" style={fixed ?? { left: shift }} className={`${fixed ? 'fixed z-50' : 'absolute top-full z-20 mt-2 in-data-inferred-row:top-auto in-data-inferred-row:bottom-full in-data-inferred-row:mt-0 in-data-inferred-row:mb-2'} w-84.5 max-w-[calc(100vw-2rem)] [&_button]:rounded-full`} onClick={(e) => e.stopPropagation()}>
      <AskAiInput
        autoFocus
        aria-label="What do you want instead?"
        sendLabel="Ask AI"
        value={wanted}
        onValueChange={setWanted}
        onSubmit={send}
        onKeyDown={(e) => {
          if (e.key === 'Escape') setOpen(false)
        }}
      />
    </div>
  )
  if (dismissed) return null
  const confirm = onConfirm ?? (() => setDismissed(true))
  const rejectNow = onRejectNow ?? (onReject ? undefined : () => setDismissed(true))
  return (
    <span ref={cardBox} className="relative inline-flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
      {improved?.length ? (
        // The tag itself opens what the AI changed: the original, why, and a way back (the same white card a highlighted text opens).
        <button type="button" aria-expanded={card} aria-label="Inferred: see what the AI improved" className="group/tag cursor-pointer rounded-full focus-visible:outline-2" onMouseEnter={showCard} onMouseLeave={hideCard} onFocus={showCard} onClick={showCard}>
          {/* The badge takes the design system's hover colours while the pointer is over it and while its card is open. */}
          <Badge type="secondary" className="group-hover/tag:bg-accent-soft group-hover/tag:bg-none group-hover/tag:text-accent-soft-foreground group-aria-expanded/tag:bg-accent-soft group-aria-expanded/tag:bg-none group-aria-expanded/tag:text-accent-soft-foreground">
            Inferred
          </Badge>
        </button>
      ) : (
        <Badge type="secondary">Inferred</Badge>
      )}
      <Button type="button" variant="ghost" size="icon-sm" className="size-6" aria-label="Good choice: keep it and stop marking it Inferred" onClick={confirm}>
        <ThumbsUp size={14} aria-hidden />
      </Button>
      {rejectNow && (
        <Button type="button" variant="ghost" size="icon-sm" className="size-6" aria-label="Wrong choice: choose another" onClick={rejectNow}>
          <ThumbsDown size={14} aria-hidden />
        </Button>
      )}
      {onReject && !rejectNow && (
        <Button type="button" variant="ghost" size="icon-sm" className="size-6" aria-label="Wrong choice: say what you want instead" aria-expanded={open} onClick={() => {
            setCard(false)
            setOpen((v) => !v)
          }}>
          <ThumbsDown size={14} weight={open ? 'fill' : 'regular'} aria-hidden />
        </Button>
      )}
      {card && improved?.length && at
        ? createPortal(
        <div ref={cardPopup} role="dialog" aria-label="What the AI improved" style={at} className="fixed z-50" onClick={(e) => e.stopPropagation()} onMouseEnter={showCard} onMouseLeave={hideCard}>
          <div className="flex w-72 flex-col gap-3 rounded-md border border-border bg-surface p-4 text-left shadow-md">
            {improved.map((i) => (
              <div key={i.label ?? 'one'} className="flex flex-col gap-1">
                {/* What the researcher wrote is struck through in red; a label is only there to tell two fields apart. */}
                {improved.length > 1 && i.label && <p className="text-ui-label text-surface-foreground first-letter:uppercase">{i.label}</p>}
                {/* The same look as a highlighted text's card: what the researcher wrote struck through in red, what the AI wrote in orchid. */}
                <DiffText mode="whole" className="text-body-base" before={i.original} after={i.improved} />
                <p className="min-w-0 break-words text-body-small text-secondary-muted-foreground">{i.reason}</p>
              </div>
            ))}
            <div className="flex items-center justify-end">
              <Button
                size="sm"
                onClick={() => {
                  onRevert?.()
                  setCard(false)
                }}
              >
                <ArrowCounterClockwise size={16} aria-hidden />
                Revert to original
              </Button>
            </div>
          </div>
        </div>,
        document.body,
      )
        : null}
      {open && (floating ? boxAt && createPortal(askBox(boxAt), document.body) : askBox(undefined))}
    </span>
  )
}
