import { useState } from 'react'
import { InlineEdit, OpenEndAnswer, QuestionOption, QuestionOptionEditor, RadioGroup, RankList, RatingScale } from '@discuss-ds/ui'
import { MAX_CHOICES, type Question } from '../../types'

interface Props {
  question: Question
  /** Editing the selected card: choices become editable. */
  active: boolean
  onChange: (updates: Partial<Question>) => void
  /** Respondent preview: answers can be typed into. */
  preview?: boolean
}

/** Renders the respondent-facing answer area for each question kind. */
export function QuestionBody({ question, active, onChange, preview }: Props) {
  const [ranking, setRanking] = useState<string[] | null>(null)
  const { kind, options } = question

  if (kind === 'open-end') {
    return <OpenEndAnswer readOnly={!preview} tabIndex={preview ? undefined : -1} placeholder="Write your answer" maxLength={2000} />
  }

  if (kind === 'rating') {
    const { max, lowLabel, highLabel } = question.rating
    if (preview) return <RatingScale max={max} lowLabel={lowLabel} highLabel={highLabel} />
    // RatingScale hides its caption row from assistive tech, so the editable captions live outside it.
    const caption = (which: 'lowLabel' | 'highLabel', value: string, ariaLabel: string, className: string, textClassName = '') => (
      <InlineEdit
        className={className}
        aria-label={ariaLabel}
        value={value}
        placeholder={which === 'lowLabel' ? 'Low label' : 'High label'}
        onValueChange={(next) => onChange({ rating: { ...question.rating, [which]: next } })}
        textClassName={`text-ui-caption text-secondary-muted-foreground ${textClassName}`}
      />
    )
    return (
      <div className="flex w-full max-w-150 flex-col gap-2">
        <RatingScale max={max} />
        <div className="flex justify-between">
          {caption('lowLabel', lowLabel, 'Low label', '-ml-3')}
          {/* Right-aligned: the pencil goes on the left so the text lines up with the last point. */}
          {caption('highLabel', highLabel, 'High label', '-mr-3', 'flex-row-reverse')}
        </div>
      </div>
    )
  }

  // Choice questions on the canvas: quiet rows with the radio/checkbox indicator that become the editor on hover.
  if (!preview && (kind === 'select-one' || kind === 'select-multiple')) {
    return (
      <div className="flex flex-col gap-2">
        {options.map((label, i) => (
          <QuestionOptionEditor
            key={i}
            kind={kind === 'select-one' ? 'radio' : 'checkbox'}
            label={label}
            onLabelChange={(next) => onChange({ options: options.map((o, j) => (j === i ? next : o)) })}
            onRemove={options.length > 1 ? () => onChange({ options: options.filter((_, j) => j !== i) }) : undefined}
            onAdd={() => options.length < MAX_CHOICES && onChange({ options: [...options.slice(0, i + 1), `Option ${options.length + 1}`, ...options.slice(i + 1)] })}
          />
        ))}
      </div>
    )
  }

  if (active) {
    return (
      <div className="flex flex-col gap-2">
        {options.map((label, i) => (
          <QuestionOptionEditor
            key={i}
            label={label}
            onLabelChange={(next) => onChange({ options: options.map((o, j) => (j === i ? next : o)) })}
            onRemove={options.length > 1 ? () => onChange({ options: options.filter((_, j) => j !== i) }) : undefined}
            onAdd={() => options.length < MAX_CHOICES && onChange({ options: [...options.slice(0, i + 1), `Option ${options.length + 1}`, ...options.slice(i + 1)] })}
          />
        ))}
      </div>
    )
  }

  if (kind === 'ranking') {
    // Preview-only reordering: the author's option order is not changed by dragging.
    const order = ranking ?? options.map((_, i) => String(i))
    return (
      <RankList
        items={order.map((id) => ({ id, label: options[Number(id)] }))}
        onItemsChange={(items) => setRanking(items.map((x) => x.id))}
      />
    )
  }

  if (kind === 'select-multiple') {
    return (
      <div className="flex flex-col gap-2">
        {options.map((label, i) => (
          <QuestionOption key={i} kind="checkbox" label={label} />
        ))}
      </div>
    )
  }

  return (
    <RadioGroup className="flex flex-col gap-2">
      {options.map((label, i) => (
        <QuestionOption key={i} value={String(i)} label={label} />
      ))}
    </RadioGroup>
  )
}
