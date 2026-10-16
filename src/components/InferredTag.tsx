import { useLayoutEffect, useRef, useState } from 'react'
import { AskAiInput, Badge, Button } from '@discuss-ds/ui'
import { ThumbsDown, ThumbsUp } from '@phosphor-icons/react'

interface Props {
  /** A thumbs up confirms what the AI inferred (the tag goes). */
  onConfirm?: () => void
  /** A thumbs down opens a box for what the researcher wants instead; sending it calls this (and the tag goes). */
  onReject?: (wanted: string) => void
}

/** Marks a setting the AI chose from its own understanding rather than because the researcher asked for it, with a thumbs up and down. */
export function InferredTag({ onConfirm, onReject }: Props) {
  const [open, setOpen] = useState(false)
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
    <span className="relative inline-flex items-center gap-1">
      <Badge type="secondary">Inferred</Badge>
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
