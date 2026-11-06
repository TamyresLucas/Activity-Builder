import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Button, Tag } from '@discuss-ds/ui'
import { useQuality } from '../quality/QualityContext'
import type { Finding } from '../quality/types'

/**
 * The red "N errors" badge on a question card (errors only; Tamy, 2026-11-06). Hovering or focusing it opens a white card with the errors in a line each, Fix (the same fix as the note's button
 * in Optimize) and Learn more (what a click on the badge does: opens the first note in Optimize). The card is drawn over the page at a fixed position so the canvas never cuts it off.
 */
export function ErrorBadge({ errors, number, target }: { errors: Finding[]; number: number; target: string }) {
  const quality = useQuality()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const box = useRef<HTMLSpanElement>(null)
  const popup = useRef<HTMLDivElement>(null)
  const closing = useRef<number>(undefined)
  const [place, setPlace] = useState<{ top: number; left: number } | null>(null)
  useLayoutEffect(() => {
    if (!open || !box.current) return setPlace(null)
    const r = box.current.getBoundingClientRect()
    setPlace({ top: r.bottom + 6, left: Math.max(8, Math.min(r.left, window.innerWidth - 296)) })
  }, [open])
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open])
  const show = () => {
    window.clearTimeout(closing.current)
    setOpen(true)
  }
  const hide = () => {
    window.clearTimeout(closing.current)
    closing.current = window.setTimeout(() => setOpen(false), 150)
  }
  // One error: plain text and no Learn more, the card already says all there is (Tamy, 2026-11-06). A blank question's only button is Remove.
  const single = errors.length === 1
  const onlyBlank = errors.length === 1 && errors[0].rule === 'ERR-2'
  const word = errors.length === 1 ? 'error' : 'errors'
  const learnMore = () => {
    setOpen(false)
    quality.showNotes(target)
  }
  return (
    <span ref={box} className="inline-flex" onMouseEnter={show} onMouseLeave={hide} onFocus={show} onBlur={hide}>
      <button type="button" aria-label={`${errors.length} ${word} on question ${number}`} className="cursor-pointer rounded-sm" onClick={learnMore}>
        <Tag variant="destructive">
          {errors.length} {word}
        </Tag>
      </button>
      {open &&
        place &&
        createPortal(
          <div ref={popup} role="dialog" aria-label={`Errors on question ${number}`} className="fixed z-50" style={{ top: place.top, left: place.left }} onMouseEnter={show} onMouseLeave={hide}>
            <div className="flex w-72 flex-col gap-3 rounded-md border border-border bg-surface p-4 text-left shadow-md">
              {single ? (
                <p className="text-body-small text-surface-foreground">{errors[0].summary}</p>
              ) : (
                <ul className="flex list-disc flex-col gap-1 pl-4 text-body-small text-surface-foreground">
                  {errors.slice(0, 4).map((f) => (
                    <li key={f.key}>{f.summary}</li>
                  ))}
                  {errors.length > 4 && <li>and {errors.length - 4} more</li>}
                </ul>
              )}
              <div className="flex items-center justify-end gap-2">
                {!single && (
                  <Button size="sm" variant="outline" onClick={learnMore}>
                    Learn more
                  </Button>
                )}
                <Button
                  size="sm"
                  disabled={busy || quality.readOnly}
                  aria-busy={busy}
                  onClick={() => {
                    setBusy(true)
                    void quality.fix(errors).finally(() => {
                      setBusy(false)
                      setOpen(false)
                    })
                  }}
                >
                  {onlyBlank ? (busy ? 'Removing…' : 'Remove') : busy ? 'Fixing…' : 'Fix'}
                </Button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </span>
  )
}
