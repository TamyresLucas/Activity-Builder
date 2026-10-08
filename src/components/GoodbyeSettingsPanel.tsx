import { Button, Input, Switch } from '@discuss-ds/ui'
import { X } from '@phosphor-icons/react'
import { METHODS } from '../methods'
import type { Activity } from '../types'

interface Props {
  activity: Activity
  onChange: (updates: Partial<Pick<Activity, 'redirectEnabled' | 'redirectUrl' | 'collectInterest'>>) => void
  onClose: () => void
}

/** Settings for the goodbye message, in the same sidebar slot as a question's settings. */
export function GoodbyeSettingsPanel({ activity, onChange, onClose }: Props) {
  const { redirectEnabled, redirectUrl, collectInterest } = activity
  // Interest in a future live interview is only asked in an AI interview.
  const showInterest = METHODS[activity.method].aiModerator

  return (
    <aside className="flex w-[400px] shrink-0 flex-col border-l border-border bg-card" aria-label="Goodbye message settings">
      <div className="flex h-16 items-center justify-between border-b border-border px-5">
        <h2 className="text-base font-semibold">Goodbye Message</h2>
        <Button variant="ghost" size="icon" aria-label="Close" onClick={onClose}>
          <X size={18} />
        </Button>
      </div>

      <div className="flex flex-1 flex-col gap-8 overflow-y-auto p-5">
        <section className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3">
            <h3 id="redirect-title" className="text-base font-semibold text-surface-foreground">Redirect to URL</h3>
            <Switch aria-labelledby="redirect-title" checked={redirectEnabled} onCheckedChange={(redirectEnabled) => onChange({ redirectEnabled })} />
          </div>
          <p className="text-ui-caption text-secondary-muted-foreground">
            If redirect is chosen, no goodbye message is displayed. The respondent is automatically redirected to the URL specified below.
          </p>
          <Input
            label="URL"
            type="url"
            placeholder="https://"
            disabled={!redirectEnabled}
            value={redirectUrl}
            onChange={(e) => onChange({ redirectUrl: e.target.value.trim() })}
          />
        </section>

        {showInterest && (
          <section className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-3">
              <h3 id="interest-title" className="text-base font-semibold text-surface-foreground">Collect interest</h3>
              <Switch aria-labelledby="interest-title" checked={collectInterest} onCheckedChange={(collectInterest) => onChange({ collectInterest })} />
            </div>
            <p className="text-ui-caption text-secondary-muted-foreground">
              Respondents can indicate if they are interested in participating in a future Live Interview. If yes, they will be Tech Checked
              after the activity. <span className="text-accent-foreground">Learn more</span>.
            </p>
            <p className="rounded-md bg-secondary p-4 text-body-small text-surface-foreground">
              Recommended: Enable <span className="text-accent-foreground">Candidate Availability Collection</span>. This will let you determine which of
              your upcoming scheduled interview dates &amp; times work for each respondent.
            </p>
          </section>
        )}
      </div>
    </aside>
  )
}
