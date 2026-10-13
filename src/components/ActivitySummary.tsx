import { AIMiniAvatar, Field, InlineEdit, QuestionCard, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, StatCard, Tooltip, TooltipContent, TooltipTrigger } from '@discuss-ds/ui'
import { CheckCircle, Warning, WarningCircle } from '@phosphor-icons/react'
import { MAX_QUESTIONS, RECOMMENDED_MAX_MINUTES, RECOMMENDED_MAX_QUESTIONS, estimateMinutes, questionError } from '../methods'
import { LANGUAGES } from '../options'
import type { Activity } from '../types'

interface Props {
  activity: Activity
  onGoalChange: (goal: string) => void
  onAudienceChange: (text: string) => void
  /** The language being viewed: the written one, or one the content is shown translated into. */
  viewLanguage: string
  /** Set while the AI is translating into this language. */
  translatingTo: string | null
  translateError: string | null
  onViewLanguageChange: (language: string) => void
}

/** The goal may be 150 to 500 characters and the audience 150 to 1000; the editor refuses to save anything outside that and says why. */
const MIN_CHARS = 150
const GOAL_MAX_CHARS = 500
const AUDIENCE_MAX_CHARS = 1000

/**
 * A card with a label over the same inline editor the welcome message paragraph uses, here with the length range. Clicking anywhere on
 * the card (not only on the text) opens the editor; the card takes the accent border while it is being edited.
 */
function TextCard({ label, value, max, onChange }: { label: string; value: string; max: number; onChange: (text: string) => void }) {
  return (
    <QuestionCard
      className="flex w-full cursor-pointer flex-col gap-2 rounded-xl border border-border p-4 transition-shadow focus-within:border-accent hover:shadow-lg"
      onClick={(e) => {
        // A click on the card's padding or label starts the edit, as if the text had been clicked; clicks on the text or the open field are theirs.
        if ((e.target as HTMLElement).closest('button, textarea')) return
        e.currentTarget.querySelector<HTMLButtonElement>('button[aria-label$=". Edit"]')?.click()
      }}
    >
      <p className="text-ui-label text-surface-foreground">{label}</p>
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
      />
    </QuestionCard>
  )
}

// The state icons beside a stat's value: check (good), warning (worth a look), error (a problem).
const GoodIcon = <CheckCircle size={20} className="text-success-foreground" aria-hidden />
const WarnIcon = <Warning size={20} className="text-warning-foreground" aria-hidden />
const ErrorIcon = <WarningCircle size={20} className="text-destructive-foreground" aria-hidden />

/** A stat that warns when it is too high: the yellow card explains why on hover or focus. */
function LimitStat({ label, value, tooLong, why }: { label: string; value: string | number; tooLong: boolean; why: string }) {
  const card = <StatCard variant={tooLong ? 'warning' : 'subtle'} label={label} value={value} icon={tooLong ? WarnIcon : undefined} tabIndex={tooLong ? 0 : undefined} />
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
  if (count === 0) return <StatCard variant="success" label={label} value="None" icon={GoodIcon} />
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <StatCard variant={variant} label={label} value={count} icon={variant === 'destructive' ? ErrorIcon : WarnIcon} tabIndex={0} />
      </TooltipTrigger>
      <TooltipContent>{why}</TooltipContent>
    </Tooltip>
  )
}

/** The Summary tab of the left panel: the language, the activity's numbers, and the research goal and target audience (always editable). */
export function ActivitySummary({ activity, onGoalChange, onAudienceChange, viewLanguage, translatingTo, translateError, onViewLanguageChange }: Props) {
  const minutes = estimateMinutes(activity)
  // Questions in the error state: the type is not available in this method.
  const issues = activity.questions.filter((q) => questionError(activity.method, q.kind)).length
  // Questions that work but the review flagged as not following best practice (they carry a quality suggestion).
  const quality = activity.questions.filter((q) => !questionError(activity.method, q.kind) && q.qualityNote).length
  return (
    <div className="flex flex-col gap-6">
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
      {translatingTo && <AIMiniAvatar status="thinking" label={`Translating to ${LANGUAGES.find((l) => l.value === translatingTo)?.label ?? translatingTo}...`} />}
      <div className="flex flex-col gap-3">
        <div className="grid grid-cols-2 gap-3">
          <LimitStat
            label="Total questions"
            value={activity.questions.length}
            tooLong={activity.questions.length > RECOMMENDED_MAX_QUESTIONS}
            why={`More than ${RECOMMENDED_MAX_QUESTIONS} questions lose respondents. Aim for ${RECOMMENDED_MAX_QUESTIONS} or fewer (the limit is ${MAX_QUESTIONS}).`}
          />
          <LimitStat
            label="Completion time"
            value={`${minutes} minutes`}
            tooLong={minutes > RECOMMENDED_MAX_MINUTES}
            why={`Past ${RECOMMENDED_MAX_MINUTES} minutes more respondents drop out and answers get less careful. Aim for ${RECOMMENDED_MAX_MINUTES} or less.`}
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <CountStat
            label="Issues"
            count={issues}
            variant="destructive"
            why={issues === 1 ? 'One question uses a type this method does not offer.' : `${issues} questions use a type this method does not offer.`}
          />
          {quality === 0 ? (
            <StatCard variant="success" label="Quality" value="High" icon={GoodIcon} />
          ) : (
            <Tooltip>
              <TooltipTrigger asChild>
                <StatCard variant="warning" label="Quality" value="Low" icon={WarnIcon} tabIndex={0} />
              </TooltipTrigger>
              <TooltipContent>
                {quality === 1 ? 'One question is set up correctly but could be stronger by research best practice.' : `${quality} questions are set up correctly but could be stronger by research best practice.`}
              </TooltipContent>
            </Tooltip>
          )}
        </div>
      </div>
      <TextCard label="Research Goal" value={activity.goal} max={GOAL_MAX_CHARS} onChange={onGoalChange} />
      <TextCard label="Target Audience" value={activity.audienceDescription} max={AUDIENCE_MAX_CHARS} onChange={onAudienceChange} />
    </div>
  )
}
