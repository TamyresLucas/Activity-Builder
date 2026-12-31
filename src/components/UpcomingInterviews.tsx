import { useState } from 'react'
import { Button, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, TabItem, TabNavigation, Tabs, TabsContent, Tag } from '@discuss-ds/ui'
import { TIMEZONES, UPCOMING_INTERVIEWS, whenIn, type Timezone } from '../upcomingInterviews'
import { MARKETS, Person } from './PastSessions'
import avatarUrl from '../assets/avatar.png'

/**
 * The live interviews coming up, in the Upcoming Live Interviews card (Tamy, 2026-12-31): a short list, soonest first, that the tabs filter to the ones the researcher moderates, with its times in the
 * timezone picked. Each is titled with the person interviewed, its study in a badge (Tamy, same day). No table with a search and pages, as past ones have: there are few. Join does nothing yet, like the page's other platform controls.
 */
export function UpcomingInterviews() {
  const [whose, setWhose] = useState('all')
  const [timezone, setTimezone] = useState<Timezone>('America/Toronto')
  return (
    <Tabs value={whose} onValueChange={setWhose} className="flex flex-col gap-3">
      {/* All / Assigned to me (the right panel's tab style) starts the row under the description, with a small Timezone at its right end (Tamy, 2026-12-23), so the title's row has room for the
          buttons; Timezone goes under it when the card is too narrow for both. */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <TabNavigation aria-label="Whose interviews">
          <TabItem value="all">All</TabItem>
          <TabItem value="mine">Assigned to me</TabItem>
        </TabNavigation>
        {/* No visible label (Tamy, 2026-12-23): the timezone's name says what it is, and aria-label names it for screen readers. */}
        <Select value={timezone} onValueChange={(v) => setTimezone(v as Timezone)}>
          <SelectTrigger size="sm" className="w-44" aria-label="Timezone"><SelectValue /></SelectTrigger>
          <SelectContent>
            {TIMEZONES.map((z) => <SelectItem key={z} value={z}>{z}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      {['all', 'mine'].map((tab) => (
        <TabsContent key={tab} value={tab} className="mt-0">
          <ul aria-label="Upcoming interviews" className="flex flex-col gap-2">
            {UPCOMING_INTERVIEWS.filter((i) => tab === 'all' || i.moderator === 'You').map((i) => (
              <li key={i.id} className="flex flex-col items-start gap-2 rounded-md border border-border p-4 text-body-small text-surface-foreground">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="text-ui-label">{i.respondent}</span>
                  <span className="flex items-center gap-1.5">
                    <span role="img" aria-label={MARKETS[i.market].name}>{MARKETS[i.market].flag}</span>
                    {i.language}
                  </span>
                </div>
                <span className="text-body-xs text-secondary-muted-foreground">{whenIn(timezone, i)}</span>
                {/* Assigned to me has no moderator: it is always the researcher (Tamy, 2026-12-31). */}
                {tab === 'all' && (
                  <span className="relative text-body-xs text-secondary-muted-foreground">
                    <span className="sr-only">Moderator: </span><Person name={i.moderator} src={i.moderator === 'You' ? avatarUrl : undefined} />
                  </span>
                )}
                {/* The study and Join share the card's last row (Tamy, 2026-12-31). */}
                <div className="flex w-full items-center justify-between gap-3">
                  {/* A long study name wraps, so Join stays in the card. */}
                  <Tag variant="default" className="h-auto min-w-0 shrink whitespace-normal">{i.study}</Tag>
                  <Button size="sm" className="shrink-0" aria-label={`Join the interview with ${i.respondent}`}>Join</Button>
                </div>
              </li>
            ))}
          </ul>
        </TabsContent>
      ))}
    </Tabs>
  )
}
