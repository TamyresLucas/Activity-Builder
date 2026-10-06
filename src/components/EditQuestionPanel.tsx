import {
  Button,
  FileUploadItem,
  FileUploadZone,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Textarea,
} from '@discuss-ds/ui'
import { Minus, Plus, X } from '@phosphor-icons/react'
import { formatBytes } from '../lib'
import {
  MAX_CONTEXT_LENGTH,
  MAX_FOLLOW_UPS,
  MAX_LABEL_LENGTH,
  QUESTION_KIND_LABELS,
  type Question,
  type QuestionKind,
} from '../types'

interface Props {
  question: Question
  number: number
  onChange: (updates: Partial<Question>) => void
  onChangeKind: (kind: QuestionKind) => void
  onClose: () => void
}

const SCALE_SIZES = [3, 5, 7, 10]

export function EditQuestionPanel({ question, number, onChange, onChangeKind, onClose }: Props) {
  const counter = (n: number, max: number) => (
    <p className="mt-1 text-right text-xs text-muted-foreground">{n} / {max.toLocaleString()} characters</p>
  )

  return (
    <aside className="flex w-[400px] shrink-0 flex-col border-l border-border bg-card" aria-label={`Edit question ${number}`}>
      <div className="flex h-16 items-center justify-between border-b border-border px-5">
        <h2 className="text-base font-semibold">Edit Question {number}</h2>
        <Button variant="ghost" size="icon" aria-label="Close" onClick={onClose}>
          <X size={18} />
        </Button>
      </div>

      <div className="flex flex-1 flex-col gap-8 overflow-y-auto p-5">
        <section className="flex flex-col gap-4">
          <h3 className="text-base font-semibold">Question Settings</h3>
          <div>
            <Input
              label="Label (not seen by respondents)"
              value={question.label}
              maxLength={MAX_LABEL_LENGTH}
              onChange={(e) => onChange({ label: e.target.value })}
            />
            {counter(question.label.length, MAX_LABEL_LENGTH)}
          </div>
          <Select value={question.kind} onValueChange={(v) => onChangeKind(v as QuestionKind)}>
            <SelectTrigger aria-label="Question type">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {(Object.keys(QUESTION_KIND_LABELS) as QuestionKind[]).map((k) => (
                <SelectItem key={k} value={k}>{QUESTION_KIND_LABELS[k]}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          {question.kind === 'rating' && (
            <div className="flex flex-col gap-3">
              <Select
                value={String(question.rating.max)}
                onValueChange={(v) => onChange({ rating: { ...question.rating, max: Number(v) } })}
              >
                <SelectTrigger aria-label="Scale points"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {SCALE_SIZES.map((n) => <SelectItem key={n} value={String(n)}>{n}-point scale</SelectItem>)}
                </SelectContent>
              </Select>
              <Input label="Low label" value={question.rating.lowLabel} onChange={(e) => onChange({ rating: { ...question.rating, lowLabel: e.target.value } })} />
              <Input label="High label" value={question.rating.highLabel} onChange={(e) => onChange({ rating: { ...question.rating, highLabel: e.target.value } })} />
            </div>
          )}
        </section>

        <section className="flex flex-col gap-4">
          <h3 className="text-base font-semibold">Response</h3>
          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium">Follow-up Questions</span>
            <div className="flex items-center gap-3 text-sm">
              <span>Ask up to</span>
              <div className="flex items-center rounded-md border border-border">
                <Button variant="ghost" size="icon-sm" aria-label="Fewer follow-ups" disabled={question.followUps <= 0} onClick={() => onChange({ followUps: question.followUps - 1 })}>
                  <Minus size={14} />
                </Button>
                <span className="min-w-24 text-center text-muted-foreground" aria-live="polite">
                  {question.followUps} Follow-up{question.followUps === 1 ? '' : 's'}
                </span>
                <Button variant="ghost" size="icon-sm" aria-label="More follow-ups" disabled={question.followUps >= MAX_FOLLOW_UPS} onClick={() => onChange({ followUps: question.followUps + 1 })}>
                  <Plus size={14} />
                </Button>
              </div>
            </div>
          </div>
          <div>
            <Textarea
              label="Context for AI"
              description="Brief the AI like you'd brief a human moderator — explain what insight this question is meant to uncover, so it can ask smart follow-ups."
              rows={4}
              value={question.aiContext}
              maxLength={MAX_CONTEXT_LENGTH}
              onChange={(e) => onChange({ aiContext: e.target.value })}
            />
            {counter(question.aiContext.length, MAX_CONTEXT_LENGTH)}
          </div>
        </section>

        <section className="flex flex-col gap-4">
          <h3 className="text-base font-semibold">Stimulus</h3>
          {question.stimulus ? (
            <FileUploadItem name={question.stimulus.name} size={question.stimulus.size} status="complete" onRemove={() => onChange({ stimulus: undefined })} />
          ) : (
            <FileUploadZone
              title="Upload an image or a video"
              hint="mp4, PNG and JPEG supported"
              accept="video/mp4,image/png,image/jpeg"
              onFiles={([file]) => file && onChange({ stimulus: { name: file.name, size: formatBytes(file.size) } })}
            />
          )}
        </section>
      </div>
    </aside>
  )
}
