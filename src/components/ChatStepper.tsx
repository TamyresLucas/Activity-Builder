import { useState, type ReactNode } from 'react'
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
  /** The step's chip in the row at the top, a word or two ("Q3", "New 1"); the step number when there is none. */
  chip?: string
  title: ReactNode
  /** More about the step, under its title (the note, the suggested wording): plain text. */
  detail?: ReactNode
  choices: StepChoice[]
  /** Called when the step is shown, for example to scroll to the question it is about. */
  onShow?: () => void
}

/**
 * Several things the researcher answers before anything changes, one at a time (Tamy and Zolin, 2026-11-13: the chat listed every finding at once). Laid out like Claude asks several
 * questions before it acts (Tamy, 2026-11-16): a row of chips at the top, one per step and a check once answered, then Review; the step itself in the design system's choice list, the
 * same as the setup's questions (the question is the header, with a caret that hides the options; each answer a row); picking an answer moves on. The footer has Back on the left and
 * Next on the right, which becomes "Review answers" on the last step; Review lists every answer, any of which can be changed from its chip, and Done there applies them together.
 * Afterwards the card only shows what was chosen.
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
  // The index of the step shown; items.length is the Review step.
  const [index, setIndex] = useState(0)
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const [open, setOpen] = useState(true)
  if (!items.length) return null
  const chosen = (item: StepperItem, from: Record<string, string>) => item.choices.find((c) => c.value === from[item.id])?.title

  if (resolved) {
    return (
      <ChatChoices title={title}>
        <AnswerList items={items} answers={resolved} chosen={chosen} />
      </ChatChoices>
    )
  }

  const reviewing = index >= items.length
  const current = reviewing ? undefined : items[index]
  const go = (next: number) => {
    const clamped = Math.max(0, Math.min(items.length, next))
    setIndex(clamped)
    if (clamped < items.length) items[clamped].onShow?.()
  }
  const answer = (value: string) => {
    if (!current) return
    const next = { ...answers, [current.id]: value }
    setAnswers(next)
    // On to the next step with no answer yet, after this one, then any earlier one; with every step answered, to Review.
    const after = items.findIndex((item, i) => i > index && !next[item.id])
    const before = items.findIndex((item) => !next[item.id])
    go(after >= 0 ? after : before >= 0 ? before : items.length)
  }
  const left = items.filter((item) => !answers[item.id]).length

  const chips = (
    <span className="flex flex-wrap gap-1.5" role="tablist" aria-label="Steps">
      {items.map((item, i) => (
        <Button
          key={item.id}
          type="button"
          role="tab"
          size="sm"
          variant={i === index ? 'outline' : 'ghost'}
          aria-selected={i === index}
          aria-label={`${item.label ?? `Step ${i + 1}`}${answers[item.id] ? ', answered' : ''}`}
          onClick={() => go(i)}
        >
          {answers[item.id] ? <Check size={14} className="text-success-foreground" aria-hidden /> : null}
          {item.chip ?? String(i + 1)}
        </Button>
      ))}
      <Button type="button" role="tab" size="sm" variant={reviewing ? 'outline' : 'ghost'} aria-selected={reviewing} onClick={() => go(items.length)}>
        Review
      </Button>
    </span>
  )

  return (
    <ChatChoices
      title={
        <span className="flex flex-col gap-3">
          <span className="flex items-start justify-between gap-2">
            <span className="min-w-0">{title}</span>
            {/* The same caret as the setup's choice lists: the options can be hidden to read the conversation above. */}
            <Button type="button" variant="ghost" size="icon-sm" aria-expanded={open} aria-label={open ? 'Hide the steps' : 'Show the steps'} onClick={() => setOpen((v) => !v)}>
              {open ? <CaretDown size={16} aria-hidden /> : <CaretUp size={16} aria-hidden />}
            </Button>
          </span>
          {open && items.length > 0 && chips}
        </span>
      }
    >
      {open && (
        <>
          {current ? (
            <>
              <div className="flex flex-col gap-1 px-6 pt-4 pb-2">
                {current.label && <p className="text-ui-caption text-secondary-muted-foreground">{current.label}</p>}
                <p className="text-body-section text-surface-foreground">{current.title}</p>
                {current.detail && <div className="text-body-small whitespace-pre-line text-surface-foreground">{current.detail}</div>}
              </div>
              {current.choices.map((c) => (
                <ChatOption
                  key={c.value}
                  title={
                    <span className="flex items-center gap-2">
                      {c.title}
                      {answers[current.id] === c.value && <Check size={16} className="text-success-foreground" aria-label="Chosen" />}
                    </span>
                  }
                  description={c.description}
                  disabled={disabled}
                  aria-pressed={answers[current.id] === c.value}
                  onClick={() => answer(c.value)}
                />
              ))}
            </>
          ) : (
            <div className="flex flex-col gap-2 pt-2">
              <p className="px-6 text-body-small text-surface-foreground">{left > 0 ? `Answer ${left === 1 ? 'the last step' : `the ${left} steps left`} before applying. Pick a chip above to change any answer.` : 'Check your answers. Pick a chip above to change any of them.'}</p>
              <AnswerList items={items} answers={answers} chosen={chosen} onPick={go} />
            </div>
          )}
          <div className="flex items-center justify-between gap-2 border-t border-border px-6 py-4">
            <Button type="button" variant="ghost" size="sm" disabled={index === 0} onClick={() => go(index - 1)}>
              <CaretLeft size={16} aria-hidden /> Back
            </Button>
            {reviewing ? (
              <Button type="button" size="sm" disabled={disabled || left > 0} onClick={() => onDone(answers)}>
                {doneLabel}
              </Button>
            ) : (
              <Button type="button" variant="outline" size="sm" onClick={() => go(index + 1)}>
                {index === items.length - 1 ? 'Review answers' : 'Next'} <CaretRight size={16} aria-hidden />
              </Button>
            )}
          </div>
        </>
      )}
    </ChatChoices>
  )
}

/** Each step with what was chosen for it: the Review step (a row opens that step) and, once applied, the card's summary. */
function AnswerList({ items, answers, chosen, onPick }: { items: StepperItem[]; answers: Record<string, string>; chosen: (item: StepperItem, from: Record<string, string>) => string | undefined; onPick?: (i: number) => void }) {
  return (
    <ul className="flex flex-col gap-2 px-6 py-4">
      {items.map((item, i) => {
        const picked = chosen(item, answers)
        const row = (
          <>
            <span className="min-w-0 flex-1 text-body-small text-surface-foreground">
              {item.label ? `${item.label}: ` : ''}
              {item.title}
            </span>
            <span className={`shrink-0 text-ui-caption ${picked ? 'text-surface-foreground' : 'text-destructive-foreground'}`}>{picked ?? (onPick ? 'Not answered' : 'Skipped')}</span>
          </>
        )
        return (
          <li key={item.id}>
            {onPick ? (
              <button type="button" className="flex w-full items-start gap-3 rounded-sm text-left hover:bg-accent-soft focus-visible:outline-2 focus-visible:outline-ring" onClick={() => onPick(i)}>
                {row}
              </button>
            ) : (
              <span className="flex items-start gap-3">{row}</span>
            )}
          </li>
        )
      })}
    </ul>
  )
}
