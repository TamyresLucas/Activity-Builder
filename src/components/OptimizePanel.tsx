import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Button } from '@discuss-ds/ui'
import { Info, Sparkle, Warning } from '@phosphor-icons/react'
import { useQuality } from '../quality/QualityContext'
import { canApply, type OptimizeList, type OptimizeNote } from '../quality/optimize'
import { TextDiff } from './TextDiff'

/** The notes whose one recommendation is to combine questions (the same rules as on the cards). */
const COMBINE_RULES = new Set(['QLT-OBJCOMBINE', 'ERR-16', 'QLT-MERGE'])

/** What the card's main button says for a note, the same words as the note on the canvas card. */
function actionLabel(n: OptimizeNote, busy: boolean): string {
  if (n.kind === 'suggestion') return busy ? 'Applying…' : 'Apply'
  if (n.kind === 'typo') return 'Fix'
  const f = n.finding
  if (f.addQuestion) return busy ? 'Creating…' : 'Create'
  if (f.rule === 'ERR-7') return busy ? 'Adding…' : 'Add context'
  if (f.rule === 'ERR-2' || f.rule === 'QLT-5') return busy ? 'Removing…' : 'Remove'
  if (COMBINE_RULES.has(f.rule) || f.summary.startsWith('Combine Options')) return busy ? 'Combining…' : 'Combine'
  if (f.severity === 'blocking') return busy ? 'Fixing…' : 'Fix'
  return busy ? 'Applying…' : 'Apply'
}

type Tone = 'error' | 'warning' | 'advisory' | 'suggestion'
const toneOf = (n: OptimizeNote): Tone => (n.kind === 'suggestion' ? 'suggestion' : n.kind === 'typo' ? 'warning' : n.finding.severity === 'blocking' ? 'error' : n.finding.severity === 'warning' ? 'warning' : 'advisory')

/**
 * A note's icon and row colours, copied from the Outline's question rows (the design system's QuestionNavItem; Tamy, 2026-11-05): a Must fix gets its warning triangle in the destructive token and
 * the destructive hover; a warning or a typo the same triangle in the warning token; an advisory note an info mark in the muted token; a suggested improvement the AI sparkle in the accent token.
 */
function NoteIcon({ tone }: { tone: Tone }) {
  if (tone === 'suggestion') return <Sparkle size={16} aria-hidden className="text-accent-foreground" />
  if (tone === 'advisory') return <Info size={16} aria-hidden className="text-muted-foreground" />
  return <Warning size={16} aria-hidden className={tone === 'error' ? 'text-destructive-foreground' : 'text-warning-foreground'} />
}
const rowTone: Record<Tone, { hover: string; open: string }> = {
  error: { hover: 'hover:bg-destructive-soft focus-visible:border-destructive', open: 'border-destructive bg-destructive-soft' },
  warning: { hover: 'hover:bg-warning-soft focus-visible:border-input-accent', open: 'border-input-accent bg-warning-soft' },
  advisory: { hover: 'hover:bg-accent-soft focus-visible:border-input-accent', open: 'border-input-accent bg-accent-soft' },
  suggestion: { hover: 'hover:bg-accent-soft focus-visible:border-input-accent', open: 'border-input-accent bg-accent-soft' },
}

const CARD_WIDTH = 360
const GAP = 8

/**
 * The Optimize tab of the left bar (Tamy, 2026-11-05): every note on the study, one row each, Must fix first, then by question in study order. Clicking a row scrolls the canvas to what it is about
 * and opens a card beside the list: what the note says, the change it would make (struck before, bold after) and its buttons, the same actions as the note on the canvas card.
 */
export function OptimizePanel({
  list,
  label,
  onSelect,
  onApplySuggestion,
  onDismissSuggestion,
  onFixTypo,
  onDismissTypo,
}: {
  list: OptimizeList
  label: (target: string) => string
  onSelect: (target: string) => void
  onApplySuggestion: (id: string) => void
  onDismissSuggestion: (id: string) => void
  /** A typo note's correction, made in its text; or the word left as it is (not underlined again). */
  onFixTypo: (note: Extract<OptimizeNote, { kind: 'typo' }>) => void
  onDismissTypo: (note: Extract<OptimizeNote, { kind: 'typo' }>) => void
}) {
  const { readOnly, dismiss, fix } = useQuality()
  const [open, setOpen] = useState<{ id: string; left: number; top: number } | null>(null)
  const [busy, setBusy] = useState(false)
  const card = useRef<HTMLDivElement>(null)
  const note = open ? list.all.find((n) => n.id === open.id) : undefined

  // The card closes on a click outside it (or on another row, which opens its own) and on Escape.
  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      const el = e.target as HTMLElement
      if (card.current?.contains(el) || el.closest('[data-optimize-row]')) return
      setOpen(null)
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(null)
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  // A note that was applied or dismissed (or changed) is no longer in the list: its card is not drawn (`note` is undefined).

  const select = (n: OptimizeNote, row: HTMLElement) => {
    onSelect(n.target)
    const r = row.getBoundingClientRect()
    const left = Math.min(r.right + GAP, window.innerWidth - CARD_WIDTH - GAP)
    const top = Math.max(GAP, Math.min(r.top, window.innerHeight - 320))
    setOpen((o) => (o?.id === n.id ? null : { id: n.id, left, top }))
  }

  const apply = async (n: OptimizeNote) => {
    if (n.kind === 'suggestion') {
      onApplySuggestion(n.id)
      return setOpen(null)
    }
    if (n.kind === 'typo') {
      onFixTypo(n)
      return setOpen(null)
    }
    setBusy(true)
    try {
      await fix([n.finding])
    } finally {
      setBusy(false)
      setOpen(null)
    }
  }
  const drop = (n: OptimizeNote) => {
    if (n.kind === 'suggestion') onDismissSuggestion(n.id)
    else if (n.kind === 'typo') onDismissTypo(n)
    else dismiss(n.finding)
    setOpen(null)
  }

  const row = (n: OptimizeNote, where?: string) => (
    <li key={n.id}>
      <button
        type="button"
        data-optimize-row
        aria-expanded={open?.id === n.id}
        onClick={(e) => select(n, e.currentTarget)}
        className={`flex w-full items-start gap-2 rounded-sm border bg-surface p-2 text-left text-body-small text-surface-foreground transition-colors focus-visible:outline-none ${rowTone[toneOf(n)].hover} ${open?.id === n.id ? rowTone[toneOf(n)].open : 'border-border'}`}
      >
        <span aria-hidden className="flex size-4 shrink-0 items-center justify-center pt-0.5">
          <NoteIcon tone={toneOf(n)} />
        </span>
        <span className="min-w-0 flex-1 break-words">
          {where && <span className="text-secondary-muted-foreground">{where} · </span>}
          {n.title}
        </span>
      </button>
    </li>
  )

  if (!list.all.length)
    return <p className="px-1 text-sm text-muted-foreground">No notes. Run quality check on the Summary for the AI review.</p>

  return (
    <div className="flex min-h-0 flex-col gap-4 overflow-y-auto">
      {list.mustFix.length > 0 && (
        <section className="flex flex-col gap-2" aria-label="Must fix">
          <h3 className="text-ui-label text-destructive-foreground">Must fix</h3>
          <ul className="flex flex-col gap-2">
            {list.mustFix.map((n) => row(n, label(n.target)))}
          </ul>
        </section>
      )}
      {list.groups.map((g) => (
        <section key={g.target} className="flex flex-col gap-2" aria-label={g.label}>
          <h3 className="text-ui-label text-surface-foreground">{g.label}</h3>
          <ul className="flex flex-col gap-2">{g.notes.map((n) => row(n))}</ul>
        </section>
      ))}
      {open &&
        note &&
        createPortal(
          <div
            ref={card}
            role="dialog"
            aria-label={note.title}
            style={{ left: open.left, top: open.top, width: CARD_WIDTH }}
            className="fixed z-50 flex flex-col gap-3 rounded-xl border border-border bg-surface p-4 shadow-lg"
          >
            <div className="flex flex-col gap-1">
              <p className="text-ui-label text-surface-foreground">{note.title}</p>
              <p className="text-body-small text-secondary-muted-foreground">
                {label(note.target)}
                {note.kind === 'finding' && note.finding.severity === 'blocking' ? ' · Must fix' : ''}
              </p>
            </div>
            {note.kind === 'finding' && (
              <p className="text-body-small text-surface-foreground">
                {note.finding.headline}
                {note.finding.detail ? ` ${note.finding.detail}` : ''}
              </p>
            )}
            {note.kind === 'typo' && <p className="text-body-small text-surface-foreground">{note.mark.message}</p>}
            {note.kind === 'finding' && note.finding.addQuestion && <TextDiff before="" after={note.finding.addQuestion.text} />}
            {note.after !== undefined && <TextDiff before={note.before ?? ''} after={note.after} />}
            {!readOnly && (
              <div className="flex justify-end gap-2">
                {!(note.kind === 'finding' && note.finding.severity === 'blocking') && (
                  <Button size="sm" variant="ghost" onClick={() => drop(note)}>
                    Dismiss
                  </Button>
                )}
                {canApply(note) && (
                  <Button size="sm" disabled={busy} aria-busy={busy} onClick={() => void apply(note)}>
                    {actionLabel(note, busy)}
                  </Button>
                )}
              </div>
            )}
          </div>,
          document.body,
        )}
    </div>
  )
}
