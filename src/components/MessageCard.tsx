import { Eye } from '@phosphor-icons/react'
import { AskAiToggle, Badge, Button, InlineEdit, QuestionCard } from '@discuss-ds/ui'

interface Props {
  /** Anchor id, also used to scroll to the card. */
  id: 'welcome' | 'goodbye'
  label: string
  title: string
  titlePlaceholder: string
  value: string
  placeholder: string
  selected: boolean
  askAiPressed: boolean
  onSelect: () => void
  onPreview: () => void
  onToggleAskAi: (pressed: boolean) => void
  onTitleChange: (title: string) => void
  onChange: (value: string) => void
}

/** The welcome and goodbye cards: a tagged, editable header (the question-text style) over an editable paragraph that can be selected like a question. */
export function MessageCard({ id, label, title, titlePlaceholder, value, placeholder, selected, askAiPressed, onSelect, onPreview, onToggleAskAi, onTitleChange, onChange }: Props) {
  return (
    <section
      id={id}
      className="group/ask relative pr-10"
      onClick={(e) => {
        e.stopPropagation()
        onSelect()
      }}
    >
      <QuestionCard className={`flex w-full flex-col gap-4 rounded-xl border p-6 ${selected ? 'border-accent' : 'border-border'}`}>
        <div className="group/header flex items-center justify-between">
          {/* The tag takes the same accent look as a selected question's number tag. */}
          <Badge type="secondary" className={selected ? 'bg-accent-soft bg-none text-accent-soft-foreground' : undefined}>
            {label}
          </Badge>
          {/* Same reveal as a question's header actions; no duplicate or delete here. */}
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={`Preview ${label.toLowerCase()}`}
            onClick={onPreview}
            className="opacity-0 transition-opacity group-focus-within/header:opacity-100 group-hover/header:opacity-100"
          >
            <Eye size={16} aria-hidden />
          </Button>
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
      <AskAiToggle
        type="action"
        pressed={askAiPressed}
        onPressedChange={onToggleAskAi}
        onClick={(e) => e.stopPropagation()}
        className="absolute right-0 top-0 opacity-0 transition-opacity group-hover/ask:opacity-100 group-focus-within/ask:opacity-100 focus-visible:opacity-100 data-[state=on]:opacity-100"
      />
    </section>
  )
}
