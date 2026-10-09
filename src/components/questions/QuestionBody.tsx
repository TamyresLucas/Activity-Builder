import { useState } from 'react'
import { DndContext, DragOverlay, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent, type DragStartEvent } from '@dnd-kit/core'
import { restrictToVerticalAxis } from '@dnd-kit/modifiers'
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { Button, FileUploadItem, FileUploadZone, InlineEdit, OpenEndAnswer, QuestionOption, QuestionOptionEditor, RadioGroup, RankList, RatingScale } from '@discuss-ds/ui'
import { Check, FileText, Image, Link, VideoCamera } from '@phosphor-icons/react'
import { METHODS } from '../../methods'
import { MAX_CHOICES, isUploadKind, type Question, type QuestionKind, type ResearchMethod } from '../../types'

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

  if (isUploadKind(kind)) return <UploadAnswer kind={kind} preview={preview} />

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
    return <EditableOptions kind={kind} options={options} onChange={(next) => onChange({ options: next })} />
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

const OPTION_KIND = { ranking: 'rank', 'select-one': 'radio', 'select-multiple': 'checkbox' } as const
const optionId = (i: number) => `option-${i}`

interface OptionRowProps {
  kind: keyof typeof OPTION_KIND
  options: string[]
  index: number
  onChange: (options: string[]) => void
}

/** One answer option of a choice or ranking question, reorderable by its grip with the mouse or the keyboard. */
function SortableOption({ kind, options, index, onChange }: OptionRowProps) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: optionId(index) })
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      // Same ghost as a dragged question card: the original slot becomes the placeholder while a copy follows the pointer.
      className={isDragging ? 'opacity-40' : undefined}
    >
      <QuestionOptionEditor
        kind={OPTION_KIND[kind]}
        rank={index + 1}
        label={options[index]}
        dragHandleProps={{ ref: setActivatorNodeRef, ...attributes, ...listeners }}
        onLabelChange={(next) => onChange(options.map((o, j) => (j === index ? next : o)))}
        onRemove={options.length > 1 ? () => onChange(options.filter((_, j) => j !== index)) : undefined}
        onAdd={() => options.length < MAX_CHOICES && onChange([...options.slice(0, index + 1), `Option ${options.length + 1}`, ...options.slice(index + 1)])}
      />
    </div>
  )
}

/** The editable option rows of a choice or ranking question: drag a row by its grip to reorder, or focus the grip and use the arrow keys. */
function EditableOptions({ kind, options, onChange }: { kind: keyof typeof OPTION_KIND; options: string[]; onChange: (options: string[]) => void }) {
  const [dragging, setDragging] = useState<number | null>(null)
  const sensors = useSensors(
    // A short drag distance keeps a plain click on the grip from starting a drag.
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )
  const ids = options.map((_, i) => optionId(i))
  const handleDragStart = (event: DragStartEvent) => setDragging(ids.indexOf(String(event.active.id)))
  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    setDragging(null)
    if (!over || active.id === over.id) return
    onChange(arrayMove(options, ids.indexOf(String(active.id)), ids.indexOf(String(over.id))))
  }
  const label = (id: unknown) => `option ${ids.indexOf(String(id)) + 1}`
  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      modifiers={[restrictToVerticalAxis]}
      onDragStart={handleDragStart}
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
          {options.map((_, i) => (
            <SortableOption key={optionId(i)} kind={kind} options={options} index={i} onChange={onChange} />
          ))}
        </div>
      </SortableContext>
      {/* The whole row follows the pointer while dragging. */}
      <DragOverlay>
        {dragging !== null ? (
          <div className="pointer-events-none cursor-grabbing">
            <QuestionOptionEditor kind={OPTION_KIND[kind]} rank={dragging + 1} label={options[dragging]} lifted />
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
function UploadAnswer({ kind, preview }: { kind: QuestionKind; preview?: boolean }) {
  const [files, setFiles] = useState<File[]>([])
  const copy = UPLOAD_COPY[kind]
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
