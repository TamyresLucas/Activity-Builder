import { useRef, useState, type ReactNode } from 'react'
import { Button, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, TabItem, TabNavigation, Tabs, TabsContent, Tag } from '@discuss-ds/ui'
import { CalendarBlank, CaretDown, Copy, DotsThreeVertical, LinkSimple } from '@phosphor-icons/react'
import { MODERATORS, STUDIES, TIMEZONES, UPCOMING_INTERVIEWS, whenIn, type Timezone, type UpcomingInterview } from '../upcomingInterviews'
import { MARKETS, Person } from './PastSessions'
import avatarUrl from '../assets/avatar.png'

/**
 * The live interviews coming up, in the Upcoming Live Interviews card (Tamy, 2026-12-31): a short list, soonest first, that the tabs filter to the ones the researcher moderates, with its times in the
 * timezone picked. Each is titled with the person interviewed, its study in a badge (Tamy, same day). No table with a search and pages, as past ones have: there are few. The study and the moderator can be changed on the card. Join does nothing yet, like the page's other platform controls.
 */
export function UpcomingInterviews() {
  const [whose, setWhose] = useState('all')
  const [timezone, setTimezone] = useState<Timezone>('America/Toronto')
  /** With the studies and moderators picked on the cards, until the page is left: nothing is saved. */
  const [interviews, setInterviews] = useState(UPCOMING_INTERVIEWS)
  /** What the last pick did, for screen readers: a card can leave Assigned to me with it. */
  const [said, setSaid] = useState('')
  const mineTab = useRef<HTMLButtonElement>(null)
  const change = (id: string, to: Partial<Pick<UpcomingInterview, 'study' | 'moderator'>>) => setInterviews((all) => all.map((i) => (i.id === id ? { ...i, ...to } : i)))
  return (
    <Tabs value={whose} onValueChange={setWhose} className="relative flex flex-col gap-3">
      {/* All / Assigned to me (the right panel's tab style) starts the row under the description, with a small Timezone at its right end (Tamy, 2026-12-23), so the title's row has room for the
          buttons; Timezone goes under it when the card is too narrow for both. */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <TabNavigation aria-label="Whose interviews">
          <TabItem value="all">All</TabItem>
          <TabItem ref={mineTab} value="mine">Assigned to me</TabItem>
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
          {tab === 'mine' && !interviews.some((i) => i.moderator === 'You') && <p className="py-4 text-center text-body-small text-secondary-muted-foreground">No interviews assigned to you.</p>}
          <ul aria-label="Upcoming interviews" className="flex flex-col gap-2">
            {interviews.filter((i) => tab === 'all' || i.moderator === 'You').map((i) => (
              <li key={i.id} className="flex flex-col items-start gap-2 rounded-md border border-border p-4 text-body-small text-surface-foreground">
                <div className="flex w-full items-start justify-between gap-1">
                  <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="text-body-section">{i.respondent}</span>
                    <span className="flex items-center gap-1.5">
                      <span role="img" aria-label={MARKETS[i.market].name}>{MARKETS[i.market].flag}</span>
                      {i.language}
                    </span>
                  </div>
                  <InterviewMenu interview={i} />
                </div>
                <span className="text-body-xs text-secondary-muted-foreground">{whenIn(timezone, i)}</span>
                <Picker label={`Study of the interview with ${i.respondent}`} value={i.study} options={STUDIES} onPick={(study) => { change(i.id, { study }); setSaid(`Study changed to ${study}.`) }}>
                  {/* A long study name wraps. */}
                  <Tag variant="default" className="h-auto min-w-0 text-left whitespace-normal">{i.study} <CaretDown aria-hidden className="shrink-0" /></Tag>
                </Picker>
                {/* The moderator and Join share the card's last row, in both tabs (Tamy, 2026-12-31). */}
                <div className="flex w-full items-center justify-between gap-3">
                  <Picker
                    label={`Moderator of the interview with ${i.respondent}`}
                    value={i.moderator}
                    options={MODERATORS}
                    onPick={(moderator) => {
                      const leaves = tab === 'mine' && moderator !== 'You'
                      change(i.id, { moderator })
                      setSaid(`Moderator changed to ${moderator}.${leaves ? ' The interview is now only in All.' : ''}`)
                      // The card goes with its button, so focus moves to the tab it was in.
                      if (leaves) setTimeout(() => mineTab.current?.focus())
                    }}
                  >
                    <Person name={i.moderator} src={i.moderator === 'You' ? avatarUrl : undefined}><CaretDown aria-hidden className="shrink-0" /></Person>
                  </Picker>
                  <Button size="sm" className="shrink-0" aria-label={`Join the interview with ${i.respondent}`}>Join</Button>
                </div>
              </li>
            ))}
          </ul>
        </TabsContent>
      ))}
      <p role="status" className="sr-only">{said}</p>
    </Tabs>
  )
}

/** An upcoming interview's menu, at the right of its name (Tamy, 2026-12-31), as a past one has. Its options are a first proposal; only Copy session ID works yet. */
const InterviewMenu = ({ interview }: { interview: UpcomingInterview }) => (
  <DropdownMenu>
    <DropdownMenuTrigger asChild>
      <Button variant="ghost" size="icon-sm" className="-my-0.5 shrink-0 [&_svg]:size-5 hover:bg-linear-to-r hover:from-overlay-dark-5 hover:to-overlay-dark-5" aria-label={`More for ${interview.respondent}`}>
        <DotsThreeVertical aria-hidden />
      </Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end" className="w-60">
      <DropdownMenuItem icon={<CalendarBlank aria-hidden />}>Reschedule</DropdownMenuItem>
      <DropdownMenuItem icon={<LinkSimple aria-hidden />}>Copy invite link</DropdownMenuItem>
      <DropdownMenuItem icon={<Copy aria-hidden />} onSelect={() => void navigator.clipboard?.writeText(interview.id).catch(() => {})}>Copy session ID</DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuItem variant="destructive">Cancel interview</DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>
)

/** A badge that opens a list to pick another value from (Tamy, 2026-12-31): a caret says so, and it stays the badge it was. */
const Picker = ({ label, value, options, onPick, children }: { label: string; value: string; options: string[]; onPick: (value: string) => void; children: ReactNode }) => (
  <DropdownMenu>
    <DropdownMenuTrigger asChild>
      <Button variant="ghost" className="h-auto min-w-0 max-w-full shrink justify-start rounded-full p-0 text-body-xs text-surface-foreground" aria-label={`${label}: ${value}`}>{children}</Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="start" collisionPadding={16} className="w-60">
      <DropdownMenuRadioGroup value={value} onValueChange={onPick}>
        {options.map((option) => <DropdownMenuRadioItem key={option} value={option}>{option}</DropdownMenuRadioItem>)}
      </DropdownMenuRadioGroup>
    </DropdownMenuContent>
  </DropdownMenu>
)
