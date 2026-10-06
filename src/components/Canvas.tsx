import { useState } from 'react'
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core'
import { restrictToVerticalAxis } from '@dnd-kit/modifiers'
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { Badge, Button, InlineEdit, QuestionCard } from '@discuss-ds/ui'
import { Plus } from '@phosphor-icons/react'
import { QuestionItem } from './QuestionItem'
import type { Activity, Question } from '../types'
import type { ActivityAction } from '../state/activityReducer'

interface Props {
  activity: Activity
  selectedId: string | null
  onSelect: (id: string | null) => void
  /** Questions whose Ask AI toggle is on. */
  askAiIds: string[]
  onToggleAskAi: (question: Question, index: number, pressed: boolean) => void
  dispatch: (a: ActivityAction) => void
  onAddQuestion: () => void
}

interface SortableProps {
  question: Question
  index: number
  active: boolean
  askAiPressed: boolean
  dispatch: (a: ActivityAction) => void
  onSelect: (id: string | null) => void
  onToggleAskAi: (question: Question, index: number, pressed: boolean) => void
}

/** A question card that can be reordered by its "Question N" tag, with the mouse or the keyboard. */
function SortableQuestion(props: SortableProps) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: props.question.id })
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      // The original slot becomes the placeholder: it moves to where the card will land while the preview follows the pointer.
      className={isDragging ? 'opacity-40' : undefined}
    >
      <QuestionItem {...props} dragHandleProps={{ ref: setActivatorNodeRef, ...attributes, ...listeners }} />
    </div>
  )
}

export function Canvas({ activity, selectedId, onSelect, askAiIds, onToggleAskAi, dispatch, onAddQuestion }: Props) {
  const [draggingId, setDraggingId] = useState<string | null>(null)
  const sensors = useSensors(
    // A short drag distance keeps a plain click on the tag from starting a drag.
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )
  const ids = activity.questions.map((q) => q.id)
  const dragged = activity.questions.find((q) => q.id === draggingId)
  const draggedIndex = dragged ? activity.questions.indexOf(dragged) : -1

  // Selection is left alone while dragging: a selected card grows (counter, footer) and would shift the layout mid-drag.
  const handleDragStart = (event: DragStartEvent) => setDraggingId(String(event.active.id))
  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event
    setDraggingId(null)
    if (!over || active.id === over.id) return
    dispatch({ type: 'MOVE_QUESTION', id: String(active.id), toIndex: ids.indexOf(String(over.id)) })
  }

  const label = (id: unknown) => {
    const i = ids.indexOf(String(id))
    return i >= 0 ? `question ${i + 1}` : 'question'
  }

  return (
    <main className="mx-auto flex w-full max-w-[840px] flex-col gap-6 pb-24" onClick={() => onSelect(null)}>
      <div className="mr-10 max-w-200" onClick={(e) => e.stopPropagation()}>
        <InlineEdit
          className="-ml-3"
          aria-label="Activity name"
          value={activity.name}
          placeholder="Untitled activity"
          onValueChange={(name) => dispatch({ type: 'UPDATE_META', updates: { name } })}
          textClassName="font-display text-3xl font-semibold text-primary"
        />
        <div className="mt-3 h-0.5 w-[74px] rounded-full bg-accent" />
      </div>

      <section
        id="welcome"
        className="mr-10 max-w-200"
        onClick={(e) => {
          e.stopPropagation()
          onSelect('welcome')
        }}
      >
        <QuestionCard className={`flex w-full flex-col gap-4 rounded-xl border p-6 ${selectedId === 'welcome' ? 'border-accent' : 'border-border'}`}>
          <div>
            {/* The tag takes the same accent look as a selected question's number tag. */}
            <Badge type="secondary" className={selectedId === 'welcome' ? 'bg-accent-soft bg-none text-accent-soft-foreground' : undefined}>
              Welcome Message
            </Badge>
          </div>
          <InlineEdit
            multiline
            className="-mx-3 w-auto"
            aria-label="Welcome message"
            value={activity.welcome}
            placeholder="Click to write a welcome message"
            onValueChange={(welcome) => dispatch({ type: 'UPDATE_META', updates: { welcome } })}
            textClassName="whitespace-pre-line"
          />
        </QuestionCard>
      </section>

      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        modifiers={[restrictToVerticalAxis]}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
        onDragCancel={() => setDraggingId(null)}
        accessibility={{
          announcements: {
            onDragStart: ({ active }) => `Picked up ${label(active.id)}. Use the up and down arrow keys to move it, space to drop, escape to cancel.`,
            onDragOver: ({ active, over }) => (over ? `${label(active.id)} is over ${label(over.id)}.` : undefined),
            onDragEnd: ({ active, over }) => (over ? `Dropped ${label(active.id)} at the position of ${label(over.id)}.` : `Dropped ${label(active.id)}.`),
            onDragCancel: ({ active }) => `Cancelled. ${label(active.id)} was not moved.`,
          },
        }}
      >
        <SortableContext items={ids} strategy={verticalListSortingStrategy}>
          <div className="flex flex-col gap-6">
            {activity.questions.map((question, index) => (
              <SortableQuestion
                key={question.id}
                question={question}
                index={index}
                active={question.id === selectedId}
                askAiPressed={askAiIds.includes(question.id)}
                dispatch={dispatch}
                onSelect={onSelect}
                onToggleAskAi={onToggleAskAi}
              />
            ))}
          </div>
        </SortableContext>
        {/* The whole card follows the pointer while dragging. */}
        <DragOverlay>
          {dragged ? (
            <QuestionItem
              overlay
              question={dragged}
              index={draggedIndex}
              active
              askAiPressed={false}
              dispatch={dispatch}
              onSelect={onSelect}
              onToggleAskAi={onToggleAskAi}
            />
          ) : null}
        </DragOverlay>
      </DndContext>

      <div onClick={(e) => e.stopPropagation()}>
        <Button variant="outline" onClick={onAddQuestion}>
          <Plus size={16} /> Add question
        </Button>
      </div>
    </main>
  )
}
