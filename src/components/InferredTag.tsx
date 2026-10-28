import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AskAiInput, Badge, Button } from '@discuss-ds/ui'
import { ThumbsDown, ThumbsUp } from '@phosphor-icons/react'

interface Props {
  /** A thumbs up confirms what the AI inferred (the tag goes). */
  onConfirm?: () => void
  /** A thumbs down opens a box for what the researcher wants instead; sending it calls this (and the tag goes). */
  onReject?: (wanted: string) => void
  /** Content the AI improved in Auto mode: clicking the tag opens a card with what the researcher wrote and why it changed, with a button to put it back. */
  improved?: { label?: string; original: string; reason: string }[]
  onRevert?: () => void
}

/** Marks a setting the AI chose from its own understanding rather than because the researcher asked for it, with a thumbs up and down. */
export function InferredTag({ onConfirm, onReject, improved, onRevert }: Props) {
  const [open, setOpen] = useState(false)
  const [card, setCard] = useState(false)
  const cardBox = useRef<HTMLSpanElement>(null)
  const cardPopup = useRef<HTMLDivElement>(null)
  // The card opens when the pointer is over the tag, stays while it is over the tag or the card, and closes a moment after it leaves both (like a highlighted text's card); a click or the keyboard opens it too.
  const closeTimer = useRef<number>(undefined)
  const showCard = () => {
    window.clearTimeout(closeTimer.current)
    setCard(true)
  }
  const hideCard = () => {
    window.clearTimeout(closeTimer.current)
    closeTimer.current = window.setTimeout(() => setCard(false), 250)
  }
  useEffect(() => () => window.clearTimeout(closeTimer.current), [])
  // The card is drawn over the page (a card on the canvas clips what is inside it), at the tag.
  const [at, setAt] = useState<{ left: number; top: number }>()
  useLayoutEffect(() => {
    if (!card || !cardBox.current) return
    const r = cardBox.current.getBoundingClientRect()
    setAt({ left: Math.max(8, Math.min(r.left, window.innerWidth - 296)), top: r.bottom + 4 })
  }, [card])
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
  return (
    <span ref={cardBox} className="relative inline-flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
      {improved?.length ? (
        // The tag itself opens what the AI changed: the original, why, and a way back (the same white card a highlighted text opens).
        <button type="button" aria-expanded={card} aria-label="Inferred: see what the AI improved" className="cursor-pointer rounded-full focus-visible:outline-2" onMouseEnter={showCard} onMouseLeave={hideCard} onFocus={showCard} onClick={showCard}>
          <Badge type="secondary">Inferred</Badge>
        </button>
      ) : (
        <Badge type="secondary">Inferred</Badge>
      )}
      {onConfirm && (
        <Button type="button" variant="ghost" size="icon-sm" className="size-6" aria-label="Good choice: keep it and stop marking it Inferred" onClick={onConfirm}>
          <ThumbsUp size={14} aria-hidden />
        </Button>
      )}
      {onReject && (
        <Button type="button" variant="ghost" size="icon-sm" className="size-6" aria-label="Wrong choice: say what you want instead" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
          <ThumbsDown size={14} weight={open ? 'fill' : 'regular'} aria-hidden />
        </Button>
      )}
      {card && improved?.length && at
        ? createPortal(
        <div ref={cardPopup} role="dialog" aria-label="What the AI improved" style={{ left: at.left, top: at.top }} className="fixed z-50" onClick={(e) => e.stopPropagation()} onMouseEnter={showCard} onMouseLeave={hideCard}>
          <div className="flex w-72 flex-col gap-3 rounded-md border border-border bg-surface p-4 text-left shadow-md">
            {improved.map((i) => (
              <div key={i.label ?? 'one'} className="flex flex-col gap-1">
                {/* What the researcher wrote is struck through in red; a label is only there to tell two fields apart. */}
                {improved.length > 1 && i.label && <p className="text-ui-label text-surface-foreground first-letter:uppercase">{i.label}</p>}
                <p className="min-w-0 break-words whitespace-pre-line text-body-small text-destructive line-through">{i.original}</p>
                <p className="min-w-0 break-words text-body-small text-surface-foreground">{i.reason}</p>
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
                Revert to original
              </Button>
            </div>
          </div>
        </div>,
        document.body,
      )
        : null}
      {open && (
        // What is written here is sent to the AI chat on the researcher's behalf (the design system's Ask AI input; its send button is round in the design, so it is rounded here until the design system does it).
        <div ref={box} role="dialog" aria-label="What do you want instead?" style={{ left: shift }} className="absolute top-full z-20 mt-2 w-84.5 [&_button]:rounded-full">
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
      )}
    </span>
  )
}
