import type { ComponentPropsWithRef } from 'react'
import { AskAiToggle, Badge, QuestionEditorCard } from '@discuss-ds/ui'
import { QuestionBody } from './questions/QuestionBody'
import { MAX_CHOICES, MAX_QUESTION_LENGTH, type Question } from '../types'
import type { ActivityAction } from '../state/activityReducer'

interface Props {
  question: Question
  /** 0-based position, shown as the question number. */
  index: number
  active: boolean
  askAiPressed: boolean
  dispatch: (a: ActivityAction) => void
  onSelect: (id: string | null) => void
  onToggleAskAi: (question: Question, index: number, pressed: boolean) => void
  /** Makes the "Question N" tag a drag handle (see the design system's QuestionHeader). */
  dragHandleProps?: ComponentPropsWithRef<'span'>
  /** Rendered inside the drag preview: same card, not interactive, no duplicate id. */
  overlay?: boolean
}

/** One question card on the canvas, with its Ask AI toggle in the column the card reserves beside it. */
export function QuestionItem({ question, index, active, askAiPressed, dispatch, onSelect, onToggleAskAi, dragHandleProps, overlay }: Props) {
  const choices = question.options.length
  const canAddChoice = choices > 0 && question.kind !== 'rating'
  return (
    <section
      id={overlay ? undefined : `question-${question.id}`}
      className={`group/ask relative pr-10 ${overlay ? 'pointer-events-none cursor-grabbing' : ''}`}
      onClick={(e) => {
        e.stopPropagation()
        onSelect(question.id)
      }}
    >
      <QuestionEditorCard
        number={index + 1}
        title={question.text}
        onTitleChange={(text) => dispatch({ type: 'UPDATE_QUESTION', id: question.id, updates: { text } })}
        active={active}
        maxLength={MAX_QUESTION_LENGTH}
        dragHandleProps={dragHandleProps}
        onDuplicate={() => dispatch({ type: 'DUPLICATE_QUESTION', id: question.id })}
        onDelete={() => {
          dispatch({ type: 'DELETE_QUESTION', id: question.id })
          if (active) onSelect(null)
        }}
        countLabel={choices ? `${choices}/${MAX_CHOICES} choices` : undefined}
        onAdd={
          canAddChoice && choices < MAX_CHOICES
            ? () => dispatch({ type: 'UPDATE_QUESTION', id: question.id, updates: { options: [...question.options, `Option ${choices + 1}`] } })
            : undefined
        }
        note={
          question.note ? (
            <div className="flex flex-col items-start gap-1 px-2">
              <Badge type="secondary" className="bg-none">Inferred</Badge>
              <p>{question.note}</p>
            </div>
          ) : undefined
        }
      >
        <QuestionBody
          question={question}
          active={active}
          onChange={(updates) => dispatch({ type: 'UPDATE_QUESTION', id: question.id, updates })}
        />
      </QuestionEditorCard>
      {!overlay && (
        <AskAiToggle
          type="action"
          pressed={askAiPressed}
          onPressedChange={(pressed) => onToggleAskAi(question, index, pressed)}
          onClick={(e) => e.stopPropagation()}
          className="absolute right-0 top-0 opacity-0 transition-opacity group-hover/ask:opacity-100 group-focus-within/ask:opacity-100 focus-visible:opacity-100 data-[state=on]:opacity-100"
        />
      )}
    </section>
  )
}
