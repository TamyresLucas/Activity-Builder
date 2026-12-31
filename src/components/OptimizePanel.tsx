import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Button, DiffText } from '@discuss-ds/ui'
import { Info, PencilSimple, Sparkle, Warning, WarningCircle } from '@phosphor-icons/react'
import { useQuality } from '../quality/QualityContext'
import { canApply, noteTypeOf, type NewQuestionNote, type OptimizeNote } from '../quality/optimize'
import { editActions } from '../quality/noteActions'
import { FixIcon } from './fixIcon'

/** The notes whose one recommendation is to combine questions (the same rules as on the cards). */
const COMBINE_RULES = new Set(['QLT-OBJCOMBINE', 'ERR-16', 'QLT-MERGE'])

/** What the card's main button says for a note, the same words as the note on the canvas card. */
function actionLabel(n: OptimizeNote, busy: boolean): string {
  if (n.kind === 'suggestion') return busy ? 'Applying…' : 'Apply'
  if (n.kind === 'typo') return 'Apply'
  if (n.kind === 'finding' && n.group) return busy ? 'Fixing…' : 'Fix'
  if (n.kind === 'newQuestion') return busy ? 'Creating…' : 'Create'
  const f = n.finding
  if (f.rule === 'QLT-4') return busy ? 'Shortening…' : 'Shorten the interview'
  if (f.rule === 'ERR-7') return busy ? 'Adding…' : 'Add context'
  if (f.rule === 'ERR-2' || f.rule === 'QLT-5') return busy ? 'Removing…' : 'Remove'
  if (COMBINE_RULES.has(f.rule) || f.summary.startsWith('Combine Options')) return busy ? 'Combining…' : 'Combine'
  return busy ? 'Applying…' : 'Apply'
}

type Tone = 'error' | 'warning' | 'advisory' | 'suggestion'
const toneOf = (n: OptimizeNote): Tone => (n.kind === 'suggestion' || n.kind === 'newQuestion' ? 'suggestion' : n.kind === 'typo' ? 'warning' : n.finding.severity === 'blocking' ? 'error' : n.finding.severity === 'warning' ? 'warning' : 'advisory')

/**
 * A note's icon and row colours, copied from the Outline's question rows (the design system's QuestionNavItem; Tamy, 2026-11-05): a Must fix gets the exclamation circle in the destructive token and
 * the destructive hover; a warning or a typo the exclamation triangle in the warning token; an advisory note an info mark in the muted token; a suggested improvement the AI sparkle in the accent token.
 */
function NoteIcon({ tone }: { tone: Tone }) {
  if (tone === 'suggestion') return <Sparkle size={16} aria-hidden className="text-accent-foreground" />
  if (tone === 'advisory') return <Info size={16} aria-hidden className="text-muted-foreground" />
  // The same pairs as the design system's inline messages: an error is the exclamation circle, a warning the exclamation triangle.
  if (tone === 'error') return <WarningCircle size={16} aria-hidden className="text-destructive-foreground" />
  return <Warning size={16} aria-hidden className="text-warning-foreground" />
}
/** The strip on top of the card: the soft fill of the note's tone; a suggested improvement takes the success colour. */
const headerTone: Record<Tone, string> = { error: 'bg-destructive-soft', warning: 'bg-warning-soft', advisory: 'bg-accent-soft', suggestion: 'bg-success-soft' }
const kindLabel = noteTypeOf
const rowTone: Record<Tone, { hover: string; open: string }> = {
  error: { hover: 'hover:bg-destructive-soft focus-visible:border-destructive', open: 'border-destructive bg-destructive-soft' },
  warning: { hover: 'hover:bg-warning-soft focus-visible:border-warning-foreground', open: 'border-warning-foreground bg-warning-soft' },
  advisory: { hover: 'hover:bg-accent-soft focus-visible:border-input-accent', open: 'border-input-accent bg-accent-soft' },
  suggestion: { hover: 'hover:bg-accent-soft focus-visible:border-input-accent', open: 'border-input-accent bg-accent-soft' },
}

const CARD_WIDTH = 360
const GAP = 8

/** The canvas element of the card a note is about (the ids the left bar scrolls to), or null for a note about something with no card of its own (the goal, the audience…). */
const cardOf = (target: string) => document.getElementById(['consent', 'welcome', 'goodbye'].includes(target) ? target : `question-${target}`)

/**
 * The Optimize tab of the left bar (Tamy, 2026-11-05): every note on the study, one row each, Must fix first, then by question in study order. Clicking a row scrolls the canvas to what it is about
 * and opens a card beside the list: what the note says, the change it would make (struck before, bold after) and its buttons, the same actions as the note on the canvas card.
 */
export function OptimizePanel({
  notes,
  label,
  onSelect,
  onApplySuggestion,
  onDismissSuggestion,
  onFixTypo,
  onDismissTypo,
  onApplyReworded,
  onCreateQuestion,
  onDismissNew,
  request,
}: {
  /** The notes to show, in order (Must fix first); the left bar's dropdown has already filtered them. */
  notes: OptimizeNote[]
  label: (target: string) => string
  onSelect: (target: string) => void
  onApplySuggestion: (id: string) => void
  onDismissSuggestion: (id: string) => void
  /** A typo note's correction, made in its text; or the word left as it is (not underlined again). */
  onFixTypo: (note: Extract<OptimizeNote, { kind: 'typo' }>) => void
  onDismissTypo: (note: Extract<OptimizeNote, { kind: 'typo' }>) => void
  /** A rewording that has its typos folded in: its text is written in place of the words it replaces. */
  onApplyReworded: (note: Extract<OptimizeNote, { kind: 'finding' }>) => void
  /** A recommended new question is added at its place; or the recommendation is dismissed. */
  onCreateQuestion: (note: NewQuestionNote) => Promise<void> | void
  onDismissNew: (note: NewQuestionNote) => void
  /** Open the first note about this card (Must fix first), as if its row was clicked. */
  request?: { target: string; n: number }
}) {
  const { readOnly, dismiss, fix, edit } = useQuality()
  /** `anchor` is the canvas card a rewording opens under, at that card's width (Tamy, 2026-11-05); without one the card opens beside the list. */
  const [open, setOpen] = useState<{ id: string; left: number; top: number; width?: number; anchor?: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const card = useRef<HTMLDivElement>(null)
  const note = open ? notes.find((n) => n.id === open.id) : undefined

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

  // A card under its question follows it while the canvas scrolls (the jump to the question is smooth) and when the window changes size.
  const anchor = open?.anchor
  useEffect(() => {
    if (!anchor) return
    const follow = () => {
      const el = document.getElementById(anchor)
      if (!el) return
      const r = el.getBoundingClientRect()
      setOpen((o) => (o && o.anchor === anchor ? { ...o, left: r.left, top: r.bottom + GAP, width: r.width } : o))
    }
    follow()
    document.addEventListener('scroll', follow, true)
    window.addEventListener('resize', follow)
    return () => {
      document.removeEventListener('scroll', follow, true)
      window.removeEventListener('resize', follow)
    }
  }, [anchor])

  // A click on a question's red tag opens its note: the first one about that card, a Must fix before the rest.
  const handled = useRef<number>(undefined)
  useEffect(() => {
    if (!request || handled.current === request.n) return
    handled.current = request.n
    const mine = notes.filter((n) => n.kind !== 'newQuestion' && n.target === request.target)
    const first = mine.find((n) => n.kind === 'finding' && n.finding.severity === 'blocking') ?? mine[0]
    const row = first && document.querySelector<HTMLElement>(`[data-note-id="${CSS.escape(first.id)}"]`)
    if (first && row) select(first, row)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request])

  // A note that was applied or dismissed (or changed) is no longer in the list: its card is not drawn (`note` is undefined).

  const select = (n: OptimizeNote, row: HTMLElement) => {
    // A new question jumps to the question it would go above.
    onSelect(n.kind === 'newQuestion' ? n.scrollTo : n.target)
    if (open?.id === n.id) return setOpen(null)
    // A rewording opens right under the card it is about, as wide as that card; a new question right under the card before its place, where it would sit.
    const card = n.kind === 'newQuestion' ? document.getElementById(n.anchor) : 'after' in n && n.after !== undefined ? cardOf(n.target) : null
    if (card) {
      const c = card.getBoundingClientRect()
      return setOpen({ id: n.id, left: c.left, top: c.bottom + GAP, width: c.width, anchor: card.id })
    }
    const r = row.getBoundingClientRect()
    const left = Math.min(r.right + GAP, window.innerWidth - CARD_WIDTH - GAP)
    const top = Math.max(GAP, Math.min(r.top, window.innerHeight - 320))
    setOpen({ id: n.id, left, top })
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
    if (n.kind === 'newQuestion') {
      setBusy(true)
      try {
        await onCreateQuestion(n)
      } finally {
        setBusy(false)
        setOpen(null)
      }
      return
    }
    if (n.text) {
      onApplyReworded(n)
      return setOpen(null)
    }
    setBusy(true)
    try {
      await fix(n.group ?? [n.finding])
    } finally {
      setBusy(false)
      setOpen(null)
    }
  }
  const drop = (n: OptimizeNote) => {
    if (n.kind === 'suggestion') onDismissSuggestion(n.id)
    else if (n.kind === 'typo') onDismissTypo(n)
    else if (n.kind === 'newQuestion') onDismissNew(n)
    else dismiss(n.finding)
    setOpen(null)
  }

  const row = (n: OptimizeNote) => (
    <li key={n.id}>
      <button
        type="button"
        data-optimize-row
        data-note-id={n.id}
        aria-expanded={open?.id === n.id}
        onClick={(e) => select(n, e.currentTarget)}
        className={`flex w-full items-start gap-2 rounded-sm border bg-surface p-2 text-left text-body-small text-surface-foreground transition-colors focus-visible:outline-none ${rowTone[toneOf(n)].hover} ${open?.id === n.id ? rowTone[toneOf(n)].open : 'border-border'}`}
      >
        <span aria-hidden className="flex size-4 shrink-0 items-center justify-center pt-0.5">
          <NoteIcon tone={toneOf(n)} />
        </span>
        <span className="min-w-0 flex-1 break-words">
          <span className="text-secondary-muted-foreground">{label(n.target)} · </span>
          {n.title}
        </span>
      </button>
    </li>
  )

  if (!notes.length)
    return <p className="px-1 text-sm text-muted-foreground">No notes. Run quality check above for the AI review.</p>

  // One flat list, Must fix first and then in study order (Tamy, 2026-11-05): the dropdown under the tabs filters it by question or card.
  return (
    <div className="no-scrollbar flex min-h-0 flex-col gap-4 overflow-y-auto">
      <ul className="flex flex-col gap-2">{notes.map((n) => row(n))}</ul>
      {open &&
        note &&
        createPortal(
          <div
            ref={card}
            role="dialog"
            aria-label={note.title}
            style={{ left: open.left, top: open.top, width: open.width ?? CARD_WIDTH }}
            className="fixed z-50 flex flex-col overflow-hidden rounded-xl border border-border bg-surface shadow-lg"
          >
            {/* The strip on top says what kind of note this is and where, in the colour of its icon (after Grammarly's, with our tokens). */}
            <div className={`flex items-center gap-2 px-4 py-2 text-ui-label text-surface-foreground ${headerTone[toneOf(note)]}`}>
              <NoteIcon tone={toneOf(note)} />
              <span className="min-w-0 flex-1 truncate">
                {/* A group of errors has the words of its row in the list ("Question 3 · 2 errors"; Tamy, 2026-11-06). */}
                {note.kind === 'finding' && note.group ? (
                  <>
                    {label(note.target)} <span className="font-normal text-secondary-muted-foreground">· {note.title}</span>
                  </>
                ) : (
                  <>
                    {kindLabel(note)}{' '}
                    <span className="font-normal text-secondary-muted-foreground">· {note.kind === 'newQuestion' ? (note.scrollTo === 'goodbye' ? 'at the end' : `above Question ${note.index + 1}`) : label(note.target)}</span>
                  </>
                )}
              </span>
            </div>
            <div className="flex flex-col gap-3 p-4">
              {!(note.kind === 'finding' && note.group) && <p className="text-ui-label text-surface-foreground">{note.kind === 'newQuestion' ? 'Add this question here' : note.title}</p>}
              {note.kind === 'newQuestion' && <DiffText mode="whole" tone="success" className="text-body-base text-surface-foreground" before="" after={note.text} />}
              {'after' in note && note.after !== undefined && <DiffText mode="whole" tone="success" className="text-body-base text-surface-foreground" before={'before' in note ? (note.before ?? '') : ''} after={note.after} />}
              {note.kind === 'suggestion' && note.change.probe && <p className="text-body-small text-muted-foreground">The moderator also asks: {note.change.probe}</p>}
              {note.kind === 'newQuestion' && (
                <p className="text-body-small text-secondary-muted-foreground">
                  {note.headline}
                  {note.detail ? ` ${note.detail}` : ''}
                </p>
              )}
              {note.kind === 'finding' && note.group && (
                <ul className="flex list-disc flex-col gap-1 pl-4 text-body-small text-secondary-muted-foreground">
                  {note.group.map((f) => (
                    <li key={f.key}>
                      <span className="text-ui-label text-surface-foreground">{f.summary}</span> {f.headline}
                    </li>
                  ))}
                </ul>
              )}
              {note.kind === 'finding' && !note.group && (
                <p className="text-body-small text-secondary-muted-foreground">
                  {note.finding.headline}
                  {note.finding.detail ? ` ${note.finding.detail}` : ''}
                </p>
              )}
              {note.kind === 'typo' && <p className="text-body-small text-secondary-muted-foreground">{note.mark.message}</p>}
              {!readOnly && (
                <div className="flex flex-wrap items-center justify-end gap-2">
                  {!(note.kind === 'finding' && note.finding.severity === 'blocking') && (
                    <Button size="sm" variant="ghost" onClick={() => drop(note)}>
                      Dismiss
                    </Button>
                  )}
                  {/* Every other way out the note offers, as on the canvas card (`editActions`): it opens the field to change by hand. */}
                  {note.kind === 'finding' &&
                    editActions(note.group ?? [note.finding]).map((a) => (
                      <Button
                        key={a.label}
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          edit({ ...note.finding, fix: a.fix })
                          setOpen(null)
                        }}
                      >
                        <PencilSimple size={16} aria-hidden />
                        {a.label}
                      </Button>
                    ))}
                  {canApply(note) && (
                    <Button size="sm" disabled={busy} aria-busy={busy} onClick={() => void apply(note)}>
                      <FixIcon label={actionLabel(note, busy)} />
                      {actionLabel(note, busy)}
                    </Button>
                  )}
                </div>
              )}
            </div>
          </div>,
          document.body,
        )}
    </div>
  )
}
