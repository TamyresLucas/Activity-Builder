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
              <li key={i.id} className="flex items-start justify-between gap-3 rounded-md border border-border p-4">
                <div className="flex min-w-0 flex-col items-start gap-2 text-body-small text-surface-foreground">
                  <span className="text-ui-label">{i.respondent}</span>
                  <span className="text-body-xs text-secondary-muted-foreground">{whenIn(timezone, i)}</span>
                  {/* Assigned to me has no moderator: it is always the researcher (Tamy, 2026-12-31). */}
                  {tab === 'all' && (
                    <span className="flex flex-wrap items-center gap-1.5 text-body-xs text-secondary-muted-foreground">
                      Moderator <Person name={i.moderator} src={i.moderator === 'You' ? avatarUrl : undefined} />
                    </span>
                  )}
                  <span className="flex flex-wrap items-center gap-x-3 gap-y-2">
                    <Tag variant="default">{i.study}</Tag>
                    <span className="flex items-center gap-1.5">
                      <span role="img" aria-label={MARKETS[i.market].name}>{MARKETS[i.market].flag}</span>
                      {i.language}
                    </span>
                  </span>
                </div>
                <Button size="sm" className="shrink-0" aria-label={`Join the interview with ${i.respondent}`}>Join</Button>
              </li>
            ))}
          </ul>
        </TabsContent>
      ))}
    </Tabs>
  )
}
