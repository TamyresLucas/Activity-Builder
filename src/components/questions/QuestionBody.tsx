import { useState } from 'react'
import { Button, InlineEdit, OpenEndAnswer, QuestionOption, QuestionOptionEditor, RadioGroup, RankList, RatingScale } from '@discuss-ds/ui'
import { Check, Link } from '@phosphor-icons/react'
import { METHODS } from '../../methods'
import { MAX_CHOICES, type Question, type ResearchMethod } from '../../types'

interface Props {
  question: Question
  /** Decides whether the editor shows an answer field for open-ended types. */
  method: ResearchMethod
  onChange: (updates: Partial<Question>) => void
  /** Respondent preview: answers can be typed into. */
  preview?: boolean
}

/** Renders the respondent-facing answer area for each question kind. */
export function QuestionBody({ question, method, onChange, preview }: Props) {
  const [ranking, setRanking] = useState<string[] | null>(null)
  const { kind, options } = question

  if (kind === 'screen-recording') {
    return (
      <div className="flex flex-col items-start gap-4">
        {question.url && <CopyLinkButton url={question.url} />}
        {(preview || METHODS[method].responseField) && (
          <OpenEndAnswer readOnly={!preview} tabIndex={preview ? undefined : -1} placeholder="Write your answer" maxLength={2000} />
        )}
      </div>
    )
  }

  if (kind === 'open-end') {
    if (!preview && !METHODS[method].responseField) return null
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

  // Choice and ranking questions on the canvas: quiet rows (radio/checkbox indicator, or handle and position for ranking)
  // that become the editor on hover.
  if (!preview && (kind === 'select-one' || kind === 'select-multiple' || kind === 'ranking')) {
    return (
      <div className="flex flex-col gap-2">
        {options.map((label, i) => (
          <QuestionOptionEditor
            key={i}
            kind={kind === 'ranking' ? 'rank' : kind === 'select-one' ? 'radio' : 'checkbox'}
            rank={i + 1}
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

/** Copies the question's URL; the label flips to "Copied" for a moment. */
function CopyLinkButton({ url }: { url: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <Button
      type="button"
      variant="outline"
      onClick={(e) => {
        e.stopPropagation()
        void navigator.clipboard?.writeText(url).then(() => {
          setCopied(true)
          setTimeout(() => setCopied(false), 1500)
        })
      }}
    >
      {copied ? <Check size={16} aria-hidden /> : <Link size={16} aria-hidden />}
      {copied ? 'Copied' : 'Copy link'}
    </Button>
  )
}
