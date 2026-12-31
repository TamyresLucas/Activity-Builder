import { NarrowContext } from '../narrow'
import { Fragment, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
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
import { InlineEdit } from '@discuss-ds/ui'
import type { SettingsSection } from './EditQuestionPanel'
import { MessageCard } from './MessageCard'
import { METHODS } from '../methods'
import { QuestionItem } from './QuestionItem'
import { GhostQuestionCard } from './GhostQuestionCard'
import { MAX_EXIT_LENGTH, MAX_INTRODUCTION_LENGTH, MAX_OPTION_LENGTH, MIN_QUESTION_LENGTH, NAME_LENGTH, type Activity, type Question, type QuestionKind, type ResearchMethod } from '../types'
import type { ReviewProposal } from '../reviewProposal'
import type { ActivityAction } from '../state/activityReducer'

interface Props {
  /** A phone's screen, where the cards fit the width and get their narrow layout. Beside the panels they keep a least width instead (`MIN_CARD`). */
  phone?: boolean
  /** On phones and tablets, what shows between the study's name and the Welcome card: its goal, audience and objectives. */
  intro?: ReactNode
  activity: Activity
  selectedId: string | null
  /** A question shown as selected without its settings open: the one a review step in the chat is about. */
  focusedId?: string | null
  /** The new wording a review step proposes for the focused question: its card shows its text crossed out with this under it, until Apply (Tamy, 2026-12-01). */
  proposal?: ReviewProposal
  /** A phone's review shows one card at a time (Tamy, 2026-12-29): only this question (with the ghost cards its step shows), `welcome`, `goodbye`, or `new` for the question to add. */
  only?: string | null
  onSelect: (id: string | null) => void
  /** Questions whose Ask AI toggle is on. */
  askAiIds: string[]
  onToggleAskAi: (question: Question, index: number, pressed: boolean) => void
  /** Ask AI on the welcome or goodbye card. */
  onToggleAskAiMessage: (id: 'welcome' | 'goodbye', pressed: boolean) => void
  /** Opens the respondent preview. */
  onPreview: () => void
  /** Small windows, where selecting a card doesn't open its settings: each card gets a Settings button. */
  onOpenSettings?: (id: string) => void
  /** Opens a question's settings at one of their sections. */
  onOpenSection?: (id: string, section: SettingsSection) => void
  dispatch: (a: ActivityAction) => void
  onAddQuestion: (index?: number, kind?: QuestionKind) => void
  /** A translation is being edited: only text can change (no reordering, duplicating, deleting or adding questions or choices). */
  locked?: boolean
  /** The thumbs on the Inferred tag of a welcome or goodbye the AI wrote on import: up keeps it, down sends what the researcher wants instead to the AI chat (Tamy, 2026-12-01). */
  onConfirmMessage?: (field: 'welcome' | 'goodbye') => void
  onRejectMessage?: (field: 'welcome' | 'goodbye', wanted: string) => void
}

interface SortableProps {
  question: Question
  method: ResearchMethod
  index: number
  active: boolean
  askAiPressed: boolean
  dispatch: (a: ActivityAction) => void
  onSelect: (id: string | null) => void
  onToggleAskAi: (question: Question, index: number, pressed: boolean) => void
  onAddBelow?: (index: number) => void
  count: number
  locked?: boolean
  narrow?: boolean
  onOpenSettings?: (id: string) => void
  onOpenSection?: (id: string, section: SettingsSection) => void
  proposedText?: string
  proposedOptions?: string[]
  reviewFocused?: boolean
  proposedRemoval?: boolean
  proposedFollowUps?: number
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
      <QuestionItem {...props} dragHandleProps={props.locked ? undefined : { ref: setActivatorNodeRef, ...attributes, ...listeners }} />
    </div>
  )
}

/** The study's column is too tight for the cards' wide layout, on a phone (Tamy, 2026-12-29). Measured on the column: a phone on its side has room for it. */
const NARROW_BELOW = 520
function useNarrow(ref: RefObject<HTMLElement | null>) {
  const [narrow, setNarrow] = useState(false)
  useLayoutEffect(() => {
    // The parent, whose own width doesn't change with the padding the narrow layout drops.
    const column = ref.current?.parentElement
    if (!column) return
    const measure = () => setNarrow(column.offsetWidth > 0 && column.offsetWidth < NARROW_BELOW)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(column)
    return () => observer.disconnect()
  }, [ref])
  return narrow
}

export function Canvas({ phone, intro, activity, selectedId, focusedId, proposal, only, onSelect, askAiIds, onToggleAskAi, onToggleAskAiMessage, onPreview, onOpenSettings, onOpenSection, dispatch, onAddQuestion, locked, onConfirmMessage, onRejectMessage }: Props) {
  const main = useRef<HTMLElement>(null)
  const tight = useNarrow(main)
  const narrow = !!phone && tight
  const [draggingId, setDraggingId] = useState<string | null>(null)
  const sensors = useSensors(
    // A short drag distance keeps a plain click on the tag from starting a drag.
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )
  const ids = activity.questions.map((q) => q.id)
  // The question a review step makes closed, until Apply has made it so.
  const converting = (q: Question) => !!proposal?.convert && proposal.id === q.id && proposal.id === focusedId && !(q.kind === proposal.convert.to && q.text.trim() === proposal.convert.text.trim())
  const added = proposal?.add && proposal.id === 'new' ? activity.questions.find((q) => q.text.trim() === proposal.add!.text.trim()) : undefined
  // The question to add is its own card once Apply has added it. A card that is gone leaves the whole list.
  const onlyId = only === 'new' && added ? added.id : only
  const single = !!onlyId && (['welcome', 'goodbye', 'new'].includes(onlyId) || ids.includes(onlyId))
  const shows = (id: string) => !single || id === onlyId
  const dragged = activity.questions.find((q) => q.id === draggingId)
  const draggedIndex = dragged ? activity.questions.indexOf(dragged) : -1

  // Selection is left alone while dragging (a selected card grows with its counter and footer and would shift the layout mid-drag); the dropped card is selected on drop.
  const handleDragStart = (event: DragStartEvent) => setDraggingId(String(event.active.id))
  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event
    setDraggingId(null)
    // The dropped card becomes the selected one, so keyboard users can see where they are (distinct from hover).
    onSelect(String(active.id))
    if (!over || active.id === over.id) return
    dispatch({ type: 'MOVE_QUESTION', id: String(active.id), toIndex: ids.indexOf(String(over.id)) })
  }

  const label = (id: unknown) => {
    const i = ids.indexOf(String(id))
    return i >= 0 ? `question ${i + 1}` : 'question'
  }

  // Below 1024px 16px, as that button is in the More menu there (Tamy, 2026-12-31).
  // 40px between the cards (and from the welcome card, the last question and the goodbye card): room for the hover Add question button, 4px above and below it, so it
  // shows without moving the cards below (Tamy, 2026-12-07). The name keeps 24px above the welcome card.
  return (
    <NarrowContext value={narrow}>
    <main ref={main} data-narrow={narrow ? '' : undefined} className={`mx-auto flex w-full max-w-[840px] max-lg:max-w-200 flex-col gap-10 max-lg:gap-4 ${single ? 'pb-4' : 'pb-24'}`} onClick={() => onSelect(null)}>
      <div className={`-mb-4 max-lg:mb-2 max-w-200 ${single ? 'hidden' : ''} ${narrow ? '' : 'mr-10 max-lg:mr-0'}`} onClick={(e) => e.stopPropagation()}>
        <InlineEdit
          variant="question"
          className="-mx-3 w-auto"
          aria-label="Study name"
          value={activity.name}
          placeholder="Untitled study"
          minLength={NAME_LENGTH.min}
          maxLength={NAME_LENGTH.max}
          showLimits
          onValueChange={(name) => dispatch({ type: 'UPDATE_META', updates: { name } })}
          textClassName="text-heading-h1 text-primary"
        />
        <div className="mt-3 h-0.5 w-[74px] rounded-full bg-accent" />
      </div>

      {/* On phones, and on tablets since 2026-12-30, the study's research goal, audience profile and learning objectives (Tamy, 2026-12-29). A click in them is theirs: it doesn't clear the selection. */}
      {intro && !single && <div className={narrow ? '' : 'mr-10 max-lg:mr-0'} onClick={(e) => e.stopPropagation()}>{intro}</div>}

      {shows('welcome') && <MessageCard
        id="welcome"
        label="Welcome Screen"
        minutes={METHODS[activity.method].perQuestionTime ? activity.welcomeMinutes : undefined}
        onMinutesChange={(welcomeMinutes) => dispatch({ type: 'UPDATE_META', updates: { welcomeMinutes } })}
        title={activity.welcomeTitle}
        titlePlaceholder="Click to write the welcome header"
        value={activity.welcome}
        minLength={MIN_QUESTION_LENGTH}
        maxLength={MAX_INTRODUCTION_LENGTH}
        titleMaxLength={MAX_OPTION_LENGTH}
        placeholder="Click to write a welcome screen"
        selected={selectedId === 'welcome'}
        askAiPressed={askAiIds.includes('welcome')}
        onPreview={onPreview}
        narrow={narrow}
        onToggleAskAi={(pressed) => onToggleAskAiMessage('welcome', pressed)}
        onAddBelow={locked || single ? undefined : () => onAddQuestion(0)}
        onSelect={() => onSelect('welcome')}
        onTitleChange={(welcomeTitle) => dispatch({ type: 'UPDATE_META', updates: { welcomeTitle } })}
        onChange={(welcome) => dispatch({ type: 'UPDATE_META', updates: { welcome } })}
        onConfirmInferred={activity.importedFrom && activity.inferred?.includes('welcome') ? () => (onConfirmMessage ? onConfirmMessage('welcome') : dispatch({ type: 'UPDATE_META', updates: { inferred: activity.inferred?.filter((f) => f !== 'welcome') } })) : undefined}
        onRejectInferred={onRejectMessage && ((wanted) => onRejectMessage('welcome', wanted))}
        proofread={!locked}
      />}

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
          <div className={single && !ids.includes(onlyId!) ? 'hidden' : 'flex flex-col gap-10 max-lg:gap-4'}>
            {activity.questions.map((question, index) => (
              <Fragment key={question.id}>
              {/* A question the review makes closed shows as it would be, in its place (Tamy, 2026-12-01); the card itself stays mounted, hidden, for the drag list. */}
              {converting(question) && proposal?.convert && (
                <GhostQuestionCard id={`question-${question.id}-preview`} tag={`Question ${index + 1}`} kind={proposal.convert.to} text={proposal.convert.text} options={proposal.convert.options} before={question.text} method={activity.method} />
              )}
              <div className={converting(question) || !shows(question.id) ? 'hidden' : 'contents'}>
              <SortableQuestion
                question={question}
                method={activity.method}
                index={index}
                active={question.id === selectedId || question.id === focusedId}
                proposedText={proposal && proposal.id === question.id && proposal.id === focusedId ? proposal.text : undefined}
                proposedOptions={proposal && proposal.id === question.id && proposal.id === focusedId ? proposal.options : undefined}
                reviewFocused={question.id === focusedId}
                proposedFollowUps={proposal && proposal.id === question.id && proposal.id === focusedId ? proposal.followUps : undefined}
                proposedRemoval={!!proposal && proposal.id === question.id && proposal.id === focusedId && !!proposal.remove}
                askAiPressed={askAiIds.includes(question.id)}
                dispatch={dispatch}
                onSelect={onSelect}
                onToggleAskAi={onToggleAskAi}
                onAddBelow={single ? undefined : (i) => onAddQuestion(i + 1)}
                count={activity.questions.length}
                locked={locked}
                onOpenSettings={onOpenSettings}
                onOpenSection={onOpenSection}
              />
              </div>
              {/* The second half of a question the review splits, as a ghost card right below it until the review ends (Tamy, 2026-12-01). */}
              {proposal?.add && proposal.id === question.id && proposal.id === focusedId && <GhostQuestionCard kind={proposal.add.kind} text={proposal.add.text} options={proposal.add.options} method={activity.method} />}
              </Fragment>
            ))}
          </div>
        </SortableContext>
        {/* The whole card follows the pointer while dragging. */}
        <DragOverlay>
          {dragged ? (
            <QuestionItem
              overlay
              question={dragged}
              method={activity.method}
              index={draggedIndex}
              active
              askAiPressed={false}
              locked={locked}
              count={activity.questions.length}
              dispatch={dispatch}
              onSelect={onSelect}
              onToggleAskAi={onToggleAskAi}
              onAddBelow={() => {}}
            />
          ) : null}
        </DragOverlay>
      </DndContext>

      {/* A question the review recommends adding, as a ghost card where Apply adds it (Tamy, 2026-12-01). */}
      {/* Gone once Apply has added it (the review may still be open). */}
      {proposal?.add && proposal.id === 'new' && !added && <GhostQuestionCard kind={proposal.add.kind} text={proposal.add.text} options={proposal.add.options} method={activity.method} />}

      {/* No Add question button under the questions (Tamy, 2026-12-04): the button under each hovered card, and the Outline's Add Question, add one. Below 1024px the More menu
          of each question and of the Welcome card adds one below it (Tamy, 2026-12-31). */}

      {shows('goodbye') && <MessageCard
        id="goodbye"
        label="Goodbye Message"
        minutes={METHODS[activity.method].perQuestionTime ? activity.goodbyeMinutes : undefined}
        onMinutesChange={(goodbyeMinutes) => dispatch({ type: 'UPDATE_META', updates: { goodbyeMinutes } })}
        note={activity.redirectUrl ? `Not shown: respondents are redirected to ${activity.redirectUrl}.` : undefined}
        title={activity.goodbyeTitle}
        titlePlaceholder="Click to write the goodbye header"
        value={activity.goodbye}
        minLength={MIN_QUESTION_LENGTH}
        maxLength={MAX_EXIT_LENGTH}
        titleMaxLength={MAX_OPTION_LENGTH}
        placeholder="Click to write a goodbye message"
        selected={selectedId === 'goodbye'}
        askAiPressed={askAiIds.includes('goodbye')}
        onPreview={onPreview}
        narrow={narrow}
        onOpenSettings={onOpenSettings && (() => onOpenSettings('goodbye'))}
        onToggleAskAi={(pressed) => onToggleAskAiMessage('goodbye', pressed)}
        onSelect={() => onSelect('goodbye')}
        onTitleChange={(goodbyeTitle) => dispatch({ type: 'UPDATE_META', updates: { goodbyeTitle } })}
        onChange={(goodbye) => dispatch({ type: 'UPDATE_META', updates: { goodbye } })}
        onConfirmInferred={activity.importedFrom && activity.inferred?.includes('goodbye') ? () => (onConfirmMessage ? onConfirmMessage('goodbye') : dispatch({ type: 'UPDATE_META', updates: { inferred: activity.inferred?.filter((f) => f !== 'goodbye') } })) : undefined}
        onRejectInferred={onRejectMessage && ((wanted) => onRejectMessage('goodbye', wanted))}
        proofread={!locked}
      />}
    </main>
    </NarrowContext>
  )
}
