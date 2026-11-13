import { useState, type ReactNode } from 'react'
import { Button, ChatChoices, ChatOption } from '@discuss-ds/ui'
import { CaretLeft, CaretRight, Check } from '@phosphor-icons/react'

export interface StepChoice {
  value: string
  title: string
  description?: string
}

export interface StepperItem {
  id: string
  /** What the step is about, shown small above it (for example "Question 3"). */
  label?: string
  title: ReactNode
  /** More about the step, under its title (the note, the suggested wording). */
  detail?: ReactNode
  choices: StepChoice[]
  /** Called when the step is shown, for example to scroll to the question it is about. */
  onShow?: () => void
}

/**
 * Several things the researcher answers, shown one at a time in steps they can move between, like Claude asks several questions (Tamy and Zolin, 2026-11-13: the chat listed every
 * finding at once). Picking a choice records it and moves on to the next step. Back, Next and the step dots move freely; an answer can be changed until Done. Done sends every answer
 * together; afterwards the card shows what was chosen for each step.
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
  if (!items.length) return null

  if (resolved) {
    return (
      <ChatChoices title={title}>
        <ul className="flex flex-col gap-2 px-6 py-4">
          {items.map((item, i) => {
            const choice = item.choices.find((c) => c.value === resolved[item.id])
            return (
              <li key={item.id} className="flex items-start gap-2 text-body-small text-surface-foreground">
                <span className="shrink-0 text-muted-foreground">{i + 1}.</span>
                <span className="min-w-0 flex-1">
                  {item.label ? `${item.label}: ` : ''}
                  {item.title}
                </span>
                <span className="shrink-0 text-ui-caption text-secondary-muted-foreground">{choice?.title ?? 'Skipped'}</span>
              </li>
            )
          })}
        </ul>
      </ChatChoices>
    )
  }

  const current = items[Math.min(index, items.length - 1)]
  const go = (next: number) => {
    const clamped = Math.max(0, Math.min(items.length - 1, next))
    setIndex(clamped)
    items[clamped].onShow?.()
  }
  const answer = (value: string) => {
    const next = { ...answers, [current.id]: value }
    setAnswers(next)
    // On to the next step that has no answer yet, after this one; the last answer stays on its step so Done is right there.
    const after = items.findIndex((item, i) => i > index && !next[item.id])
    const before = items.findIndex((item) => !next[item.id])
    const target = after >= 0 ? after : before
    if (target >= 0) go(target)
  }
  const left = items.filter((item) => !answers[item.id]).length

  return (
    <ChatChoices
      title={
        <span className="flex flex-col gap-2">
          <span className="flex items-center justify-between gap-2">
            <span className="min-w-0">{title}</span>
            <span className="shrink-0 text-ui-caption text-secondary-muted-foreground" aria-live="polite">
              {index + 1} of {items.length}
            </span>
          </span>
          {items.length > 1 && (
            <span className="flex flex-wrap gap-1.5" role="tablist" aria-label="Steps">
              {items.map((item, i) => (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={i === index}
                  aria-label={`Step ${i + 1}${answers[item.id] ? ', answered' : ''}`}
                  onClick={() => go(i)}
                  className={`h-2 w-6 rounded-full transition-colors ${i === index ? 'bg-primary' : answers[item.id] ? 'bg-accent-soft-foreground' : 'bg-border'}`}
                />
              ))}
            </span>
          )}
        </span>
      }
    >
      <div className="flex flex-col gap-1 px-6 pt-4">
        {current.label && <p className="text-ui-caption text-secondary-muted-foreground">{current.label}</p>}
        <p className="text-body-base text-surface-foreground">{current.title}</p>
        {current.detail && <div className="text-body-small whitespace-pre-line text-muted-foreground">{current.detail}</div>}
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
      <div className="flex flex-wrap items-center justify-between gap-2 px-6 py-4">
        <div className="flex gap-1">
          <Button type="button" variant="ghost" size="sm" disabled={index === 0} onClick={() => go(index - 1)}>
            <CaretLeft size={16} aria-hidden /> Back
          </Button>
          <Button type="button" variant="ghost" size="sm" disabled={index === items.length - 1} onClick={() => go(index + 1)}>
            Next <CaretRight size={16} aria-hidden />
          </Button>
        </div>
        <Button type="button" size="sm" disabled={disabled || left > 0} onClick={() => onDone(answers)}>
          {left > 0 ? `${doneLabel} (${left} left)` : doneLabel}
        </Button>
      </div>
    </ChatChoices>
  )
}
