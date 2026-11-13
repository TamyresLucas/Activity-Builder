import {
  Button,
  Field,
  Input,
  NumberInput,
  QuestionTypeIcon,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@discuss-ds/ui'
import { FEATURES } from '../features'
import { X } from '@phosphor-icons/react'
import { InferredTag } from './InferredTag'
import { TextCard } from './ActivitySummary'
import { MIN_CONTEXT_LENGTH } from '../quality/rules/errors'
import { StimulusSection } from './StimulusSection'
import { METHODS, hasFollowUps, isKindAvailable } from '../methods'
import {
  MAX_CONTEXT_LENGTH,
  MAX_FOLLOW_UPS,
  MAX_LABEL_LENGTH,
  QUESTION_KIND_LABELS,
  VIDEO_LENGTHS,
  iconType,
  videoMinutesOf,
  type LearningObjective,
  type Question,
  type QuestionField,
  type QuestionKind,
  type ResearchMethod,
} from '../types'

interface Props {
  question: Question
  method: ResearchMethod
  number: number
  onChange: (updates: Partial<Question>) => void
  onChangeKind: (kind: QuestionKind) => void
  /** The study's learning objectives: the question can be linked to the one it serves. */
  objectives?: LearningObjective[]
  /** The researcher answered a setting the AI inferred: a thumbs up, or a thumbs down with what they want instead. */
  onConfirmInferred?: (field: QuestionField) => void
  onRejectInferred?: (field: QuestionField, wanted: string) => void
  onClose: () => void
}

/** Rating questions only support a 3-point or a 5-point scale. */
const SCALE_SIZES = [3, 5]

export function EditQuestionPanel({ question, method, number, onChange, onChangeKind, objectives = [], onConfirmInferred, onRejectInferred, onClose }: Props) {
  const config = METHODS[method]
  const inferred = new Set(question.inferred)
  const tag = (field: QuestionField) => <InferredTag onConfirm={onConfirmInferred && (() => onConfirmInferred(field))} onReject={onRejectInferred && ((wanted) => onRejectInferred(field, wanted))} />
  const kindLabel = (k: QuestionKind) => config.labels[k] ?? QUESTION_KIND_LABELS[k]
  // Keep a question's current type selectable even when this method doesn't offer it, so it isn't silently changed.
  const kinds = isKindAvailable(method, question.kind) ? config.kinds : [question.kind, ...config.kinds]
  // The count shows only when it is an error (over the maximum), like the design system's counters.
  const counter = (n: number, max: number) =>
    n > max && (
    <p className="mt-1 text-right text-xs text-secondary-foreground">{n} / {max.toLocaleString()} characters</p>
    )

  return (
    <aside className="flex w-[419px] shrink-0 flex-col border-l border-border bg-surface" aria-label={`Edit question ${number}`}>
      <div className="flex h-16 items-center justify-between border-b border-border px-5">
        <h2 className="text-base font-semibold">Edit Question {number}</h2>
        {/* Closing the question's settings brings back the study's Summary, Settings and AI Moderator tabs (feedback, 2026-11-05: the way back to the summary was not obvious). */}
        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="ghost" size="icon" aria-label="Close and show the study summary" onClick={onClose}>
              <X size={18} />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Close and show the study summary</TooltipContent>
        </Tooltip>
      </div>

      <div className="flex flex-1 flex-col gap-8 overflow-y-auto p-5">
        <section className="flex flex-col gap-4">
          <h3 className="text-base font-semibold text-surface-foreground">General</h3>
          <div>
            <Input
              label={<span className="flex items-center gap-2">Label (not seen by respondents){inferred.has('label') && tag('label')}</span>}
              value={question.label}
              maxLength={MAX_LABEL_LENGTH}
              onChange={(e) => onChange({ label: e.target.value })}
            />
            {counter(question.label.length, MAX_LABEL_LENGTH)}
          </div>
          {kinds.length > 1 && (
            <div className="flex flex-col gap-2">
            {inferred.has('kind') && (
              <div className="flex items-center gap-2 text-ui-label text-surface-foreground">
                Question type {tag('kind')}
              </div>
            )}
            <Select value={question.kind} onValueChange={(v) => onChangeKind(v as QuestionKind)}>
              <SelectTrigger aria-label="Question type">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {kinds.map((k) => (
                  <SelectItem key={k} value={k}>
                    <span className="flex items-center gap-2">
                      <QuestionTypeIcon type={iconType(k)} size={16} aria-hidden />
                      {kindLabel(k)}
                      {!isKindAvailable(method, k) && <span className="text-secondary-muted-foreground">(not available in this method)</span>}
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            </div>
          )}
          {/* Off for now (`FEATURES.objectivesPicker`, 2026-11-13): the AI links each question to its objective itself. */}
          {FEATURES.objectivesPicker && objectives.length > 0 && (
            <div className="flex flex-col gap-2">
              <p className="text-ui-label text-surface-foreground">Learning objective</p>
              <Select value={question.objectiveId && objectives.some((o) => o.id === question.objectiveId) ? question.objectiveId : 'none'} onValueChange={(v) => onChange({ objectiveId: v === 'none' ? undefined : v })}>
                <SelectTrigger aria-label="Learning objective">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Not linked to an objective</SelectItem>
                  {objectives.map((o) => (
                    <SelectItem key={o.id} value={o.id}>
                      {o.text}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
          {question.kind === 'screen-recording' && (
            <Input
              label="URL (Optional)"
              type="url"
              placeholder="https://"
              value={question.url ?? ''}
              onChange={(e) => onChange({ url: e.target.value.trim() || undefined })}
            />
          )}
          {/* A video upload: the longest video respondents may send. */}
          {question.kind === 'upload-video' && (
            <Field label="Maximum video length">
              {(control) => (
                <Select value={String(videoMinutesOf(question))} onValueChange={(v) => onChange({ videoMinutes: Number(v) })}>
                  <SelectTrigger {...control} aria-label="Maximum video length">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {VIDEO_LENGTHS.map((n) => (
                      <SelectItem key={n} value={String(n)}>
                        {n} {n === 1 ? 'minute' : 'minutes'}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </Field>
          )}
          {question.kind === 'rating' && (
            <Select
              value={String(question.rating.max)}
              onValueChange={(v) => onChange({ rating: { ...question.rating, max: Number(v) } })}
            >
              <SelectTrigger aria-label="Scale points"><SelectValue /></SelectTrigger>
              <SelectContent>
                {SCALE_SIZES.map((n) => <SelectItem key={n} value={String(n)}>{n}-point scale</SelectItem>)}
              </SelectContent>
            </Select>
          )}
        </section>

        {config.aiModerator && hasFollowUps(method, question.kind) && (
        <section className="flex flex-col gap-4">
          <h3 className="text-base font-semibold text-surface-foreground">AI moderator</h3>
          <div className="flex flex-col gap-2">
            <span className="flex items-center gap-2 text-sm font-medium text-surface-foreground">Follow-up Questions{inferred.has('followUps') && tag('followUps')}</span>
            <div className="flex items-center gap-3 text-sm text-surface-foreground">
              <span>Ask up to</span>
              <NumberInput
                aria-label="Number of follow-up questions"
                value={question.followUps}
                min={0}
                max={MAX_FOLLOW_UPS}
                unit={question.followUps === 1 ? 'follow-up' : 'follow-ups'}
                onValueChange={(followUps) => onChange({ followUps })}
              />
            </div>
          </div>
          {/* The same card as the research goal: a label over the inline editor, with its length range. The notes about the Context for AI are on the question's card, not repeated here. */}
          <TextCard
            label="Context for AI"
            tag={inferred.has('aiContext') && tag('aiContext')}
            value={question.aiContext}
            min={MIN_CONTEXT_LENGTH}
            max={MAX_CONTEXT_LENGTH}
            placeholder="Describe what the AI moderator should listen for"
            onChange={(aiContext) => onChange({ aiContext })}
            proofreadKey={`c:${question.id}`}
            withNotes={false}
          />
        </section>
        )}

        <section className="flex flex-col gap-4">
          <h3 className="text-base font-semibold text-surface-foreground">Stimulus</h3>
          <StimulusSection key={question.id} stimulus={question.stimulus} onChange={(stimulus) => onChange({ stimulus })} />
        </section>
      </div>
    </aside>
  )
}
