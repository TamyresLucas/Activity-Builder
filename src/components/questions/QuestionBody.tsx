import { Fragment, useLayoutEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react'
import { DndContext, DragOverlay, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent, type DragStartEvent } from '@dnd-kit/core'
import { restrictToVerticalAxis } from '@dnd-kit/modifiers'
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { Button, FileUploadItem, FileUploadZone, InlineEdit, OpenEndAnswer, QuestionOption, QuestionOptionEditor, RadioGroup, RatingScale, DiffText } from '@discuss-ds/ui'
import { Check, FileText, Image, Link, VideoCamera } from '@phosphor-icons/react'
import { METHODS } from '../../methods'
import { useNarrowCard } from '../../narrow'
import { markProps, useProofread } from '../../proofread'
import { listRows, type ListRow } from '../../wordDiff'
import { videoMinutesOf, MAX_CHOICES, MAX_OPTION_LENGTH, MIN_CHOICES, MIN_OPTION_LENGTH, isUploadKind, taskInstructions, type Question, type QuestionKind, type ResearchMethod } from '../../types'
import { isPhone, isTablet, useWindowWidth } from '../../narrowPanels'
import { OptionMoreMenu } from './OptionMoreMenu'

interface Props {
  question: Question
  /** Decides whether the editor shows an answer field for open-ended types. */
  method: ResearchMethod
  onChange: (updates: Partial<Question>) => void
  /** Respondent preview: answers can be typed into. */
  preview?: boolean
  /** The structure can't change (a translation is being edited): option text is editable, but options can't be added, removed or reordered. */
  locked?: boolean
  /** New answer options a review step proposes (Tamy, 2026-12-01): the options it drops are shown crossed out, the ones it adds in green, until Apply. */
  proposedOptions?: string[]
}

/** Renders the respondent-facing answer area for each question kind. */
export function QuestionBody({ question, method, onChange, preview, locked, proposedOptions }: Props) {
  const proofread = useProofread()
  const narrow = useNarrowCard()
  const { kind, options } = question
  // Typos, repeated punctuation, placeholders and sentence case are underlined in each answer option while it is not being edited.
  const markFor = (i: number) => markProps(proofread, `o:${question.id}:${i}`, options[i], (next) => onChange({ options: options.map((o, j) => (j === i ? next : o)) }), !locked)

  if (isUploadKind(kind)) return <UploadAnswer kind={kind} preview={preview} videoMinutes={videoMinutesOf(question)} />

  if (kind === 'screen-recording') {
    // With no link and no answer field there is nothing to show: render nothing, as an open end does, so the card's gap is not doubled (Tamy, 2026-11-25).
    const answerField = preview || METHODS[method].responseField
    return (
      <div className="flex flex-col items-start gap-4">
        {/* The instructions under the task, the same inline paragraph editor as the welcome message (Tamy, 2026-12-18). */}
        <InlineEdit
          multiline
          className="-mx-3 w-[calc(100%+1.5rem)]"
          aria-label="Task instructions"
          value={taskInstructions(question)}
          placeholder="Instructions for the task"
          maxLength={500}
          disabled={preview}
          onValueChange={(instructions) => onChange({ instructions })}
          {...markProps(proofread, `i:${question.id}`, taskInstructions(question), (instructions) => onChange({ instructions }), !locked)}
        />
        {question.url && <CopyLinkButton url={question.url} />}
        {answerField && (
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

  // Choice questions on the canvas: quiet rows (radio/checkbox indicator)
  // that become the editor on hover.
  if (!preview && (kind === 'select-one' || kind === 'select-multiple')) {
    if (locked) {
      return (
        <div className="flex flex-col gap-2">
          {options.map((text, i) => (
            <QuestionOptionEditor
              key={i}
              // In a narrow card the text wraps until it is edited (Tamy, 2026-12-29).
              wrap={narrow}
              kind={OPTION_KIND[kind]}
              rank={i + 1}
              label={text}
              locked
              placeholder={`Option ${i + 1}`}
              placeholderTone="regular"
              minLength={MIN_OPTION_LENGTH}
              maxLength={MAX_OPTION_LENGTH}
              onLabelChange={(next) => onChange({ options: options.map((o, j) => (j === i ? next : o)) })}
            />
          ))}
        </div>
      )
    }
    return <EditableOptions kind={kind} options={options} onChange={(next) => onChange({ options: next })} markFor={markFor} proposed={proposedOptions ? listRows(options, proposedOptions) : undefined} />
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

const OPTION_KIND = { 'select-one': 'radio', 'select-multiple': 'checkbox' } as const

interface OptionRowProps {
  id: string
  kind: keyof typeof OPTION_KIND
  label: string
  position: number
  onLabelChange: (label: string) => void
  onRemove: () => void
  removeDisabled?: boolean
  onAdd: () => void
  addDisabled?: boolean
  /** How many options there are, and moving this one a place up or down. */
  count: number
  onMove: (by: -1 | 1) => void
  marks?: ComponentProps<typeof QuestionOptionEditor>['marks']
  onMarkApply?: ComponentProps<typeof QuestionOptionEditor>['onMarkApply']
  onMarkDismiss?: ComponentProps<typeof QuestionOptionEditor>['onMarkDismiss']
}

/** One answer option of a choice question, reorderable by its grip with the mouse or the keyboard. */
function SortableOption({ id, kind, label, position, onLabelChange, onRemove, removeDisabled, onAdd, addDisabled, count, onMove, marks, onMarkApply, onMarkDismiss }: OptionRowProps) {
  const narrow = useNarrowCard()
  const windowWidth = useWindowWidth()
  const inMenu = isPhone(windowWidth) || isTablet(windowWidth)
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id })
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      // Same ghost as a dragged question card: the original slot becomes the placeholder while a copy follows the pointer.
      className={`${isDragging ? 'opacity-40' : ''} ${inMenu ? 'flex items-center gap-1' : ''}`}
      data-option-menu={inMenu ? '' : undefined}
    >
      <QuestionOptionEditor
        wrap={narrow}
        kind={OPTION_KIND[kind]}
        rank={position}
        label={label}
        // An empty option shows where it stands in the list: Option 1, Option 2 …
        placeholder={`Option ${position}`}
        placeholderTone="regular"
        // Guardrail: the text is saved on Enter or when leaving the field, and only within these limits.
        minLength={MIN_OPTION_LENGTH}
        maxLength={MAX_OPTION_LENGTH}
        dragHandleProps={{ ref: setActivatorNodeRef, ...attributes, ...listeners }}
        onLabelChange={onLabelChange}
        onRemove={onRemove}
        removeDisabled={removeDisabled}
        onAdd={onAdd}
        addDisabled={addDisabled}
        marks={marks}
        onMarkApply={onMarkApply}
        onMarkDismiss={onMarkDismiss}
      />
      {inMenu && <OptionMoreMenu position={position} count={count} onMove={onMove} onAdd={onAdd} addDisabled={addDisabled} onRemove={onRemove} removeDisabled={removeDisabled} />}
    </div>
  )
}

/**
 * One option row under a review step's proposal (Tamy, 2026-12-01): removed, it is crossed out (index.css, [data-option-removed]); replaced, its card shows the diff ("18 ~~to 25~~ –24")
 * over its own text, which is hidden ([data-option-changed]), placed where the option's input sits.
 */
function ChangedOption({ to, from, removed, children }: { to?: string; from: string; removed: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const [box, setBox] = useState<{ left: number; top: number; width: number; height: number } | null>(null)
  useLayoutEffect(() => {
    const input = to === undefined ? null : ref.current?.querySelector('input')
    if (!input || !ref.current) return setBox(null)
    const outer = ref.current.getBoundingClientRect()
    const r = input.getBoundingClientRect()
    setBox({ left: r.left - outer.left, top: r.top - outer.top, width: r.width, height: r.height })
  }, [to, from])
  return (
    <div ref={ref} className="relative" data-option-removed={removed ? '' : undefined} data-option-changed={to !== undefined ? '' : undefined}>
      {children}
      {to !== undefined && box && (
        <div className="pointer-events-none absolute flex items-center overflow-hidden text-body-base text-surface-foreground" style={box}>
          <DiffText before={from} after={to} className="truncate whitespace-nowrap" />
        </div>
      )}
    </div>
  )
}

let nextOptionId = 0
const newOptionId = () => `option-${nextOptionId++}`

/**
 * The editable option rows of a choice question: drag a row by its grip to reorder, or focus the grip and use the arrow keys.
 * Each row keeps its own id as options move, so the copy that follows the pointer lands on the option's new place when it is dropped.
 */
function EditableOptions({ kind, options, onChange, markFor, proposed }: { kind: keyof typeof OPTION_KIND; options: string[]; onChange: (options: string[]) => void; markFor: (index: number) => ReturnType<typeof markProps>; proposed?: ListRow[] }) {
  const narrow = useNarrowCard()
  // A review step's proposed options, by current option: changed (its diff shows in its own card), removed, and the new ones that follow it (index -1: before the first).
  const changeTo = new Map<number, string>()
  const removed = new Set<number>()
  const addedAfter = new Map<number, string[]>()
  let at = -1
  for (const row of proposed ?? []) {
    if (row.kind === 'ins') addedAfter.set(at, [...(addedAfter.get(at) ?? []), row.text])
    else {
      at = row.index
      if (row.kind === 'change') changeTo.set(row.index, row.to)
      if (row.kind === 'del') removed.add(row.index)
    }
  }
  const addedRows = (after: number) =>
    (addedAfter.get(after) ?? []).map((text, k) => (
      <div key={`added-${after}-${k}`} data-option-added="">
        <QuestionOptionEditor wrap={narrow} kind={OPTION_KIND[kind]} rank={after + 2 + k} label={text} locked placeholder="" placeholderTone="regular" onLabelChange={() => undefined} />
      </div>
    ))
  const [dragging, setDragging] = useState<string | null>(null)
  const [stored, setStored] = useState<string[]>(() => options.map(newOptionId))
  // Options changed from outside (another panel, the AI): give any rows that no longer line up fresh ids.
  const ids = stored.length === options.length ? stored : options.map((_, i) => stored[i] ?? newOptionId())
  if (ids !== stored) setStored(ids)
  const sensors = useSensors(
    // A short drag distance keeps a plain click on the grip from starting a drag.
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )
  const move = (from: number, to: number) => {
    setStored(arrayMove(ids, from, to))
    onChange(arrayMove(options, from, to))
  }
  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    setDragging(null)
    if (!over || active.id === over.id) return
    move(ids.indexOf(String(active.id)), ids.indexOf(String(over.id)))
  }
  const remove = (i: number) => {
    setStored(ids.filter((_, j) => j !== i))
    onChange(options.filter((_, j) => j !== i))
  }
  const add = (i: number) => {
    if (options.length >= MAX_CHOICES) return
    setStored([...ids.slice(0, i + 1), newOptionId(), ...ids.slice(i + 1)])
    onChange([...options.slice(0, i + 1), '', ...options.slice(i + 1)])
  }
  const label = (id: unknown) => `option ${ids.indexOf(String(id)) + 1}`
  const draggedIndex = dragging === null ? -1 : ids.indexOf(dragging)
  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      modifiers={[restrictToVerticalAxis]}
      onDragStart={(event: DragStartEvent) => setDragging(String(event.active.id))}
      onDragEnd={handleDragEnd}
      onDragCancel={() => setDragging(null)}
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
        <div className="flex flex-col gap-2">
          {addedRows(-1)}
          {options.map((text, i) => (
            <Fragment key={ids[i]}>
            <ChangedOption to={changeTo.get(i)} from={text} removed={removed.has(i)}>
            <SortableOption
              id={ids[i]}
              kind={kind}
              label={text}
              position={i + 1}
              onLabelChange={(next) => onChange(options.map((o, j) => (j === i ? next : o)))}
              // A choice question needs at least 2 options and can't have more than the maximum: the buttons are disabled at the limits.
              onRemove={() => remove(i)}
              removeDisabled={options.length <= MIN_CHOICES}
              onAdd={() => add(i)}
              addDisabled={options.length >= MAX_CHOICES}
              count={options.length}
              onMove={(by) => move(i, i + by)}
              {...markFor(i)}
            />
            </ChangedOption>
            {addedRows(i)}
            </Fragment>
          ))}
        </div>
      </SortableContext>
      {/* The whole row follows the pointer while dragging. */}
      <DragOverlay>
        {draggedIndex >= 0 ? (
          <div className="pointer-events-none cursor-grabbing">
            <QuestionOptionEditor wrap={narrow} kind={OPTION_KIND[kind]} rank={draggedIndex + 1} label={options[draggedIndex]} lifted />
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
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

const UPLOAD_COPY: Record<string, { icon: typeof FileText; title: string; hint: string; accept: string; multiple: boolean; max: number }> = {
  'upload-video': { icon: VideoCamera, title: 'Record or upload a single video', hint: 'mp4 and mov supported', accept: 'video/mp4,video/quicktime', multiple: false, max: 1 },
  'upload-photo': { icon: Image, title: 'Upload up to 5 photos', hint: 'PNG and JPEG supported', accept: 'image/png,image/jpeg', multiple: true, max: 5 },
  'upload-document': { icon: FileText, title: 'Upload document', hint: 'Supported formats PDF, PPTX, or DOCX', accept: '.pdf,.pptx,.docx', multiple: false, max: 1 },
}

const formatSize = (bytes: number) => (bytes >= 1_000_000 ? `${Math.round(bytes / 1_000_000)}MB` : `${Math.max(1, Math.round(bytes / 1000))}KB`)

/** The upload drop zone; in the respondent preview it accepts files and lists them as uploaded. */
function UploadAnswer({ kind, preview, videoMinutes }: { kind: QuestionKind; preview?: boolean; videoMinutes: number }) {
  const [files, setFiles] = useState<File[]>([])
  // A video says how long it may be.
  const copy = kind === 'upload-video' ? { ...UPLOAD_COPY[kind], hint: `${UPLOAD_COPY[kind].hint}, up to ${videoMinutes} ${videoMinutes === 1 ? 'minute' : 'minutes'}` } : UPLOAD_COPY[kind]
  const Icon = copy.icon
  const full = files.length >= copy.max

  if (!preview) {
    return (
      <div className="pointer-events-none" aria-hidden="true">
        <FileUploadZone icon={<Icon size={24} aria-hidden />} title={copy.title} hint={copy.hint} disabled tabIndex={-1} />
      </div>
    )
  }
  return (
    <div className="flex flex-col gap-2">
      {!full && (
        <FileUploadZone
          icon={<Icon size={24} aria-hidden />}
          title={copy.title}
          hint={copy.hint}
          accept={copy.accept}
          multiple={copy.multiple}
          onFiles={(picked) => setFiles((prev) => [...prev, ...picked].slice(0, copy.max))}
        />
      )}
      {files.map((file, i) => (
        <FileUploadItem
          key={`${file.name}-${i}`}
          icon={<Icon size={24} aria-hidden />}
          name={file.name}
          size={formatSize(file.size)}
          status="complete"
          onRemove={() => setFiles((prev) => prev.filter((_, j) => j !== i))}
        />
      ))}
      {copy.multiple && files.length > 0 && <p className="text-ui-caption text-secondary-muted-foreground">{files.length}/{copy.max} images uploaded</p>}
    </div>
  )
}
