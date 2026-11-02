import { useEffect, useRef, useState, type ReactNode } from 'react'
import { AIMiniAvatar, Button, DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuTrigger, Field, InlineEdit, QuestionCard, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, StatCard, Tooltip, TooltipContent, TooltipTrigger } from '@discuss-ds/ui'
import { CaretDown, CheckCircle, Sparkle, Warning, WarningCircle } from '@phosphor-icons/react'
import { RECOMMENDED_MAX_MINUTES, estimateMinutes } from '../methods'
import { useAiNotice } from '../ai/availability'
import { useQuality } from '../quality/QualityContext'
import { activityFindings } from '../quality/evaluate'
import { keepEditing } from '../keepEditing'
import { markProps, useProofread } from '../proofread'
import { QualityCheckBar, noteUnits } from './QualityCheckBar'
import { FeedbackList } from './FeedbackList'
import { ALL_PROFILES, ALL_PROFILES_LABEL, PROJECT_AUDIENCE_PROFILES, allowsMultiple, audienceNameFor, selectedProfiles, selectionOf } from '../projectAudiences'
import { shownOnText, withInlineMarks } from '../quality/inline'
import { LineListEdit } from './LineListEdit'
import { DEDUCTION, ERROR_DEDUCTION } from '../quality/score'
import { InferredTag } from './InferredTag'
import { improvedFor, useImprovements } from '../improvements'
import { LANGUAGES, availableLanguages } from '../options'
import { coverageKey } from '../ai/wording'
import { objectivesFromLines } from '../ai/objectives'
import { MAX_OBJECTIVES, MIN_OBJECTIVES, MIN_OBJECTIVE_LENGTH, objectivesOf, type Activity, type BriefField, type LearningObjective } from '../types'

interface Props {
  activity: Activity
  onGoalChange: (goal: string) => void
  onObjectivesChange: (objectives: LearningObjective[]) => void
  /** The researcher's answer to a goal or audience the AI wrote: a thumbs up keeps it, a thumbs down comes with what they want instead. */
  onConfirmBrief?: (field: BriefField) => void
  onRejectBrief?: (field: BriefField, wanted: string) => void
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
export function TextCard({ label, value, max, min = MIN_CHARS, placeholder, onChange, target, proofreadKey, tag, withNotes = true }: { label: string; value: string; max: number; /** The fewest characters the editor saves (default: the goal's 150). */ min?: number; placeholder?: string; onChange: (text: string) => void; target?: string; proofreadKey: string; tag?: ReactNode; /** False where the notes about this text are shown elsewhere (the Context for AI's are on its question card). */ withNotes?: boolean }) {
  const quality = useQuality()
  const findings = withNotes ? quality.report.byTarget[target ?? ''] ?? [] : []
  const proofread = useProofread()
  // The AI's rewrite of the research goal sits on the goal (a warning mark with its card on it), so it is not also listed under the card.
  const onText = quality.readOnly ? new Set<(typeof findings)[number]>() : shownOnText(findings, value, (f) => f.fix === target)
  const listed = findings.filter((f) => !onText.has(f))
  const units = quality.readOnly ? findings.length : noteUnits(listed, findings, [{ text: value, pick: (f) => f.fix === target }])
  const textProps = onText.size ? withInlineMarks(markProps(proofread, proofreadKey, value, onChange), value, findings, (f) => f.fix === target, quality.dismiss) : markProps(proofread, proofreadKey, value, onChange)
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
          minLength={min}
          maxLength={max}
          showLimits
          submitOnEnter
          className="-mx-3 w-auto"
          aria-label={label}
          value={value}
          placeholder={placeholder ?? `Add the ${label.toLowerCase()}`}
          onValueChange={onChange}
          textClassName="whitespace-pre-line"
          {...textProps}
        />
      </div>
      {/* The same bottom strip a question card has for its errors and recommendations; it is only there when there is one. */}
      {(listed.length > 0 || units > 1) && (
        <div className="border-t border-border px-2 py-2 text-body-small text-surface-foreground">
          <QualityCheckBar findings={findings} units={units} />
          {listed.length > 0 && <FeedbackList findings={listed} />}
        </div>
      )}
    </QuestionCard>
  )
}

/**
 * The learning objectives, written as one line each in the same inline editor the goal and the audience profile use (same character range), listed with a check mark for an objective with at
 * least one question that covers it and a bullet for one with none yet (`LineListEdit`). A click anywhere on the card edits the text; adding, removing and reordering objectives are just
 * adding, removing and moving lines. What the checks say (none, not linked, a topic no question covers) sits under the card.
 */
function ObjectivesCard({ activity, onChange, tag }: { activity: Activity; onChange: (objectives: LearningObjective[]) => void; tag?: ReactNode }) {
  const objectives = objectivesOf(activity)
  const findings = useQuality().report.byTarget.objectives ?? []
  const [open, setOpen] = useState(false)
  // An objective is fulfilled when a question is linked to it and, once the AI has read the questions against the objectives, it did not find the topic uncovered.
  const review = activity.coverageReview && activity.coverageReview.key === coverageKey(activity) ? activity.coverageReview : undefined
  const fulfilled = (o: LearningObjective) => activity.questions.some((q) => q.objectiveId === o.id) && !review?.gaps.some((g) => g.objectiveId === o.id)
  /** The lines as objectives: one kept or reworded in place keeps its id, so the questions linked to it stay linked. */
  const commit = (lines: string[]) => onChange(objectivesFromLines(lines, objectives))
  const validate = (lines: string[]) => {
    if (lines.length < MIN_OBJECTIVES) return `At least ${MIN_OBJECTIVES} learning objectives: one per line.`
    if (lines.length > MAX_OBJECTIVES) return `At most ${MAX_OBJECTIVES} learning objectives: one per line.`
    if (lines.some((l) => l.length < MIN_OBJECTIVE_LENGTH)) return `Each line is one learning objective of at least ${MIN_OBJECTIVE_LENGTH} characters.`
    return null
  }
  return (
    <QuestionCard
      className={`flex w-full cursor-text flex-col gap-0 rounded-xl border p-0 transition-shadow focus-within:border-accent hover:shadow-lg ${findings.some((f) => f.severity === 'blocking') ? 'border-destructive' : 'border-border'}`}
      onMouseDown={keepEditing}
      onClick={(e) => {
        // A click on the card's padding or label starts the edit, as if the list had been clicked.
        if (!(e.target as HTMLElement).closest('button, textarea')) setOpen(true)
      }}
    >
      <div className="flex flex-col gap-2 p-4">
        <p className="flex items-center gap-2 text-ui-label text-surface-foreground">
          Learning Objectives
          {tag}
        </p>
        <LineListEdit
          items={objectives.map((o) => ({ key: o.id, text: o.text, checked: fulfilled(o) }))}
          onCommit={commit}
          label="Learning objectives"
          support="Enter one line per learning objective."
          placeholder="Add the learning objectives"
          minLength={MIN_CHARS}
          maxLength={AUDIENCE_MAX_CHARS}
          validate={validate}
          proofreadKey="objectives"
          open={open}
          onEditingChange={(now) => !now && setOpen(false)}
        />
      </div>
      {findings.length > 0 && (
        <div className="border-t border-border px-2 py-2 text-body-small text-surface-foreground">
          <QualityCheckBar findings={findings} />
          <FeedbackList findings={findings} />
        </div>
      )}
    </QuestionCard>
  )
}

/**
 * The audience profile: who the study addresses, chosen from the audience profiles of the project (configured at the project level, which is out of scope here): all of them, or one (several when the
 * project has more than two). A field of the Settings, below the research type; what is selected is described under it as plain text, there is no custom profile, and what the checks say sits below.
 */
export function AudienceProfileField({ activity, onSelect, tag }: { activity: Activity; onSelect: (selection: string) => void; tag?: ReactNode }) {
  const quality = useQuality()
  const findings = quality.report.byTarget.audience ?? []
  const selection = activity.audienceSelection
  const shown = selectedProfiles(selection).map((p) => p.text)
  const chosen = selectedProfiles(selection).map((p) => p.id)
  const description =
    shown.length > 0 ? (
      <span className="flex flex-col gap-1">
        {shown.map((t) => (
          <span key={t} className="flex gap-2">
            {shown.length > 1 && <span aria-hidden>•</span>}
            <span className="min-w-0 flex-1">{t}</span>
          </span>
        ))}
      </span>
    ) : undefined
  return (
    <div className="flex flex-col gap-2" onMouseDown={keepEditing}>
      <Field label={<span className="flex items-center gap-2">Audience profile{tag}</span>} description={description}>
        {(control) =>
          allowsMultiple() ? (
            // More than two profiles: any number of them can be chosen. Choosing every profile is "All audience profiles"; clearing the last one is not allowed (a study always has an audience).
            <DropdownMenu>
              <DropdownMenuTrigger asChild disabled={quality.readOnly}>
                <Button {...control} variant="outline" aria-label="Audience profile" className="w-full justify-between">
                  <span className="min-w-0 truncate text-left">{selection ? audienceNameFor(selection) : 'Select who this study is for'}</span>
                  <CaretDown size={16} aria-hidden />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-(--radix-dropdown-menu-trigger-width)">
                <DropdownMenuCheckboxItem checked={selection === ALL_PROFILES} onSelect={(e) => e.preventDefault()} onCheckedChange={() => onSelect(ALL_PROFILES)}>
                  {ALL_PROFILES_LABEL}
                </DropdownMenuCheckboxItem>
                {PROJECT_AUDIENCE_PROFILES.map((p) => (
                  <DropdownMenuCheckboxItem
                    key={p.id}
                    checked={chosen.includes(p.id)}
                    onSelect={(e) => e.preventDefault()}
                    onCheckedChange={(on) => {
                      const next = selectionOf(on ? [...chosen, p.id] : chosen.filter((id) => id !== p.id))
                      if (next) onSelect(next)
                    }}
                  >
                    {p.name}
                  </DropdownMenuCheckboxItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <Select value={selection} onValueChange={onSelect} disabled={quality.readOnly}>
              <SelectTrigger {...control} aria-label="Audience profile">
                <SelectValue placeholder="Select who this study is for" />
              </SelectTrigger>
              <SelectContent>
                {PROJECT_AUDIENCE_PROFILES.length > 1 && <SelectItem value={ALL_PROFILES}>{ALL_PROFILES_LABEL}</SelectItem>}
                {PROJECT_AUDIENCE_PROFILES.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )
        }
      </Field>
      {findings.length > 0 && (
        <div className="-mx-2 text-body-small text-surface-foreground">
          <QualityCheckBar findings={findings} />
          <FeedbackList findings={findings} />
        </div>
      )}
    </div>
  )
}

// The state icons beside a stat's value: check (good), warning (worth a look), error (a problem).
const GoodIcon = <CheckCircle size={20} className="text-success-foreground" aria-hidden />
const WarnIcon = <Warning size={20} className="text-warning-foreground" aria-hidden />
const ErrorIcon = <WarningCircle size={20} className="text-destructive-foreground" aria-hidden />

/** What a stat's card offers: the reason and the button that has the AI fix it. */
interface StatFix {
  message: string
  actionLabel: string
  busyLabel: string
  run: () => Promise<void>
}

/**
 * A stat with the same white card a highlighted text opens, shown on hover or focus (and closed by Escape, an outside click or the pointer leaving): just the rationale and the button that
 * has the AI fix what it describes.
 */
function StatWithCard({ stat, card, content, align = 'right' }: { stat: ReactNode; card?: StatFix; /** Instead of a reason with a button: any content, no action (the Quality stat's list). */ content?: ReactNode; align?: 'left' | 'right' }) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    const onDown = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false)
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onDown)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onDown)
    }
  }, [open])
  return (
    <div ref={box} className="relative" onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)} onFocus={() => setOpen(true)}>
      {stat}
      {open && (
        <div role="dialog" className={`absolute top-full z-40 pt-2 ${align === 'right' ? 'right-0' : 'left-0'}`}>
          <div className="flex w-72 flex-col gap-3 rounded-md border border-border bg-surface p-4 text-left shadow-md">
            {card && <p className="min-w-0 break-words text-body-small text-surface-foreground">{card.message}</p>}
            {content}
            {card && (
              <div className="flex items-center justify-end gap-3">
                <Button
                  size="sm"
                  disabled={busy}
                  aria-busy={busy}
                  onClick={() => {
                    setBusy(true)
                    void card.run().finally(() => {
                      setBusy(false)
                      setOpen(false)
                    })
                  }}
                >
                  {busy ? card.busyLabel : card.actionLabel}
                </Button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

/** A stat that warns when it is too high: the yellow card explains why on hover or focus; with a `card` the explanation is the highlight's card with the button that fixes it. */
function LimitStat({ label, value, tooLong, why, card, always }: { label: string; value: string | number; tooLong: boolean; why: string; card?: StatFix; /** The explanation is on hover or focus even when the number is within the limit. */ always?: boolean }) {
  const stat = <StatCard variant={tooLong ? 'warning' : 'default'} label={label} value={value} icon={tooLong ? WarnIcon : undefined} tabIndex={tooLong || always ? 0 : undefined} />
  if (!tooLong && !always) return stat
  if (card) return <StatWithCard stat={stat} card={card} />
  return (
    <Tooltip>
      <TooltipTrigger asChild>{stat}</TooltipTrigger>
      <TooltipContent>{why}</TooltipContent>
    </Tooltip>
  )
}

/** A count of things to look at: a green "None" when there are none, otherwise the count in the given state with an explanation on hover or focus. */
function CountStat({ label, count, variant, why, card }: { label: string; count: number; variant: 'warning' | 'destructive'; why: string; card?: StatFix }) {
  if (count === 0) return <StatCard variant="success" label={label} value="All good" icon={GoodIcon} />
  if (card) return <StatWithCard align="left" card={card} stat={<StatCard variant={variant} label={label} value={count} icon={variant === 'destructive' ? ErrorIcon : WarnIcon} tabIndex={0} />} />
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
function QualityStat({ activity }: { activity: Activity }) {
  const { report } = useQuality()
  const { band, message } = report
  const variant = band === 'high' ? 'success' : band === 'medium' ? 'warning' : 'destructive'
  const icon = band === 'high' ? GoodIcon : band === 'medium' ? WarnIcon : ErrorIcon
  const stat = <StatCard variant={variant} label="Quality" value={band === 'high' ? 'High' : band === 'medium' ? 'Medium' : 'Low'} icon={icon} tabIndex={0} />
  // What lowers the score, the most first: each open issue with where it is (the points it takes off set the order and are not shown).
  const where = (target: string) => {
    const at = activity.questions.findIndex((q) => q.id === target)
    if (at >= 0) return `Question ${at + 1}`
    return ({ welcome: 'Welcome message', goodbye: 'Goodbye message', goal: 'Research goal', audience: 'Audience profile', objectives: 'Learning objectives', interview: 'The interview' } as Record<string, string>)[target] ?? 'The study'
  }
  const impacting = report.findings
    .map((f) => ({ f, points: f.severity === 'blocking' ? ERROR_DEDUCTION : DEDUCTION[f.impact] }))
    .filter((x) => x.points > 0)
    .sort((a, b) => b.points - a.points)
  const SHOWN_ISSUES = 8
  return (
    <StatWithCard
      stat={stat}
      content={
        <div className="flex flex-col gap-2 text-body-small text-surface-foreground">
          <p>{impacting.length === 0 ? 'Nothing lowers the score.' : message}</p>
          {impacting.length > 0 && (
            <ul className="flex max-h-60 flex-col gap-1.5 overflow-y-auto">
              {impacting.slice(0, SHOWN_ISSUES).map(({ f }) => (
                <li key={f.key + f.target} className="flex gap-2">
                  <span aria-hidden>•</span>
                  <span className="min-w-0 flex-1">
                    <span className="text-ui-label">{where(f.target)}: </span>
                    {f.summary || f.headline}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {impacting.length > SHOWN_ISSUES && <p className="text-secondary-muted-foreground">And {impacting.length - SHOWN_ISSUES} more that lower it less.</p>}
        </div>
      }
    />
  )
}

/** The Summary tab of the left panel: the language, the activity's numbers, and the research goal and audience profile (always editable). */
/** The language dropdown at the top of the Summary, to look at a translation. Hidden for now (2026-11-02); the code stays so it can come back. */
const SHOW_LANGUAGE_SWITCH = false

export function ActivitySummary({ activity, onGoalChange, onObjectivesChange, onConfirmBrief, onRejectBrief, viewLanguage, translatingTo, translateError, onViewLanguageChange, aiReview }: Props) {
  const { improvements, revert, keep, reject } = useImprovements()
  const briefTag = (field: BriefField) => {
    // The researcher's own goal or objectives, improved in Auto: the tag opens the original and why it changed; the AI's own words have the usual thumbs.
    const key = field === 'goal' ? 'goal' : 'objectives'
    const improved = improvedFor(improvements, key, field === 'goal' ? activity.goal : objectivesOf(activity).map((o) => o.text).join('\n'))
    if (improved) return <InferredTag improved={[improved]} onConfirm={() => keep(key)} onReject={(wanted) => reject(key, wanted)} onRevert={() => revert(key)} />
    return activity.inferredBrief?.includes(field) ? <InferredTag onConfirm={onConfirmBrief && (() => onConfirmBrief(field))} onReject={onRejectBrief && ((wanted) => onRejectBrief(field, wanted))} /> : null
  }
  const minutes = estimateMinutes(activity)
  const quality = useQuality()
  const { report } = quality
  const timeNote = report.findings.find((f) => f.rule === 'QLT-4')
  const listedActivity = activityFindings(report.findings).filter((f) => f.rule !== 'QLT-4')
  const aiNotice = useAiNotice()
  return (
    <div className="flex flex-col gap-6">
      {/* Only when there is a translation to switch to: with Autotranslate off the activity has one language, so there is nothing to choose. */}
      {SHOW_LANGUAGE_SWITCH && availableLanguages(activity.options).length > 1 && (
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
          {/* The number of questions, with no limit of its own: too many questions, or too many open-ended ones, shows in the completion time. */}
          <StatCard variant="default" label="Questions" value={activity.questions.length} />
          <LimitStat
            label="Expected completion time"
            always
            value={`${minutes} minutes`}
            tooLong={minutes > RECOMMENDED_MAX_MINUTES}
            // When the interview is too long its recommendation is this tooltip, not a card under the numbers.
            card={timeNote ? { message: [timeNote.headline, timeNote.detail].filter(Boolean).join(' '), actionLabel: 'Shorten the interview', busyLabel: 'Shortening…', run: () => quality.fix([timeNote]) } : undefined}
            why={timeNote ? [timeNote.headline, timeNote.detail].filter(Boolean).join(' ') : `Expected completion time is an estimate, not a measurement: the larger of every probe asked and 1.5 minutes per open-ended question, plus 2 minutes for the introduction and goodbye. Past ${RECOMMENDED_MAX_MINUTES} minutes more respondents drop out and answers get less careful. Aim for ${RECOMMENDED_MAX_MINUTES} or less.`}
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <CountStat
            label="Errors"
            count={report.errors}
            variant="destructive"
            why={report.errors === 1 ? 'One error stops this study from launching. Fix it first.' : `${report.errors} errors stop this study from launching. Fix them first.`}
            // The same card as a highlight's: the rationale and a button that fixes every error, one at a time.
            card={quality.readOnly ? undefined : { message: report.errors === 1 ? 'One error stops this study from launching.' : `${report.errors} errors stop this study from launching.`, actionLabel: report.errors === 1 ? 'Fix the error' : 'Fix all errors', busyLabel: 'Fixing…', run: () => quality.fixAllErrors() }}
          />
          <QualityStat activity={activity} />
        </div>
        {/* What the checks say about the activity as a whole (its completion time, too many open-ended questions, the question limit, a research type its method cannot do), under the numbers they are about. */}
        {listedActivity.length > 0 && (
          <div className="-mx-2">
            <FeedbackList findings={listedActivity} />
          </div>
        )}
        {aiReview && (
          <div className="flex flex-col gap-3">
            <Button variant="subtle" disabled={aiReview.busy} onClick={aiReview.onRun}>
              <Sparkle aria-hidden /> Run quality check
            </Button>
            {aiNotice && <p role="status" className="text-ui-caption text-destructive-foreground">{aiNotice}</p>}
          </div>
        )}
      </div>
      <TextCard label="Research Goal" target="goal" proofreadKey="goal" value={activity.goal} max={GOAL_MAX_CHARS} onChange={onGoalChange} tag={briefTag('goal')} />
      <ObjectivesCard activity={activity} onChange={onObjectivesChange} tag={briefTag('objectives')} />
    </div>
  )
}
