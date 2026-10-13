import { AIMiniAvatar, Field, InlineEdit, Label, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, StatCard } from '@discuss-ds/ui'
import { estimateMinutes } from '../methods'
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

/** The same inline editor the welcome message paragraph uses, here with the length range. */
function TextSummary({ label, value, max, onChange }: { label: string; value: string; max: number; onChange: (text: string) => void }) {
  return (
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
  )
}

/** The Summary tab of the left panel: the language, the activity's numbers, and the research goal and target audience (always editable). */
export function ActivitySummary({ activity, onGoalChange, onAudienceChange, viewLanguage, translatingTo, translateError, onViewLanguageChange }: Props) {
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
      <div className="grid grid-cols-2 gap-3">
        <StatCard variant="subtle" label="Total questions" value={activity.questions.length} />
        <StatCard variant="subtle" label="Completion time" value={`${estimateMinutes(activity)} minutes`} />
      </div>
      <div className="flex w-full flex-col gap-1.5">
        <Label>Research Goal</Label>
        <TextSummary label="Research Goal" value={activity.goal} max={GOAL_MAX_CHARS} onChange={onGoalChange} />
      </div>
      <div className="flex w-full flex-col gap-1.5">
        <Label>Target Audience</Label>
        <TextSummary label="Target Audience" value={activity.audienceDescription} max={AUDIENCE_MAX_CHARS} onChange={onAudienceChange} />
      </div>
    </div>
  )
}
