import { AIMiniAvatar, Field, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, StatCard, Textarea } from '@discuss-ds/ui'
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

/** The Summary tab of the left panel: the language, the activity's numbers, and the research goal and target audience (always editable). */
export function ActivitySummary({ activity, onGoalChange, onAudienceChange, viewLanguage, translatingTo, translateError, onViewLanguageChange }: Props) {
  return (
    <div className="flex flex-col gap-6">
      <Field label="Language" description={translateError ?? undefined} status={translateError ? 'error' : undefined}>
        {(control) => (
          <Select value={viewLanguage} onValueChange={onViewLanguageChange} disabled={!!translatingTo}>
            <SelectTrigger {...control}>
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
      <Field label="Research Goal">{(control) => <Textarea {...control} className="resize-none" value={activity.goal} onChange={(e) => onGoalChange(e.target.value)} />}</Field>
      <Field label="Target Audience">
        {(control) => <Textarea {...control} className="resize-none" value={activity.audienceDescription} onChange={(e) => onAudienceChange(e.target.value)} />}
      </Field>
    </div>
  )
}
