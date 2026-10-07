import { Badge, InlineEdit, QuestionCard } from '@discuss-ds/ui'

interface Props {
  /** Anchor id, also used to scroll to the card. */
  id: 'welcome' | 'goodbye'
  label: string
  title: string
  titlePlaceholder: string
  value: string
  placeholder: string
  selected: boolean
  onSelect: () => void
  onTitleChange: (title: string) => void
  onChange: (value: string) => void
}

/** The welcome and goodbye cards: a tagged, editable header (the question-text style) over an editable paragraph that can be selected like a question. */
export function MessageCard({ id, label, title, titlePlaceholder, value, placeholder, selected, onSelect, onTitleChange, onChange }: Props) {
  return (
    <section
      id={id}
      className="mr-10 max-w-200"
      onClick={(e) => {
        e.stopPropagation()
        onSelect()
      }}
    >
      <QuestionCard className={`flex w-full flex-col gap-4 rounded-xl border p-6 ${selected ? 'border-accent' : 'border-border'}`}>
        <div>
          {/* The tag takes the same accent look as a selected question's number tag. */}
          <Badge type="secondary" className={selected ? 'bg-accent-soft bg-none text-accent-soft-foreground' : undefined}>
            {label}
          </Badge>
        </div>
        {/* The header is the same editable text the question cards use for their question. */}
        <InlineEdit
          variant="question"
          multiline
          selected={selected}
          className="-mx-3 w-auto"
          aria-label={`${label} header`}
          value={title}
          placeholder={titlePlaceholder}
          onValueChange={onTitleChange}
          textClassName="text-heading-h4"
        />
        <InlineEdit
          multiline
          className="-mx-3 w-auto"
          aria-label={label}
          value={value}
          placeholder={placeholder}
          onValueChange={onChange}
          textClassName="whitespace-pre-line"
        />
      </QuestionCard>
    </section>
  )
}
