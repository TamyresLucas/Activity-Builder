import type { ReactNode } from 'react'
import { AIMiniAvatar, Button, Field, InlineEdit, QuestionCard, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, StatCard, Tooltip, TooltipContent, TooltipTrigger } from '@discuss-ds/ui'
import { CheckCircle, Sparkle, Warning, WarningCircle } from '@phosphor-icons/react'
import { MAX_QUESTIONS, RECOMMENDED_MAX_MINUTES, RECOMMENDED_MAX_OPEN_ENDED, estimateMinutes } from '../methods'
import { useAiNotice } from '../ai/availability'
import { useQuality } from '../quality/QualityContext'
import { keepEditing } from '../keepEditing'
import { markProps, useProofread } from '../proofread'
import { FeedbackList } from './FeedbackList'
import { InferredTag } from './InferredTag'
import { LANGUAGES, availableLanguages } from '../options'
import type { Activity } from '../types'

interface Props {
  activity: Activity
  onGoalChange: (goal: string) => void
  onAudienceChange: (text: string) => void
  /** The researcher's answer to a goal or audience the AI wrote: a thumbs up keeps it, a thumbs down comes with what they want instead. */
  onConfirmBrief?: (field: 'goal' | 'audience') => void
  onRejectBrief?: (field: 'goal' | 'audience', wanted: string) => void
  /** The language being viewed: the written one, or one the content is shown translated into. */
  viewLanguage: string
  /** Set while the AI is translating into this language. */
  translatingTo: string | null
  translateError: string | null
  onViewLanguageChange: (language: string) => void
  aiReview?: AiReviewControls
}

/** The AI reads the canvas only when the researcher asks: this is the Run quality check button. */
export interface AiReviewControls {
  /** The AI is busy with something else. */
  busy: boolean
  onRun: () => void
}

/** The goal may be 150 to 500 characters and the audience 150 to 1000; the editor refuses to save anything outside that and says why. */
const MIN_CHARS = 150
const GOAL_MAX_CHARS = 500
const AUDIENCE_MAX_CHARS = 1000

/**
 * A card with a label over the same inline editor the welcome message paragraph uses, here with the length range. Clicking anywhere on
 * the card (not only on the text) opens the editor; the card takes the accent border while it is being edited.
 */
function TextCard({ label, value, max, onChange, target, proofreadKey, tag }: { label: string; value: string; max: number; onChange: (text: string) => void; target?: string; proofreadKey: string; tag?: ReactNode }) {
  const findings = useQuality().report.byTarget[target ?? ''] ?? []
  const proofread = useProofread()
  return (
    <QuestionCard
      className={`flex w-full cursor-text flex-col gap-0 rounded-xl border p-0 transition-shadow focus-within:border-accent hover:shadow-lg ${findings.some((f) => f.severity === 'blocking') ? 'border-destructive' : 'border-border'}`}
      onMouseDown={keepEditing}
      onClick={(e) => {
        // A click on the card's padding or label starts the edit, as if the text had been clicked; clicks on the text or the open field are theirs.
        if ((e.target as HTMLElement).closest('button, textarea')) return
        e.currentTarget.querySelector<HTMLButtonElement>('button[aria-label$=". Edit"]')?.click()
      }}
    >
      <div className="flex flex-col gap-2 p-4">
        <p className="flex items-center gap-2 text-ui-label text-surface-foreground">
          {label}
          {tag}
        </p>
        <InlineEdit
          multiline
          minLength={MIN_CHARS}
          maxLength={max}
          showLimits
          submitOnEnter
          className="-mx-3 w-auto"
          aria-label={label}
          value={value}
          placeholder={`Add the ${label.toLowerCase()}`}
          onValueChange={onChange}
          textClassName="whitespace-pre-line"
          {...markProps(proofread, proofreadKey, value, onChange)}
        />
      </div>
      {/* The same bottom strip a question card has for its errors and recommendations; it is only there when there is one. */}
      {findings.length > 0 && (
        <div className="border-t border-border px-2 py-2 text-body-small text-surface-foreground">
          <FeedbackList findings={findings} />
        </div>
      )}
    </QuestionCard>
  )
}

// The state icons beside a stat's value: check (good), warning (worth a look), error (a problem).
const GoodIcon = <CheckCircle size={20} className="text-success-foreground" aria-hidden />
const WarnIcon = <Warning size={20} className="text-warning-foreground" aria-hidden />
const ErrorIcon = <WarningCircle size={20} className="text-destructive-foreground" aria-hidden />

/** A stat that warns when it is too high: the yellow card explains why on hover or focus. */
function LimitStat({ label, value, parts, tooLong, why }: { label: string; value?: string | number; parts?: { value: string; caption: string }[]; tooLong: boolean; why: string }) {
  // `parts`: several numbers side by side, each in the size of the value with a small text under it saying what it counts.
  const shown = parts ? (
    <span className="flex items-start gap-6">
      {parts.map((p) => (
        <span key={p.caption} className="flex flex-col">
          <span>{p.value}</span>
          <span className="text-ui-caption text-secondary-muted-foreground">{p.caption}</span>
        </span>
      ))}
    </span>
  ) : (
    value
  )
  const card = <StatCard variant={tooLong ? 'warning' : 'subtle'} label={label} value={shown} icon={tooLong ? WarnIcon : undefined} tabIndex={tooLong ? 0 : undefined} />
  if (!tooLong) return card
  return (
    <Tooltip>
      <TooltipTrigger asChild>{card}</TooltipTrigger>
      <TooltipContent>{why}</TooltipContent>
    </Tooltip>
  )
}

/** A count of things to look at: a green "None" when there are none, otherwise the count in the given state with an explanation on hover or focus. */
function CountStat({ label, count, variant, why }: { label: string; count: number; variant: 'warning' | 'destructive'; why: string }) {
  if (count === 0) return <StatCard variant="success" label={label} value="All good" icon={GoodIcon} />
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <StatCard variant={variant} label={label} value={count} icon={variant === 'destructive' ? ErrorIcon : WarnIcon} tabIndex={0} />
      </TooltipTrigger>
      <TooltipContent>{why}</TooltipContent>
    </Tooltip>
  )
}

/** The quality shown as High, Medium or Low (the 0-100 score stays behind the scenes); hovering lists the open issues by impact and what the band means. */
function QualityStat() {
  const { report } = useQuality()
  const { band, byImpact, message } = report
  const variant = band === 'high' ? 'success' : band === 'medium' ? 'warning' : 'destructive'
  const icon = band === 'high' ? GoodIcon : band === 'medium' ? WarnIcon : ErrorIcon
  const open = byImpact.high + byImpact.medium + byImpact.low
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <StatCard variant={variant} label="Quality" value={band === 'high' ? 'High' : band === 'medium' ? 'Medium' : 'Low'} icon={icon} tabIndex={0} />
      </TooltipTrigger>
      <TooltipContent>
        <span className="flex flex-col gap-1">
          <span>{message}</span>
          <span>{open === 0 ? 'No open issues.' : `Open issues: ${byImpact.high} high, ${byImpact.medium} medium, ${byImpact.low} low impact.`}</span>
          {report.errors > 0 && <span>Errors lower the score too.</span>}
        </span>
      </TooltipContent>
    </Tooltip>
  )
}

/** The Summary tab of the left panel: the language, the activity's numbers, and the research goal and target audience (always editable). */
export function ActivitySummary({ activity, onGoalChange, onAudienceChange, onConfirmBrief, onRejectBrief, viewLanguage, translatingTo, translateError, onViewLanguageChange, aiReview }: Props) {
  const briefTag = (field: 'goal' | 'audience') =>
    activity.inferredBrief?.includes(field) ? <InferredTag onConfirm={onConfirmBrief && (() => onConfirmBrief(field))} onReject={onRejectBrief && ((wanted) => onRejectBrief(field, wanted))} /> : null
  const minutes = estimateMinutes(activity)
  const openEnded = activity.questions.filter((q) => q.kind === 'open-end').length
  const closedEnded = activity.questions.length - openEnded
  // A live interview has only open-ended questions, so its card keeps counting those against the 15; the others show the open-ended against the 15 recommended and the closed-ended against the 40-question limit, both in the size of a value.
  const onlyOpenEnded = activity.method === 'live-interview'
  const { report } = useQuality()
  const aiNotice = useAiNotice()
  return (
    <div className="flex flex-col gap-6">
      {/* Only when there is a translation to switch to: with Autotranslate off the activity has one language, so there is nothing to choose. */}
      {availableLanguages(activity.options).length > 1 && (
        <Field description={translateError ?? undefined} status={translateError ? 'error' : undefined}>
          {(control) => (
            <Select value={viewLanguage} onValueChange={onViewLanguageChange} disabled={!!translatingTo}>
              {/* No visible label (the dropdown is self-explanatory); screen readers still hear it. */}
              <SelectTrigger {...control} aria-label="Language">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {LANGUAGES.map((l) => (
                  <SelectItem key={l.value} value={l.value}>
                    {l.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </Field>
      )}
      {translatingTo && <AIMiniAvatar status="thinking" label={`Translating to ${LANGUAGES.find((l) => l.value === translatingTo)?.label ?? translatingTo}...`} />}
      <div className="flex flex-col gap-3">
        <div className="grid grid-cols-2 gap-3">
          <LimitStat
            label={onlyOpenEnded ? 'Open-ended questions' : 'Questions'}
            value={onlyOpenEnded ? `${openEnded} of ${RECOMMENDED_MAX_OPEN_ENDED}` : undefined}
            parts={
              onlyOpenEnded
                ? undefined
                : [
                    { value: `${openEnded}/${RECOMMENDED_MAX_OPEN_ENDED}`, caption: 'open-ended' },
                    { value: `${closedEnded}/${MAX_QUESTIONS}`, caption: 'closed-ended' },
                  ]
            }
            tooLong={openEnded > RECOMMENDED_MAX_OPEN_ENDED}
            why={`More than ${RECOMMENDED_MAX_OPEN_ENDED} open-ended questions tire respondents and thin out their answers. Convert some to closed-ended or merge similar ones.`}
          />
          <LimitStat
            label="Completion time"
            value={`${minutes} minutes`}
            tooLong={minutes > RECOMMENDED_MAX_MINUTES}
            why={`This is a worst-case estimate (every probe asked). Past ${RECOMMENDED_MAX_MINUTES} minutes more respondents drop out and answers get less careful. Aim for ${RECOMMENDED_MAX_MINUTES} or less.`}
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <CountStat
            label="Errors"
            count={report.errors}
            variant="destructive"
            why={report.errors === 1 ? 'One error stops this activity from launching. Fix it first.' : `${report.errors} errors stop this activity from launching. Fix them first.`}
          />
          <QualityStat />
        </div>
        {aiReview && (
          <div className="flex flex-col gap-3">
            <Button variant="outline" disabled={aiReview.busy} onClick={aiReview.onRun}>
              <Sparkle aria-hidden /> Run quality check
            </Button>
            {aiNotice && <p role="status" className="text-ui-caption text-destructive-foreground">{aiNotice}</p>}
          </div>
        )}
      </div>
      <TextCard label="Research Goal" target="goal" proofreadKey="goal" value={activity.goal} max={GOAL_MAX_CHARS} onChange={onGoalChange} tag={briefTag('goal')} />
      <TextCard label="Target Audience" target="audience" proofreadKey="audience" value={activity.audienceDescription} max={AUDIENCE_MAX_CHARS} onChange={onAudienceChange} tag={briefTag('audience')} />
    </div>
  )
}
