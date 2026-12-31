import { useContext, useEffect, useRef } from 'react'
import { contextAskAiId } from './CardAskAi'
import {
  Button,
  Field,
  Input,
  NumberInput,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@discuss-ds/ui'
import { FEATURES } from '../features'
import { X } from '@phosphor-icons/react'
import { InferredTag } from './InferredTag'
import { InfoTip } from './InfoTip'
import { TextCard } from './ActivitySummary'
import { MIN_CONTEXT_LENGTH } from '../quality/rules/errors'
import { writeVideoLeadIn } from '../ai/videoLeadIn'
import { StimulusSection } from './StimulusSection'
import { METHODS, hasFollowUps } from '../methods'
import { ReviewProposalContext } from '../reviewProposal'
import {
  MAX_CONTEXT_LENGTH,
  MAX_FOLLOW_UPS,
  MAX_LABEL_LENGTH,
  VIDEO_LENGTHS,
  videoMinutesOf,
  type LearningObjective,
  type Question,
  type QuestionField,
  type QuestionKind,
  type ResearchMethod,
} from '../types'

/** A section of a question's settings that can be opened directly. */
export type SettingsSection = 'followUps' | 'stimulus'

interface Props {
  question: Question
  method: ResearchMethod
  number: number
  onChange: (updates: Partial<Question>) => void
  onChangeKind: (kind: QuestionKind) => void
  /** The study's learning objectives: the question can be linked to the one it serves. */
  objectives?: LearningObjective[]
  /** The study records video and allows phones: the camera flip setting can be switched on (otherwise it shows, disabled, with why). */
  video?: { records: boolean; phones: boolean }
  /** The researcher answered a setting the AI inferred: a thumbs up, or a thumbs down with what they want instead. */
  onConfirmInferred?: (field: QuestionField) => void
  onRejectInferred?: (field: QuestionField, wanted: string) => void
  onClose: () => void
  /** The chat was open in this column before the question was selected: a button goes back to it, and closing returns to it too (2026-11-13: Lev thought the chat was gone). */
  onBackToChat?: () => void
  /** A phone's review step about the guidance: only its card shows, named with its question (Tamy, 2026-12-29). */
  onlyGuidance?: boolean
  /** Opened from the question's follow-ups badge or Add stimulus: scrolls to that section and puts the focus on its title, then says it is done. */
  showSection?: SettingsSection
  onSectionShown?: () => void
  /** The AI wrote a video's lead-in: it replaces the caption `from` (the template) if that is still the caption. */
  onLeadIn?: (from: string, to: string) => void
}

/** Rating questions only support a 3-point or a 5-point scale. */
const SCALE_SIZES = [3, 5]

export function EditQuestionPanel({ question, method, number, onChange, objectives = [], video, onConfirmInferred, onRejectInferred, onClose, onBackToChat, onlyGuidance, showSection, onSectionShown, onLeadIn }: Props) {
  const scroller = useRef<HTMLDivElement>(null)
  const followUps = useRef<HTMLHeadingElement>(null)
  const stimulus = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    const [box, title] = [scroller.current, (showSection === 'stimulus' ? stimulus : followUps).current]
    if (!showSection) return
    if (box && title) {
      title.focus({ preventScroll: true })
      box.scrollTo({ top: box.scrollTop + title.getBoundingClientRect().top - box.getBoundingClientRect().top - 20, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
    }
    onSectionShown?.()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showSection])
  const config = METHODS[method]
  const inferred = new Set(question.inferred)
  // A review step about the guidance shows its proposed guidance on that card, highlighted (Tamy, 2026-12-01).
  const proposal = useContext(ReviewProposalContext)
  const proposedContext = proposal?.id === question.id ? proposal.context : undefined
  // The kinds below each check their own type, and follow-ups are for kinds that are answered.
  const tag = (field: QuestionField) => !FEATURES.builderInferredTags ? null : <InferredTag onConfirm={onConfirmInferred && (() => onConfirmInferred(field))} onReject={onRejectInferred && ((wanted) => onRejectInferred(field, wanted))} />
  // Keep a question's current type selectable even when this method doesn't offer it, so it isn't silently changed.
  // The count shows only when it is an error (over the maximum), like the design system's counters.
  const counter = (n: number, max: number) =>
    n > max && (
    <p className="mt-1 text-right text-xs text-secondary-foreground">{n} / {max.toLocaleString()} characters</p>
    )

  const guidance = (
    <TextCard
      label={onlyGuidance ? `Question ${number} guidance` : 'Guidance for AI moderator'}
      // What the field is for, and its minimum up front, not only once it is broken (Kirsten's walkthrough, Tamy 2026-12-02).
      // One line, what it is for (Tamy, 2026-12-02: no minimum character count here; the field's own counter shows it while editing), in an info icon as on the Summary's cards (Tamy, 2026-12-31).
      tip="What the AI moderator listens for and probes on"
      askAi={{ id: contextAskAiId(question.id), label: `guidance for the AI moderator of question ${number}` }}
      tag={inferred.has('aiContext') && tag('aiContext')}
      value={question.aiContext}
      min={MIN_CONTEXT_LENGTH}
      max={MAX_CONTEXT_LENGTH}
      placeholder="Describe what the AI moderator should listen for"
      onChange={(aiContext) => onChange({ aiContext })}
      proofreadKey={`c:${question.id}`}
      withNotes={false}
      proposed={proposedContext}
      focused={!!proposedContext && proposedContext.trim() !== question.aiContext.trim()}
    />
  )
  if (onlyGuidance)
    return (
      <aside className="w-(--right-panel-width) shrink-0 overflow-y-auto bg-background px-4 pt-8 pb-4" aria-label={`Guidance of question ${number}`}>
        {guidance}
      </aside>
    )

  return (
    <aside className="flex w-(--right-panel-width) shrink-0 flex-col border-l border-border bg-surface" aria-label={`Edit question ${number}`}>
      <div className="flex h-16 items-center justify-between border-b border-border px-5">
        <h2 className="text-body-section text-surface-foreground">{`Edit Question ${number}`}</h2>
        <div className="flex items-center gap-1">
        {/* No "Back to chat" button (Tamy and Zolin, 2026-11-16: it read as redundant): closing the settings brings the chat back, and the close tooltip says so. */}
        {/* Closing the question's settings brings back the study's Summary, Settings and AI Moderator tabs (feedback, 2026-11-05: the way back to the summary was not obvious). */}
        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="ghost" size="icon" aria-label={onBackToChat ? 'Close and go back to the chat' : 'Close and show the study summary'} onClick={onClose}>
              <X size={18} />
            </Button>
          </TooltipTrigger>
          <TooltipContent>{onBackToChat ? 'Close and go back to the chat' : 'Close and show the study summary'}</TooltipContent>
        </Tooltip>
        </div>
      </div>

      <div ref={scroller} className="flex flex-1 flex-col gap-8 scroll-pb-(--phone-ask-ai-room) overflow-y-auto p-5 pb-[calc(var(--sys-space-unit)*5+var(--phone-ask-ai-room,0px)+var(--keyboard,0px))]">
        <section className="flex flex-col gap-4">
          <h3 className="text-base font-semibold text-surface-foreground">General</h3>
          {/* The type is shown and changed only from its tag on the question card (2026-11-13: people looked for it in two places; 2026-11-16: the line here went too). */}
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
          {/* Zolin, 2026-11-20: a choice question's options can be shown in a random order, as the platform allows. */}
          {(question.kind === 'select-one' || question.kind === 'select-multiple') && (
            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between gap-3">
                <span id={`randomize-${question.id}`} className="text-sm font-medium text-surface-foreground">Randomize choices</span>
                <Switch aria-labelledby={`randomize-${question.id}`} checked={!!question.randomizeChoices} onCheckedChange={(on) => onChange({ randomizeChoices: on || undefined })} />
              </div>
              <p className="text-ui-caption text-secondary-muted-foreground">Each respondent sees the options in a different order.</p>
            </div>
          )}
          {/* Camera flip (Zolin and Tamy, 2026-12-18): a setting on an open-ended question, not a question type. Disabled, not hidden, with why, when the study
              doesn't record video or doesn't allow phones, so researchers learn it exists. */}
          {question.kind === 'open-end' && config.aiModerator && video && (() => {
            const why = !video.records ? 'Available when the study records video (Record video, in the study settings).' : !video.phones ? 'Available when respondents can use a phone (Devices: Mobile, in the study settings).' : undefined
            const control = (
              <Switch aria-labelledby={`flip-${question.id}`} disabled={!!why} checked={!why && !!question.cameraFlip} onCheckedChange={(on) => onChange({ cameraFlip: on || undefined })} />
            )
            return (
              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between gap-3">
                  <span id={`flip-${question.id}`} className="text-sm font-medium text-surface-foreground">Let respondents flip the camera</span>
                  {why ? (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <span tabIndex={0}>{control}</span>
                      </TooltipTrigger>
                      <TooltipContent>{why}</TooltipContent>
                    </Tooltip>
                  ) : (
                    control
                  )}
                </div>
                <p className="text-ui-caption text-secondary-muted-foreground">On a phone, respondents can switch to the back camera to show you something.</p>
              </div>
            )
          })()}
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
          {/* The label is always the last field in General, and says participants (Tamy, 2026-11-25). */}
          <div>
            <Input
              label={<span className="flex items-center gap-2">Label (not seen by participants){inferred.has('label') && tag('label')}</span>}
              description="A short name for this question in your outline and reports."
              value={question.label}
              maxLength={MAX_LABEL_LENGTH}
              onChange={(e) => onChange({ label: e.target.value })}
            />
            {counter(question.label.length, MAX_LABEL_LENGTH)}
          </div>
        </section>

        {config.aiModerator && hasFollowUps(method, question.kind) && (
        <section className="flex flex-col gap-4">
          <h3 ref={followUps} tabIndex={-1} className="text-base font-semibold text-surface-foreground outline-none">Follow-ups</h3>
          <div className="flex flex-col gap-2">
            <span className="flex items-center gap-2 text-sm font-medium text-surface-foreground">Ask up to{inferred.has('followUps') && tag('followUps')}</span>
            <div className="flex items-center gap-3 text-sm text-surface-foreground">
              {/* The label above says "Ask up to" and the section heading says Follow-ups, so the field is just the number (Tamy, 2026-11-25). */}
              <NumberInput
                aria-label="Number of follow-up questions"
                value={question.followUps}
                min={0}
                max={MAX_FOLLOW_UPS}
                onValueChange={(followUps) => onChange({ followUps })}
              />
            </div>
          </div>
          {/* The same card as the research goal: a label over the inline editor, with its length range. The notes about the Context for AI are on the question's card, not repeated here. */}
          {guidance}
        </section>
        )}

        {/* No stimulus on a screen recording task: the site is the material (Tamy, 2026-12-18). */}
        {question.kind !== 'screen-recording' && (
          <section className="flex flex-col gap-4">
            <div className="flex items-center gap-2">
              <h3 ref={stimulus} tabIndex={-1} className="text-base font-semibold text-surface-foreground outline-none">Stimulus</h3>
              {/* Where the stimulus appears was unclear (feedback, 2026-11-05): it is shown with this question, whatever its type. In an info icon, not in the upload area (Tamy, 2026-12-31). */}
              <span className="-my-1 flex">
                <InfoTip about="stimulus">Respondents see it with this question, open-ended or closed</InfoTip>
              </span>
            </div>
            <StimulusSection
              key={question.id}
              stimulus={question.stimulus}
              onChange={(stimulus) => {
                onChange({ stimulus })
                // A new video (a YouTube link or an uploaded file): the AI writes a lead-in that fits it (Tamy, 2026-12-22); the template stays when no model answers.
                if (stimulus?.kind === 'video' && stimulus.caption && (stimulus.youtube ? stimulus.youtube.id !== question.stimulus?.youtube?.id : stimulus.url !== question.stimulus?.url)) {
                  const from = stimulus.caption
                  void writeVideoLeadIn(stimulus, question.text).then((to) => to && to !== from && onLeadIn?.(from, to))
                }
              }}
            />
          </section>
        )}
      </div>
    </aside>
  )
}
