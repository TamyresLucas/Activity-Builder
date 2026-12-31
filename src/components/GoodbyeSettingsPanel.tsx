import { Button, Input, Switch } from '@discuss-ds/ui'
import { X } from '@phosphor-icons/react'
import { METHODS } from '../methods'
import type { Activity } from '../types'

interface Props {
  activity: Activity
  onChange: (updates: Partial<Pick<Activity, 'redirectUrl' | 'collectInterest'>>) => void
  onClose: () => void
}

/** Settings for the goodbye message, in the same sidebar slot as a question's settings. */
export function GoodbyeSettingsPanel({ activity, onChange, onClose }: Props) {
  const { redirectUrl, collectInterest } = activity
  // Interest in a future live interview is only asked in an AI interview.
  const showInterest = METHODS[activity.method].aiModerator

  return (
    <aside className="flex w-(--right-panel-width) shrink-0 flex-col border-l border-border bg-surface" aria-label="Goodbye message settings">
      <div className="flex h-16 items-center justify-between border-b border-border px-5">
        <h2 className="text-body-section text-surface-foreground">Goodbye Message</h2>
        <Button variant="ghost" size="icon" aria-label="Close" onClick={onClose}>
          <X size={18} />
        </Button>
      </div>

      <div className="flex flex-1 flex-col gap-8 scroll-pb-(--phone-ask-ai-room) overflow-y-auto p-5 pb-[calc(var(--sys-space-unit)*5+var(--phone-ask-ai-room,0px)+var(--keyboard,0px))]">
        {/* Typing a URL is what turns the redirect on; there is no separate switch. */}
        <section>
          <Input
            label="Redirect to URL"
            description="If redirect is chosen, no goodbye message is displayed. The respondent is automatically redirected to the URL specified below."
            type="url"
            placeholder="https://"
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
              Respondents can indicate if they are interested in participating in a future Live interview. If yes, they will be Tech Checked
              after the study. <span className="text-accent-foreground">Learn more</span>.
            </p>
            <p className="rounded-md bg-secondary p-4 text-body-small text-surface-foreground">
              Enable <span className="text-accent-foreground">Candidate Availability Collection</span>. This will let you determine which of
              your upcoming scheduled interview dates &amp; times work for each respondent.
            </p>
          </section>
        )}
      </div>
    </aside>
  )
}
