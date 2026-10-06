import { AskAiToggle, Badge, InlineEdit, QuestionCard, QuestionEditorCard } from '@discuss-ds/ui'
import { blankQuestion } from '../data/seed'
import { QuestionBody } from './questions/QuestionBody'
import { MAX_QUESTION_LENGTH, type Activity, type Question } from '../types'
import type { ActivityAction } from '../state/activityReducer'
import { Button } from '@discuss-ds/ui'
import { Plus } from '@phosphor-icons/react'

interface Props {
  activity: Activity
  selectedId: string | null
  onSelect: (id: string | null) => void
  /** Questions whose Ask AI toggle is on. */
  askAiIds: string[]
  onToggleAskAi: (question: Question, index: number, pressed: boolean) => void
  dispatch: (a: ActivityAction) => void
}

export function Canvas({ activity, selectedId, onSelect, askAiIds, onToggleAskAi, dispatch }: Props) {
  return (
    <main className="mx-auto flex w-full max-w-[840px] flex-col gap-6 pb-24" onClick={() => onSelect(null)}>
      <div className="mr-10 max-w-200" onClick={(e) => e.stopPropagation()}>
        <InlineEdit
          className="-mx-2"
          aria-label="Activity name"
          value={activity.name}
          placeholder="Untitled activity"
          onValueChange={(name) => dispatch({ type: 'UPDATE_META', updates: { name } })}
          textClassName="font-display text-3xl font-semibold text-primary"
        />
        <div className="mt-3 h-0.5 w-[74px] rounded-full bg-accent" />
      </div>

      <section id="welcome" className="mr-10 max-w-200" onClick={(e) => e.stopPropagation()}>
        <QuestionCard className="flex w-full flex-col gap-4 border border-border p-6">
          <div><Badge type="secondary">Welcome Message</Badge></div>
          <InlineEdit
            multiline
            className="-mx-2"
            aria-label="Welcome message"
            value={activity.welcome}
            placeholder="Click to write a welcome message"
            onValueChange={(welcome) => dispatch({ type: 'UPDATE_META', updates: { welcome } })}
            textClassName="whitespace-pre-line"
          />
        </QuestionCard>
      </section>

      {activity.questions.map((question, index) => {
        const active = question.id === selectedId
        return (
          <section
            key={question.id}
            id={`question-${question.id}`}
            className="group/ask relative pr-10 [&_textarea.text-heading-h4]:rounded-sm [&_textarea.text-heading-h4:hover]:bg-accent-soft"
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
              onDuplicate={() => dispatch({ type: 'DUPLICATE_QUESTION', id: question.id })}
              onDelete={() => {
                dispatch({ type: 'DELETE_QUESTION', id: question.id })
                if (active) onSelect(null)
              }}
              countLabel={question.options.length ? `${question.options.length} choices` : undefined}
              onAdd={question.options.length && question.kind !== 'rating' ? () => dispatch({ type: 'UPDATE_QUESTION', id: question.id, updates: { options: [...question.options, `Option ${question.options.length + 1}`] } }) : undefined}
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
            {/* Sits in the column the card reserves for its Ask AI button; stays visible while on. */}
            <AskAiToggle
              type="action"
              pressed={askAiIds.includes(question.id)}
              onPressedChange={(pressed) => onToggleAskAi(question, index, pressed)}
              onClick={(e) => e.stopPropagation()}
              className="absolute right-0 top-0 opacity-0 transition-opacity group-hover/ask:opacity-100 group-focus-within/ask:opacity-100 focus-visible:opacity-100 data-[state=on]:opacity-100"
            />
          </section>
        )
      })}

      <div onClick={(e) => e.stopPropagation()}>
        <Button
          variant="outline"
          onClick={() => {
            const question = blankQuestion()
            dispatch({ type: 'ADD_QUESTION', question })
            onSelect(question.id)
          }}
        >
          <Plus size={16} /> Add question
        </Button>
      </div>
    </main>
  )
}
