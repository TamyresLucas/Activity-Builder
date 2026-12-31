import { useEffect, useState, type ReactNode } from 'react'
import { Button, Card, ChatChoices, Tooltip, TooltipContent, TooltipTrigger } from '@discuss-ds/ui'
import { CaretDown, CaretLeft, CaretRight, CaretUp, Check, X } from '@phosphor-icons/react'

/** How long an answered step stays shown as Applied or Dismissed before the next one (Tamy, 2026-12-01: so the change can be seen). */
export const ANSWER_PAUSE_MS = 700

export interface StepChoice {
  value: string
  title: string
  description?: string
  /** What the summary says once applied, in the past tense ("Accepted" for "Accept"); the title when not given. */
  doneTitle?: string
}

export interface StepperItem {
  id: string
  /** What the step is about, shown small above it (for example "Question 3"). */
  label?: string
  /** The step itself, in the header's style: the recommendation, or the question to add. */
  title: ReactNode
  /** More about the step, under its title, as plain text (optional). */
  detail?: ReactNode
  /** The answers. The one valued `dismiss` changes nothing: it clears an earlier answer and moves on. */
  choices: StepChoice[]
  /**
   * A rewording (Tamy, 2026-12-01): the current text crossed out in the secondary foreground and the recommended text in the foreground, under the title. Nothing changes until Apply;
   * once applied, only the recommended text shows, as the current one.
   */
  rewording?: { current: string; recommended: ReactNode }
  /** Called when the step is shown, for example to show the question it is about on the canvas. */
  onShow?: () => void
}

/**
 * Several things the researcher answers before anything changes, one at a time (Tamy and Zolin, 2026-11-13), in the chat box like the setup's choice lists (Tamy, 2026-11-16): the design
 * system's ChatChoices with a caret that hides it, the step's label and its text, then one row: the back and next icons around the counter ("2 / 7") on the left, the answers as buttons on the
 * right (Dismiss ghost, Accept outline) and Done on the last step. Picking an answer moves on, and it shows pressed when the step is shown again; Dismiss and the next icon change nothing
 * (Dismiss clears an answer given before). Done applies what was chosen, together. Afterwards the card only shows what was chosen.
 */
export function ChatStepper({
  title,
  items,
  resolved,
  disabled,
  doneLabel = 'Done',
  onDone,
  onPick,
  picked,
  onSkip,
  skipLabel = 'Skip',
  action,
  summaryCard,
}: {
  title: ReactNode
  items: StepperItem[]
  /** The answers once Done was clicked: the card then only shows them. */
  resolved?: Record<string, string>
  disabled?: boolean
  doneLabel?: string
  onDone: (answers: Record<string, string>) => void
  /** Each answer acts at once (Tamy, 2026-12-01): there is no Done; the stepper moves to the next step, and an accepted step shows it applied (see picked). */
  onPick?: (id: string, value: string) => void
  /** The answers given so far, with onPick: an accepted step shows one "Applied" button with a check instead of its choices. */
  picked?: Record<string, string>
  /** Closes the steps without changing anything: a Skip button takes the caret's place in the header (the chat review, Tamy 2026-11-16). */
  onSkip?: () => void
  /** A button before the X (a phone's review: Reply, which shows the message box). */
  action?: ReactNode
  /** The Skip button's label. */
  skipLabel?: string
  /** Once resolved, show a collapsible card like the Summary's ("Research Goal"): white, bordered, the title as its label (the chat review's "Study review"; Tamy, 2026-12-01). The open steps keep the chat box's header. */
  summaryCard?: boolean
}) {
  const [index, setIndex] = useState(0)
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const [open, setOpen] = useState(true)
  // The first step is shown as soon as the steps appear (its question highlighted on the canvas).
  useEffect(() => {
    if (!resolved) items[0]?.onShow?.()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  if (!items.length) return null

  // The header: the title and on the right the X (onSkip) or the caret that hides the card.
  const header = (control: ReactNode) => (
    <span className="flex items-start justify-between gap-2">
      <span className="min-w-0">{title}</span>
      {control}
    </span>
  )
  const caret = (
    // The same caret as the setup's choice lists: the card can be hidden to read the conversation above.
    <Button type="button" variant="ghost" size="icon-sm" aria-expanded={open} aria-label={open ? 'Hide' : 'Show'} onClick={() => setOpen((v) => !v)}>
      {open ? <CaretDown size={16} aria-hidden /> : <CaretUp size={16} aria-hidden />}
    </Button>
  )

  if (resolved) {
    // Afterwards a collapsible card lists only what changed, with the done word ("Applied"), or says nothing changed (Tamy, 2026-12-01).
    const changed = items.flatMap((item) => {
      const c = item.choices.find((ch) => ch.value === resolved[item.id] && ch.value !== 'dismiss')
      return c ? [{ item, done: c.doneTitle ?? c.title }] : []
    })
    const body = changed.length ? (
      <ul className={`flex flex-col gap-2 ${summaryCard ? 'px-4 pb-4' : 'px-6 py-4'}`}>
        {changed.map(({ item, done }) => (
          <li key={item.id} className="flex items-start gap-3 text-body-small text-surface-foreground">
            <span className="min-w-0 flex-1">{item.label ?? item.title}</span>
            <span className="shrink-0 text-ui-caption text-secondary-muted-foreground">{done}</span>
          </li>
        ))}
      </ul>
    ) : (
      <p className={`text-body-small text-secondary-muted-foreground ${summaryCard ? 'px-4 pb-4' : 'px-6 py-4'}`}>No changes were made.</p>
    )
    if (summaryCard)
      return (
        <Card>
          <div className="flex items-center justify-between gap-2 p-4">
            <p className="text-ui-label text-surface-foreground">{title}</p>
            {/* Nothing changed: no caret, just "No changes made" as support text on the right of the label (Tamy, 2026-12-01). */}
            {changed.length ? caret : <span className="text-body-small text-secondary-muted-foreground">No changes made</span>}
          </div>
          {changed.length > 0 && open && body}
        </Card>
      )
    return <ChatChoices title={header(caret)}>{open && body}</ChatChoices>
  }

  const last = items.length - 1
  const current = items[Math.min(index, last)]
  const go = (next: number) => {
    const clamped = Math.max(0, Math.min(last, next))
    setIndex(clamped)
    items[clamped].onShow?.()
  }
  const accepted = current.choices.find((c) => c.value !== 'dismiss' && picked?.[current.id] === c.value)
  // Dismissed shows the same way as Applied, with its own word and an X (Tamy, 2026-12-01).
  const dismissed = onPick && picked?.[current.id] === 'dismiss'
  const pick = (value: string) => {
    if (onPick) {
      onPick(current.id, value)
      if (index < last) window.setTimeout(() => go(index + 1), ANSWER_PAUSE_MS)
      return
    }
    setAnswers((a) => {
      const next = { ...a }
      if (value === 'dismiss') delete next[current.id]
      else next[current.id] = value
      return next
    })
    if (index < last) go(index + 1)
  }

  return (
    <ChatChoices
      title={header(
        <span className="flex shrink-0 items-center gap-1">
        {action}
        {onSkip ? (
          // The chat review: the X closes it, changing nothing, and frees the canvas (it replaces the caret; Tamy, 2026-11-16). An X icon button, named by its label and tooltip (Tamy, 2026-12-01).
          <Tooltip>
            <TooltipTrigger asChild>
              <Button type="button" variant="ghost" size="icon-sm" aria-label={skipLabel} disabled={disabled} onClick={onSkip}>
                <X size={16} aria-hidden />
              </Button>
            </TooltipTrigger>
            <TooltipContent>{skipLabel}</TooltipContent>
          </Tooltip>
        ) : (
          caret
        )}
        </span>,
      )}
    >
      {open && (
        <>
          <div key={current.id} className="review-step flex flex-col gap-1 px-6 pt-4 pb-2">
            {current.label && <p className="text-body-small text-secondary-muted-foreground">{current.label}</p>}
            <p className="text-body-base text-surface-foreground">{current.title}</p>
            {current.rewording && (
              <div className="flex flex-col gap-2 text-body-small whitespace-pre-line">
                {!accepted && current.rewording.current && <p className="text-secondary-foreground line-through">{current.rewording.current}</p>}
                <p className="text-surface-foreground">{current.rewording.recommended}</p>
              </div>
            )}
            {current.detail && <div className="text-body-small whitespace-pre-line text-surface-foreground">{current.detail}</div>}
          </div>
          {/* One row under the step (Tamy, 2026-11-16): on the left the back and next icons around the counter; on the right the answers as buttons, the one that changes something
              (Accept) as an outline button on the far right and Dismiss as a ghost button before it, then Done on the last step. A chosen answer shows pressed when the step is shown again. */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-b border-border px-6 py-3">
            <span className="flex items-center gap-1">
              <Button type="button" variant="ghost" size="icon-sm" aria-label="Previous step" disabled={index === 0} onClick={() => go(index - 1)}>
                <CaretLeft size={16} aria-hidden />
              </Button>
              <span className="min-w-10 text-center text-ui-caption text-secondary-muted-foreground" aria-live="polite">
                {index + 1} / {items.length}
              </span>
              <Button type="button" variant="ghost" size="icon-sm" aria-label="Next step" disabled={index === last} onClick={() => go(index + 1)}>
                <CaretRight size={16} aria-hidden />
              </Button>
            </span>
            <span className="flex flex-wrap items-center justify-end gap-2">
              {/* An accepted step shows it is done: one button with a check and the done word (Applied), and no Dismiss (Tamy, 2026-12-01). Apply is the primary button. */}
              {onPick && dismissed ? (
                <Button type="button" size="sm" variant="outline" aria-disabled="true" className="answer-done pointer-events-none">
                  <X size={16} className="text-destructive-foreground" aria-hidden />
                  {current.choices.find((c) => c.value === 'dismiss')?.doneTitle ?? 'Dismissed'}
                </Button>
              ) : onPick && accepted ? (
                // A line button that cannot be clicked but keeps the default look, not the greyed disabled one (Tamy, 2026-12-01).
                <Button type="button" size="sm" variant="outline" aria-disabled="true" className="answer-done pointer-events-none">
                  <Check size={16} className="text-success-foreground" aria-hidden />
                  {accepted.doneTitle ?? 'Applied'}
                </Button>
              ) : [...current.choices].sort((a, b) => Number(b.value === 'dismiss') - Number(a.value === 'dismiss')).map((c) => {
                const dismiss = c.value === 'dismiss'
                const selected = !dismiss && answers[current.id] === c.value
                return (
                  <Button
                    key={c.value}
                    type="button"
                    size="sm"
                    variant={dismiss ? 'ghost' : onPick ? 'default' : 'outline'}
                    className={selected ? 'bg-accent-soft' : undefined}
                    title={c.description}
                    disabled={disabled}
                    aria-pressed={dismiss ? undefined : selected}
                    onClick={() => pick(c.value)}
                  >
                    {selected && <Check size={16} className="text-success-foreground" aria-hidden />}
                    {c.title}
                  </Button>
                )
              })}
              {index === last && !onPick && (
                <Button type="button" size="sm" disabled={disabled} onClick={() => onDone(answers)}>
                  <Check size={16} aria-hidden />
                  {doneLabel}
                </Button>
              )}
            </span>
          </div>
        </>
      )}
    </ChatChoices>
  )
}
