import { AskAiToggle, QuestionCard, QuestionEditorCard, RoleTag, Textarea } from '@discuss-ds/ui'
import { blankQuestion } from '../data/seed'
import { QuestionBody } from './questions/QuestionBody'
import { MAX_QUESTION_LENGTH, type Activity, type Question } from '../types'
import type { ActivityAction } from '../state/activityReducer'
import { Button } from '@discuss-ds/ui'
import { Plus } from '@phosphor-icons/react'
import { useState } from 'react'

interface Props {
  activity: Activity
  selectedId: string | null
  onSelect: (id: string | null) => void
  /** Question whose Ask AI toggle is on, if any. */
  askAiId: string | null
  onToggleAskAi: (question: Question, index: number, pressed: boolean) => void
  dispatch: (a: ActivityAction) => void
}

export function Canvas({ activity, selectedId, onSelect, askAiId, onToggleAskAi, dispatch }: Props) {
  const [editingWelcome, setEditingWelcome] = useState(false)

  return (
    <main className="mx-auto flex w-full max-w-[840px] flex-col gap-6 pb-24" onClick={() => onSelect(null)}>
      <div className="mr-10 max-w-200">
        <input
          aria-label="Activity name"
          value={activity.name}
          onChange={(e) => dispatch({ type: 'UPDATE_META', updates: { name: e.target.value } })}
          onClick={(e) => e.stopPropagation()}
          placeholder="Untitled activity"
          className="-mx-2 w-[calc(100%+1rem)] rounded-sm bg-transparent px-2 font-display text-3xl font-semibold text-primary outline-none hover:bg-accent-soft"
        />
        <div className="mt-3 h-0.5 w-[74px] rounded-full bg-accent" />
      </div>

      <section id="welcome" className="mr-10 max-w-200" onClick={(e) => e.stopPropagation()}>
        <QuestionCard className="flex w-full flex-col gap-4 border border-border p-6">
          <div><RoleTag type="secondary">Welcome Message</RoleTag></div>
          {editingWelcome ? (
            <Textarea
              autoFocus
              aria-label="Welcome message"
              rows={6}
              value={activity.welcome}
              onChange={(e) => dispatch({ type: 'UPDATE_META', updates: { welcome: e.target.value } })}
              onBlur={() => setEditingWelcome(false)}
            />
          ) : (
            <button type="button" className="-mx-2 cursor-text whitespace-pre-line rounded-sm px-2 text-left text-base text-card-foreground hover:bg-accent-soft" onClick={() => setEditingWelcome(true)}>
              {activity.welcome || 'Click to write a welcome message'}
            </button>
          )}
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
                    <RoleTag type="secondary" className="bg-none">Inferred</RoleTag>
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
              pressed={question.id === askAiId}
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
