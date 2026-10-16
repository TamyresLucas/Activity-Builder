import { useLayoutEffect, useRef, useState } from 'react'
import { Badge, Button, Textarea } from '@discuss-ds/ui'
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
  // The box opens under the tag, shifted left when it would run past the edge of the window (the settings drawer is at the right edge).
  const box = useRef<HTMLDivElement>(null)
  const [shift, setShift] = useState(0)
  useLayoutEffect(() => {
    if (!open || !box.current) return
    const right = box.current.getBoundingClientRect().right - shift
    setShift(Math.min(0, window.innerWidth - 16 - right))
    // Measured once per opening.
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
        // The message bubble: what is written here is sent to the AI chat on the researcher's behalf.
        <div ref={box} role="dialog" aria-label="What do you want instead?" style={{ left: shift }} className="absolute top-full z-20 mt-2 flex w-72 flex-col gap-2 rounded-lg border border-border bg-surface p-3 shadow-lg">
          <Textarea
            autoFocus
            rows={3}
            aria-label="What do you want instead?"
            placeholder="Tell the AI what you want instead…"
            value={wanted}
            onChange={(e) => setWanted(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setOpen(false)
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                send()
              }
            }}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="button" size="sm" disabled={!wanted.trim()} onClick={send}>
              Ask AI
            </Button>
          </div>
        </div>
      )}
    </span>
  )
}
