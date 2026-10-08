import { useState } from 'react'
import { NumberInput } from '@discuss-ds/ui'
import { Clock } from '@phosphor-icons/react'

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
        className="inline-flex h-6 items-center gap-1 rounded-sm px-2 text-ui-caption text-secondary-muted-foreground transition-colors hover:bg-accent-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        <Clock size={14} aria-hidden />
        {value} min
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
