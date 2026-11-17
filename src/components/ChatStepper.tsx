import { useEffect, useState, type ReactNode } from 'react'
import { Button, ChatChoices, ChatOption } from '@discuss-ds/ui'
import { CaretDown, CaretLeft, CaretRight, CaretUp, Check } from '@phosphor-icons/react'

export interface StepChoice {
  value: string
  title: string
  description?: string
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
  /** Called when the step is shown, for example to show the question it is about on the canvas. */
  onShow?: () => void
}

/**
 * Several things the researcher answers before anything changes, one at a time (Tamy and Zolin, 2026-11-13), in the chat box like the setup's choice lists (Tamy, 2026-11-16): the design
 * system's ChatChoices with a caret that hides it, the step's label and its text, then the answers as rows. Picking an answer moves on, and that answer shows selected when the researcher comes
 * back; Dismiss and Next change nothing (Dismiss clears an answer given before). The footer has Back, the counter ("2 / 7") in the middle and Next, which becomes Done on the last step; Done
 * applies what was chosen, together. Afterwards the card only shows what was chosen.
 */
export function ChatStepper({
  title,
  items,
  resolved,
  disabled,
  doneLabel = 'Done',
  onDone,
}: {
  title: ReactNode
  items: StepperItem[]
  /** The answers once Done was clicked: the card then only shows them. */
  resolved?: Record<string, string>
  disabled?: boolean
  doneLabel?: string
  onDone: (answers: Record<string, string>) => void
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

  if (resolved) {
    return (
      <ChatChoices title={title}>
        <ul className="flex flex-col gap-2 px-6 py-4">
          {items.map((item) => {
            const picked = item.choices.find((c) => c.value === resolved[item.id] && c.value !== 'dismiss')
            return (
              <li key={item.id} className="flex items-start gap-3 text-body-small text-surface-foreground">
                <span className="min-w-0 flex-1">{item.label ?? item.title}</span>
                <span className="shrink-0 text-ui-caption text-secondary-muted-foreground">{picked?.title ?? 'No change'}</span>
              </li>
            )
          })}
        </ul>
      </ChatChoices>
    )
  }

  const last = items.length - 1
  const current = items[Math.min(index, last)]
  const go = (next: number) => {
    const clamped = Math.max(0, Math.min(last, next))
    setIndex(clamped)
    items[clamped].onShow?.()
  }
  const pick = (value: string) => {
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
      title={
        <span className="flex items-start justify-between gap-2">
          <span className="min-w-0">{title}</span>
          {/* The same caret as the setup's choice lists: the steps can be hidden to read the conversation above. */}
          <Button type="button" variant="ghost" size="icon-sm" aria-expanded={open} aria-label={open ? 'Hide the steps' : 'Show the steps'} onClick={() => setOpen((v) => !v)}>
            {open ? <CaretDown size={16} aria-hidden /> : <CaretUp size={16} aria-hidden />}
          </Button>
        </span>
      }
    >
      {open && (
        <>
          <div className="flex flex-col gap-1 px-6 pt-4 pb-2">
            {current.label && <p className="text-ui-caption text-secondary-muted-foreground">{current.label}</p>}
            <p className="text-body-section text-surface-foreground">{current.title}</p>
            {current.detail && <div className="text-body-small whitespace-pre-line text-surface-foreground">{current.detail}</div>}
          </div>
          {current.choices.map((c, i) => {
            const selected = c.value !== 'dismiss' && answers[current.id] === c.value
            return (
              <ChatOption
                key={c.value}
                // A line above the first answer sets the answers apart from the step's text (Tamy, 2026-11-16).
                className={[i === 0 ? 'border-t border-border' : '', selected ? 'bg-accent-soft' : ''].filter(Boolean).join(' ') || undefined}
                title={
                  <span className="flex items-center gap-2">
                    {c.title}
                    {selected && <Check size={16} className="text-success-foreground" aria-label="Selected" />}
                  </span>
                }
                description={c.description}
                disabled={disabled}
                aria-pressed={selected}
                onClick={() => pick(c.value)}
              />
            )
          })}
          {/* A line under the navigation separates it from the chat box's text field below (Tamy, 2026-11-16). */}
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 border-b border-border px-6 py-3">
            <span>
              <Button type="button" variant="ghost" size="sm" disabled={index === 0} onClick={() => go(index - 1)}>
                <CaretLeft size={16} aria-hidden /> Back
              </Button>
            </span>
            <span className="text-ui-caption text-secondary-muted-foreground" aria-live="polite">
              {index + 1} / {items.length}
            </span>
            <span className="flex justify-end">
              {index < last ? (
                <Button type="button" variant="outline" size="sm" onClick={() => go(index + 1)}>
                  Next <CaretRight size={16} aria-hidden />
                </Button>
              ) : (
                <Button type="button" size="sm" disabled={disabled} onClick={() => onDone(answers)}>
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
