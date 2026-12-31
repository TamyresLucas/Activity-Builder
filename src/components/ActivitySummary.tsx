import type { BriefStepField } from '../ai/useGeminiChat'
import { FEATURES } from '../features'
import { ASK_AI_TEXT_IDS, CardAskAi, useTapToAsk } from './CardAskAi'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { AIMiniAvatar, Button, Card, Field, InlineEdit, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, StatCard, DiffText } from '@discuss-ds/ui'
import { CheckCircle, Sparkle, Warning, WarningCircle } from '@phosphor-icons/react'
import { RECOMMENDED_MAX_MINUTES, estimateMinutes } from '../methods'
import { useAiNotice } from '../ai/availability'
import { useQuality } from '../quality/QualityContext'
import { withoutAiNotes } from '../quality/aiNotes'
import { activityFindings } from '../quality/evaluate'
import { keepEditing } from '../keepEditing'
import { markProps, useProofread } from '../proofread'
import { FeedbackList } from './FeedbackList'
import { LineListEdit } from './LineListEdit'
import { InferredRow, InferredTag } from './InferredTag'
import { InfoTip } from './InfoTip'
import { improvedFor, useImprovements } from '../improvements'
import { LANGUAGES, availableLanguages } from '../options'
import { coverageKey } from '../ai/wording'
import { objectivesFromLines } from '../ai/objectives'
import { useProposal } from '../reviewProposal'
import { MAX_OBJECTIVES, MIN_OBJECTIVES, MIN_OBJECTIVE_LENGTH, objectivesOf, type Activity, type BriefField, type LearningObjective } from '../types'

interface Props {
  /** Only this text's card (a phone's review step; Tamy, 2026-12-29). */
  only?: BriefStepField | null
  /** Without the numbers: on a phone the cards are above the Welcome card and the numbers in the menu (Tamy, 2026-12-29). */
  noStats?: boolean
  activity: Activity
  onGoalChange: (goal: string) => void
  /** The audience profile is a text of the researcher's own for now (decided 2026-11-02): the project's audience profiles do not exist yet. */
  onAudienceChange: (audience: string) => void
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
/** The Summary cards' text is softer than their titles in dark mode, so they are easier to scan (Tamy, 2026-12-30: dark only). At full strength while it is edited. */
const QUIET_IN_DARK = 'dark:[&:not(textarea)]:text-secondary-muted-foreground'

/**
 * A card with a label over the same inline editor the welcome message paragraph uses, here with the length range. Clicking anywhere on
 * the card (not only on the text) opens the editor. While it is edited only the text box takes the accent border; the card's own border stays as it is (Tamy, 2026-11-25).
 */
export function TextCard({ textClassName = '', label, value, max, min = MIN_CHARS, placeholder, onChange, target, proofreadKey, tag, withNotes = true, footer, action, askAi, proposed: given, focused, support, tip, below, labelled }: {
  /** Extra classes for the text. */ textClassName?: string;
  /** What the text is for, in an info icon's tooltip beside the label instead of a line under it (the Summary's cards and Background context; Tamy, 2026-12-30). */ tip?: string;
  /** A line under the label that says what the text is for (Tamy, 2026-12-02). */ support?: ReactNode;
  /** Content under the text inside the card, outside the editor (the background context's Attach button). */ below?: ReactNode;
  /** A review step's proposed text for this card, when the card is not found by `target` (a question's guidance in its settings). */ proposed?: string;
  /** The card a review step is about: highlighted and scrolled into view (Tamy, 2026-12-01). */ focused?: boolean; label: string; value: string; max: number; /** The fewest characters the editor saves (default: the goal's 150). */ min?: number; placeholder?: string; onChange: (text: string) => void; target?: string; proofreadKey: string; tag?: ReactNode; /** False where the notes about this text are shown elsewhere (the Context for AI's are on its question card). */ withNotes?: boolean; /** Content inside the card under the text (the background context's documents); clicks on it do not start editing the text. */ footer?: ReactNode; /** A control at the right end of the card's label line (the background context's add-document button). */ action?: ReactNode; /** The Ask AI toggle on the label line (Tamy, 2026-11-25): what it picks for the chat. */ askAi?: { id: string; label: string }; /** Reads labelled lines ("Decision: …") as bullets with bold labels (the inline editor's `labelledLines`); marks keep their card, and a click edits the plain text. */ labelled?: boolean }) {
  const quality = useQuality()
  const findings = withNotes ? withoutAiNotes(quality.report.byTarget[target ?? ''] ?? []) : []
  const proofread = useProofread()
  const textProps = markProps(proofread, proofreadKey, value, onChange)
  const fromReview = useProposal(target ?? '', value)
  const proposed = given !== undefined && given.trim() !== value.trim() ? given : fromReview
  const tap = useTapToAsk(askAi?.id)
  const cardRef = useRef<HTMLDivElement>(null)
  // When a review step's rewording shows or goes (Apply or Dismiss), an editor left open in the card is cancelled (Escape keeps the text as it is), so the card is back in its resting
  // state with no field border and no stale draft that would overwrite what Apply wrote (Tamy, 2026-12-04).
  const hasProposal = !!proposed
  useEffect(() => {
    cardRef.current?.querySelector('textarea')?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
  }, [hasProposal])
  useEffect(() => {
    // Scrolled into view in its own panel (never scrollIntoView, which scrolls the page too).
    const card = cardRef.current
    if (!focused || !card) return
    let box = card.parentElement
    while (box && !/(auto|scroll)/.test(getComputedStyle(box).overflowY)) box = box.parentElement
    if (box) box.scrollTo({ top: box.scrollTop + card.getBoundingClientRect().top - box.getBoundingClientRect().top - 16, behavior: 'smooth' })
  }, [focused])
  return (
    <Card
      ref={cardRef}
      data-text-card=""
      interactive
      tone={findings.some((f) => f.severity === 'blocking') ? 'error' : focused || tap?.tagged ? 'selected' : 'default'}
      className={`group/ask cursor-text ${focused ? 'shadow-lg' : ''}`}
      onMouseDown={keepEditing}
      {...tap?.handlers}
      onClick={(e) => {
        if (tap) return
        // A click on the card's padding or label starts the edit, as if the text had been clicked; clicks on the text or the open field are theirs.
        if ((e.target as HTMLElement).closest('button, textarea')) return
        // Not while a review step's rewording is shown (Tamy, 2026-12-04): the editor is hidden then, and one opened under it stayed open, with the old text, after Apply or Dismiss.
        if (proposed) return
        e.currentTarget.querySelector<HTMLButtonElement>('button[aria-label$=". Edit"]')?.click()
      }}
    >
      <div className="flex flex-col gap-2 p-4">
        <p className="flex items-center gap-2 text-body-section text-surface-foreground">
          {label}
          {tip && <InfoTip about={label.toLowerCase().replace(/\bai\b/g, 'AI')}>{tip}</InfoTip>}
          {(askAi || action) && (
            <span className="ml-auto flex items-center gap-1">
              {askAi && <CardAskAi id={askAi.id} label={askAi.label} />}
              {action}
            </span>
          )}
        </p>
        {/* What the card is for (Tamy, 2026-12-02), where it isn't in the info icon. */}
        {support && <p className="-mt-1 text-body-small text-secondary-muted-foreground">{support}</p>}
        <div data-rewording-text={proposed ? '' : undefined} className="flex flex-col gap-2">
        <InlineEdit
          multiline
          labelledLines={labelled}
          minLength={min}
          maxLength={max}
          showLimits
          submitOnEnter
          className="-mx-3 w-auto"
          aria-label={label}
          value={value}
          placeholder={placeholder ?? `Add the ${label.toLowerCase()}`}
          onValueChange={onChange}
          textClassName={`whitespace-pre-line ${textClassName}`}
          {...textProps}
        />
        {proposed && <DiffText before={value} after={proposed} className="text-body-base text-surface-foreground" />}
        </div>
        {below && (
          <div className="cursor-default" onMouseDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()}>
            {below}
          </div>
        )}
        {tag && <InferredRow>{tag}</InferredRow>}
      </div>
      {footer && (
        <div className="cursor-default border-t border-border p-4" onMouseDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()}>
          {footer}
        </div>
      )}
    </Card>
  )
}

/**
 * The learning objectives, written as one line each in the same inline editor the goal and the audience profile use (same character range), listed with a check mark for an objective with at
 * least one question that covers it and a bullet for one with none yet (`LineListEdit`). A click anywhere on the card edits the text; adding, removing and reordering objectives are just
 * adding, removing and moving lines. What the checks say (none, not linked, a topic no question covers) sits under the card.
 */
function ObjectivesCard({ activity, onChange, tag }: { activity: Activity; onChange: (objectives: LearningObjective[]) => void; tag?: ReactNode }) {
  const objectives = objectivesOf(activity)
  const findings = withoutAiNotes(useQuality().report.byTarget.objectives ?? [])
  const [open, setOpen] = useState(false)
  const tap = useTapToAsk(ASK_AI_TEXT_IDS.objectives)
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
    <Card
      interactive
      tone={findings.some((f) => f.severity === 'blocking') ? 'error' : tap?.tagged ? 'selected' : 'default'}
      className="group/ask cursor-text"
      onMouseDown={keepEditing}
      {...tap?.handlers}
      onClick={(e) => {
        if (tap) return
        // A click on the card's padding or label starts the edit, as if the list had been clicked.
        if (!(e.target as HTMLElement).closest('button, textarea')) setOpen(true)
      }}
    >
      <div className="flex flex-col gap-2 p-4">
        <p className="flex items-center gap-2 text-body-section text-surface-foreground">
          Learning objectives
          <InfoTip about="learning objectives">The topics you want to find out about</InfoTip>
          <span className="ml-auto">
            <CardAskAi id={ASK_AI_TEXT_IDS.objectives} label="learning objectives" />
          </span>
        </p>
        <LineListEdit
          textClassName={QUIET_IN_DARK}
          items={objectives.map((o) => ({ key: o.id, text: o.text, checked: FEATURES.objectiveChecks && fulfilled(o) }))}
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
        {tag && <InferredRow>{tag}</InferredRow>}
      </div>
    </Card>
  )
}

// The state icons beside a stat's value: check (good), warning (worth a look), error (a problem).
const GoodIcon = <CheckCircle size={20} className="text-success-foreground" aria-hidden />
const WarnIcon = <Warning size={20} className="text-warning-foreground" aria-hidden />
const ErrorIcon = <WarningCircle size={20} className="text-destructive-foreground" aria-hidden />

/** A count of things to look at: a green "All good" when there are none, otherwise the count in the given state. No pop up on hover (Tamy, 2026-11-06). */
function CountStat({ label, count, variant }: { label: string; count: number; variant: 'warning' | 'destructive' }) {
  if (count === 0) return <StatCard variant="success" label={label} value="All good" icon={GoodIcon} />
  return <StatCard variant={variant} label={label} value={count} icon={variant === 'destructive' ? ErrorIcon : WarnIcon} />
}

/** The quality shown as High, Medium or Low (the 0-100 score stays behind the scenes). No pop up on hover (Tamy, 2026-11-06). */
function QualityStat() {
  const { report } = useQuality()
  const { band } = report
  const variant = band === 'high' ? 'success' : band === 'medium' ? 'warning' : 'destructive'
  const icon = band === 'high' ? GoodIcon : band === 'medium' ? WarnIcon : ErrorIcon
  return <StatCard variant={variant} label="Quality" value={band === 'high' ? 'High' : band === 'medium' ? 'Medium' : 'Low'} icon={icon} />
}

/** The Errors and Quality cards, at the top of the Optimize tab above its filter (Tamy, 2026-11-05; they were in the Summary). */
/** The Run quality check button and the notice when no model answered. It sits in the Optimize tab under the Errors and Quality cards (Tamy, 2026-11-06); it has no tooltip. */
export function RunQualityCheck({ aiReview }: { aiReview: AiReviewControls }) {
  const aiNotice = useAiNotice()
  return (
    <div className="flex flex-col gap-3">
      <Button variant="subtle" className="w-full" disabled={aiReview.busy} onClick={aiReview.onRun}>
        <Sparkle aria-hidden /> Run quality check
      </Button>
      {aiNotice && <p role="status" className="text-body-small text-destructive-foreground">{aiNotice}</p>}
    </div>
  )
}

export function HealthStats() {
  const { report } = useQuality()
  return (
    <div className="grid grid-cols-2 gap-3">
      <CountStat label="Errors" count={report.errors} variant="destructive" />
      <QualityStat />
    </div>
  )
}

/** The study's numbers, at the top of the Summary. A phone shows them in its menu (`StudyStatsRow`). */
export function StudyStats({ activity }: { activity: Activity }) {
  const minutes = estimateMinutes(activity)
  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-3">
        {/* The number of questions, with no limit of its own: too many questions, or too many open-ended ones, shows in the completion time. */}
        <StatCard variant="default" label="Questions" value={activity.questions.length} />
        {/* No pop up on hover (Tamy, 2026-11-06); when the interview is too long the card turns yellow and "Shorten the interview" is in the Optimize tab. */}
        <StatCard variant={minutes > RECOMMENDED_MAX_MINUTES ? 'warning' : 'default'} label="Duration" value={`${minutes} minutes`} icon={minutes > RECOMMENDED_MAX_MINUTES ? WarnIcon : undefined} />
      </div>
      {/* How many questions are open-ended and how many closed (Tamy, 2026-11-05: the Errors and Quality cards moved to the Optimize tab). Open-ends counts open-ended questions, as the Study Plan does. */}
      <div className="grid grid-cols-2 gap-3">
        <StatCard variant="default" label="Open-ends" value={activity.questions.filter((q) => q.kind === 'open-end').length} />
        <StatCard variant="default" label="Closed-ends" value={activity.questions.filter((q) => q.kind !== 'open-end').length} />
      </div>
    </div>
  )
}

/** The same numbers in the phone's menu: one row right under its title, each number above its label, with square lines from edge to edge of the panel (Tamy, 2026-12-29); the title's own line is the top one. */
export function StudyStatsRow({ activity }: { activity: Activity }) {
  const minutes = estimateMinutes(activity)
  const long = minutes > RECOMMENDED_MAX_MINUTES
  const openEnds = activity.questions.filter((q) => q.kind === 'open-end').length
  const stats = [
    { label: 'Questions', value: activity.questions.length },
    { label: 'Minutes', value: minutes, warn: long },
    { label: 'Open-ends', value: openEnds },
    { label: 'Closed-ends', value: activity.questions.length - openEnds },
  ]
  return (
    <dl className="-mx-2 -mt-2 flex justify-between gap-1 border-b border-border px-4 py-3">
      {stats.map((s) => (
        // The label comes first for screen readers and shows under the number.
        <div key={s.label} className="flex flex-col-reverse justify-end gap-1">
          <dt className="whitespace-nowrap text-body-xxs font-normal text-secondary-muted-foreground">{s.label}</dt>
          <dd className={`flex items-center gap-1 text-ui-label ${s.warn ? 'text-warning-foreground' : 'text-surface-foreground'}`}>
            {s.value}
            {s.warn && <Warning size={14} role="img" aria-label="Longer than recommended" />}
          </dd>
        </div>
      ))}
    </dl>
  )
}

/** The Summary tab of the left panel: the language, the activity's numbers, and the research goal and audience profile (always editable). */
/** The language dropdown at the top of the Summary, to look at a translation. Hidden for now (2026-11-02); the code stays so it can come back. */
const SHOW_LANGUAGE_SWITCH = false

export function ActivitySummary({ only, noStats, activity, onGoalChange, onAudienceChange, onObjectivesChange, onConfirmBrief, onRejectBrief, viewLanguage, translatingTo, translateError, onViewLanguageChange }: Props) {
  const { improvements, revert, keep, reject } = useImprovements()
  const briefTag = (field: BriefField) => {
    // Off in the builder for now, except for a study imported from a file: there the tags say what the file did not have (2026-11-20).
    if (!FEATURES.builderInferredTags && !activity.importedFrom) return null
    // The researcher's own goal or objectives, improved in Auto: the tag opens the original and why it changed; the AI's own words have the usual thumbs.
    const key = field === 'goal' ? 'goal' : 'objectives'
    const improved = improvedFor(improvements, key, field === 'goal' ? activity.goal : objectivesOf(activity).map((o) => o.text).join('\n'))
    if (improved) return <InferredTag improved={[improved]} onConfirm={() => keep(key)} onReject={(wanted) => reject(key, wanted)} onRevert={() => revert(key)} />
    return activity.inferred?.includes(field) ? <InferredTag onConfirm={onConfirmBrief && (() => onConfirmBrief(field))} onReject={onRejectBrief && ((wanted) => onRejectBrief(field, wanted))} /> : null
  }
  const quality = useQuality()
  const { report } = quality
  const listedActivity = activityFindings(report.findings).filter((f) => f.rule !== 'QLT-4')
  return (
    <div className={`flex flex-col gap-6 ${noStats ? 'max-lg:gap-4' : ''}`}>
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
      {!only && <div className="flex flex-col gap-3 empty:hidden">
        {!noStats && <StudyStats activity={activity} />}
        {/* What the checks say about the activity as a whole (its completion time, too many open-ended questions, the question limit, a research type its method cannot do), under the numbers they are about. */}
        {/* With Optimize off they are steps of the chat review instead (Tamy, 2026-12-01: "this should be a note in the review"). */}
        {FEATURES.qualityCheck && listedActivity.length > 0 && (
          <div className="-mx-2">
            <FeedbackList findings={listedActivity} />
          </div>
        )}
      </div>}
      {(!only || only === 'goal') && <TextCard textClassName={QUIET_IN_DARK} label="Research goal" tip="What you want to learn, and why" askAi={{ id: ASK_AI_TEXT_IDS.goal, label: 'research goal' }} target="goal" proofreadKey="goal" value={activity.goal} max={GOAL_MAX_CHARS} onChange={onGoalChange} tag={briefTag('goal')} />}
      {(!only || only === 'audience') && <TextCard textClassName={QUIET_IN_DARK} label="Audience profile" tip="Who you want to interview" askAi={{ id: ASK_AI_TEXT_IDS.audience, label: 'audience profile' }} target="audience" proofreadKey="audience" value={activity.audienceDescription} max={AUDIENCE_MAX_CHARS} onChange={onAudienceChange} tag={briefTag('audience')} placeholder="Add the audience profile: who should take part" />}
      {!only && <ObjectivesCard activity={activity} onChange={onObjectivesChange} tag={briefTag('objectives')} />}
    </div>
  )
}
