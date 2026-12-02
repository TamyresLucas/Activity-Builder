import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Button, Input } from '@discuss-ds/ui'
import { ArrowUp } from '@phosphor-icons/react'

/**
 * A one-line "Add a comment" box beside what it is about: an item's Ask AI button, or text the researcher selected, as Claude's comment box on a selection (Tamy, 2026-12-02). Sending it,
 * with or without a comment, attaches the item to the chat box as a quote (`QuoteChip`); Escape or a click outside closes it without attaching. Fixed to the viewport under its anchor.
 * A local component until the design system's SelectionComment is released (`/ds-change`).
 */
export function CommentBox({ anchor, about, onSubmit, onClose }: { anchor: DOMRect; about: string; onSubmit: (comment: string) => void; onClose: () => void }) {
  const [comment, setComment] = useState('')
  const box = useRef<HTMLFormElement>(null)
  useEffect(() => {
    const outside = (e: PointerEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) onClose()
    }
    const escape = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    // A tick later, so the click that opened it doesn't close it.
    const t = window.setTimeout(() => document.addEventListener('pointerdown', outside), 0)
    document.addEventListener('keydown', escape)
    return () => {
      window.clearTimeout(t)
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [onClose])
  const width = 320
  const left = Math.max(8, Math.min(window.innerWidth - width - 8, anchor.left))
  const below = anchor.bottom + 8 + 56 < window.innerHeight
  const style = { left, width, ...(below ? { top: anchor.bottom + 8 } : { bottom: window.innerHeight - anchor.top + 8 }) }
  return createPortal(
    <form
      ref={box}
      role="dialog"
      aria-label={`Comment on ${about}`}
      className="fixed z-50 flex items-center gap-2 rounded-full border border-border bg-surface p-2 shadow-lg"
      style={style}
      onSubmit={(e) => {
        e.preventDefault()
        onSubmit(comment.trim())
      }}
    >
      <Input autoFocus aria-label={`Comment on ${about}`} placeholder="Add a comment" value={comment} onChange={(e) => setComment(e.target.value)} className="min-w-0 flex-1 rounded-full" />
      {/* As tall as the 40px input beside it, round, and the field a pill (Tamy, 2026-12-02). */}
      <Button type="submit" size="icon-sm" className="size-10 rounded-full" aria-label="Attach to the chat">
        <ArrowUp size={16} aria-hidden />
      </Button>
    </form>,
    document.body,
  )
}
