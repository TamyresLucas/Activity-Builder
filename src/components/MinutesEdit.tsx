import { useState } from 'react'
import { NumberInput } from '@discuss-ds/ui'
import { Clock, PencilSimple } from '@phosphor-icons/react'

interface Props {
  value: number
  onChange: (minutes: number) => void
  /** What the time is for, e.g. "Question 2", used in the accessible names. */
  label: string
}

/** Time in minutes shown beside a card's tag; click it to edit with a stepper. */
export function MinutesEdit({ value, onChange, label }: Props) {
  const [editing, setEditing] = useState(false)

  if (!editing) {
    return (
      <button
        type="button"
        aria-label={`${label}: ${value} ${value === 1 ? 'minute' : 'minutes'}. Edit time`}
        onClick={(e) => {
          e.stopPropagation()
          setEditing(true)
        }}
        // Same read state as the design system's InlineEdit (transparent border, grey fill and a pencil on hover), held to the
        // 24px height of the question tag beside it.
        className="group inline-flex h-6 cursor-text items-center gap-1 rounded-md border border-transparent px-2 text-ui-caption text-secondary-muted-foreground outline-none transition-colors hover:bg-secondary focus-visible:border-input-accent"
      >
        <Clock size={14} aria-hidden />
        {value} min
        <PencilSimple
          size={14}
          aria-hidden
          className="shrink-0 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
        />
      </button>
    )
  }
  return (
    <div
      onClick={(e) => e.stopPropagation()}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setEditing(false)
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === 'Escape') setEditing(false)
      }}
    >
      <NumberInput
        autoFocus
        aria-label={`Minutes for ${label}`}
        value={value}
        min={1}
        max={120}
        unit={value === 1 ? 'minute' : 'minutes'}
        onValueChange={onChange}
      />
    </div>
  )
}
