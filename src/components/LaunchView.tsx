import { useMemo } from 'react'
import { Button, Tag } from '@discuss-ds/ui'
import { evaluate, evaluateBlockers } from '../quality/evaluate'
import { revisionOf } from '../quality/revision'
import type { Finding } from '../quality/types'
import type { Activity } from '../types'

interface Props {
  /** The activity as written (never a translated view). */
  activity: Activity
  /** The revision of the activity when the last full quality check finished, or undefined when none has run in this session. */
  checkedRevision?: string
  /** Goes back to Design with this target (a question id, 'welcome', 'goodbye', 'goal' or 'audience') selected. */
  onGo: (target: string) => void
  /** Goes back to Design and runs the quality check. */
  onRunCheck: () => void
}

const WHERE: Record<string, string> = { welcome: 'Welcome message', goodbye: 'Goodbye message', goal: 'Research goal', audience: 'Target audience', interview: 'The activity' }

/** Where a finding is: its question number and label, or the message or field it is about. */
const placeOf = (activity: Activity, f: Finding) => {
  const i = activity.questions.findIndex((q) => q.id === f.target)
  return i >= 0 ? `Question ${i + 1}` : (WHERE[f.target] ?? f.target)
}

/**
 * The Launch tab: a go/no-go gate on Blocking findings only. It re-runs the deterministic Blocking rules on the activity as it is now each time it opens
 * (never the result of the last full check, which the researcher may have edited since). Without blockers it says so, with how many warnings the last check
 * left and whether the activity has changed since that check. Launching itself is not part of this prototype.
 */
export function LaunchView({ activity, checkedRevision, onGo, onRunCheck }: Props) {
  // In the order they appear in the activity: the welcome message, the questions, the goodbye message.
  const blockers = useMemo(() => {
    const order = (f: Finding) => (f.target === 'welcome' ? -1 : f.target === 'goodbye' ? activity.questions.length : activity.questions.findIndex((q) => q.id === f.target))
    return evaluateBlockers(activity).sort((a, b) => order(a) - order(b))
  }, [activity])
  const warnings = useMemo(() => evaluate(activity).bySeverity.warning, [activity])
  const outOfDate = checkedRevision === undefined || checkedRevision !== revisionOf(activity)
  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto flex max-w-[720px] flex-col gap-6 px-8 py-16" role="region" aria-label="Launch check">
        {blockers.length > 0 ? (
          <>
            <div className="flex flex-col gap-2">
              <h1 className="text-heading-h3 text-foreground">Blocked by {blockers.length} {blockers.length === 1 ? 'finding' : 'findings'}</h1>
              <p className="text-body text-card-foreground">Fix {blockers.length === 1 ? 'it' : 'these'} before launching. Warnings and advisories never stop a launch; only these do.</p>
            </div>
            <ul className="flex flex-col gap-3">
              {blockers.map((f) => (
                <li key={f.key} className="flex items-start justify-between gap-4 rounded-xl border border-destructive bg-surface p-4" data-rule={f.rule}>
                  <div className="flex flex-col gap-1">
                    <span className="flex items-center gap-2">
                      <Tag variant="destructive">Blocking</Tag>
                      <span className="text-ui-label text-surface-foreground">{placeOf(activity, f)}</span>
                    </span>
                    <span className="text-body-small text-card-foreground">
                      {f.summary} {f.headline}
                      {f.detail ? ` ${f.detail}` : ''}
                    </span>
                  </div>
                  <Button size="sm" variant="outline" onClick={() => onGo(f.target)}>
                    Go to it
                  </Button>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <div className="flex flex-col gap-2">
            <h1 className="text-heading-h3 text-foreground">No blockers</h1>
            <p className="text-body text-card-foreground">
              {warnings === 0 ? 'No warnings' : `${warnings} ${warnings === 1 ? 'warning' : 'warnings'}`}
              {checkedRevision === undefined ? ' so far. No full check has run yet.' : ' from the last check.'}
              {checkedRevision !== undefined && outOfDate && ' It is out of date: the activity changed after it ran.'}
            </p>
            {outOfDate && (
              <div>
                <Button size="sm" variant="outline" onClick={onRunCheck}>
                  Run quality check
                </Button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
