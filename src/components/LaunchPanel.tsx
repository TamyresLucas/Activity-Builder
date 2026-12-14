import { useState } from 'react'
import { Button, Tooltip, TooltipContent, TooltipTrigger } from '@discuss-ds/ui'
import { Check, Copy, Eye } from '@phosphor-icons/react'
import type { Activity } from '../types'
import { respondentLink, toRespondentActivity } from '../respondentLink'
import { estimateMinutes } from '../methods'

/** Where the Respondent Experience runs (its own repo for now, Tamy 2026-12-14): `VITE_RESPONDENT_URL`, or its dev server locally. Unset in a production build means there is none yet. */
const RESPONDENT_URL: string = import.meta.env.VITE_RESPONDENT_URL || (import.meta.env.DEV ? 'http://localhost:5174' : '')

/** A button for a part of the platform this prototype does not have: shown as it is today, saying so on hover. */
function Elsewhere({ label, variant }: { label: string; variant?: 'outline' }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button variant={variant} aria-disabled onClick={(e) => e.preventDefault()}>
          {label}
        </Button>
      </TooltipTrigger>
      <TooltipContent>Opens in the Discuss platform. Not part of this prototype.</TooltipContent>
    </Tooltip>
  )
}

/**
 * The Launch tab, as the platform's launch page is today (Jilleun and Zolin, 2026-11-18 and 2026-11-20: copy it and change nothing; "get rid of that illustration"): find participants
 * through the panel, or invite your own through Respondent Hub or a shareable link. Recruiting and Respondent Hub live elsewhere in the platform; Copy Link copies this study's link to the Respondent Experience, which carries the
 * study itself while the two apps have no shared backend (`src/respondentLink.ts`).
 */
export function LaunchPanel({ activity }: { activity: Activity }) {
  const [copied, setCopied] = useState(false)
  const copy = () =>
    void respondentLink(RESPONDENT_URL, toRespondentActivity({ ...activity, estimatedMinutes: estimateMinutes(activity) }))
      .then((link) => navigator.clipboard?.writeText(link))
      .then(() => {
        setCopied(true)
        window.setTimeout(() => setCopied(false), 2000)
      }, () => undefined)
  // Opens the Respondent Experience in its preview, with Desktop and Mobile views (Tamy, 2026-12-14). Opened before the link is ready so the browser allows the new tab.
  const preview = () => {
    const tab = window.open('', '_blank')
    void respondentLink(RESPONDENT_URL, toRespondentActivity({ ...activity, estimatedMinutes: estimateMinutes(activity) })).then((link) => {
      if (tab) tab.location.href = `${link}&preview=1`
    })
  }
  return (
    <main className="min-h-0 flex-1 overflow-y-auto" aria-label="Launch">
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-10 px-6 py-12">
        <section className="flex flex-col gap-6 rounded-lg border border-border bg-surface p-8 sm:flex-row sm:items-center sm:justify-between" aria-labelledby="launch-find">
          <div className="flex max-w-150 flex-col gap-2">
            <h2 id="launch-find" className="text-heading-h4 text-surface-foreground">Find Your Participants</h2>
            <p className="text-body-base text-secondary-muted-foreground">Use recruitment credits to recruit your target audience, build a screener, and choose respondents in minutes.</p>
          </div>
          <Elsewhere label="Recruit from Panel" />
        </section>
        <section className="flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between" aria-labelledby="launch-invite">
          <div className="flex max-w-150 flex-col gap-2">
            <h2 id="launch-invite" className="text-heading-h4 text-surface-foreground">Send Invite to My Participants</h2>
            <p className="text-body-base text-secondary-muted-foreground">Use Respondent Hub to send the study invites to your selected respondents, or copy a shareable link to this study that you can send directly in emails, screeners, or more.</p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-3">
            <Elsewhere label="Respondent Hub" variant="outline" />
            {RESPONDENT_URL && (
              <Button variant="outline" onClick={preview}>
                <Eye size={16} aria-hidden /> Preview
              </Button>
            )}
            {RESPONDENT_URL ? (
              <Button variant="outline" onClick={copy} aria-live="polite">
                {copied ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />} {copied ? 'Link copied' : 'Copy Link'}
              </Button>
            ) : (
              <Elsewhere label="Copy Link" variant="outline" />
            )}
          </div>
        </section>
      </div>
    </main>
  )
}
