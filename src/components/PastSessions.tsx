import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import {
  Avatar,
  Badge,
  Button,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
  Field,
  Input,
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  Table,
  TableBody,
  TableCell,
  TableCellTwoLines,
  TableHead,
  TableHeader,
  TableRow,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@discuss-ds/ui'
import { CaretDown, Check, Copy, DotsThreeVertical, DownloadSimple, FileText, Info, LinkSimple, PencilSimple, Tag as TagIcon, UserPlus } from '@phosphor-icons/react'
import avatarUrl from '../assets/avatar.png'

/**
 * The project's past sessions on the Overview (Tamy, 2026-12-24): a row that says how many there are and opens the platform's table in place. Placeholder rows for the
 * Meal kit retention project (Tamy, 2026-12-24; they were copied from the platform), since the prototype holds no live sessions. Delete removes an interview's recording after asking (until the page is left: nothing is saved); the links in the
 * tables do nothing yet, like the page's other platform controls.
 */

type Role = 'Respondent' | 'Moderator' | 'Observer' | 'Translator'
const ROLES: Role[] = ['Respondent', 'Moderator', 'Observer', 'Translator']

interface PastInterview {
  /** The session's own ID, one for its recording and transcript too: it stays the same when the study is renamed (Tamy, 2026-12-24). Placeholder format. */
  id: string
  name: string
  /** Has a recording; without one (a respondent who didn't come) there is no transcript. */
  recorded?: boolean
  date: string
  time: string
  market: 'US' | 'BR'
  /** What the interview was held in: the market doesn't say it, since a US interview can be in English or Spanish (Tamy, 2026-12-24). */
  language: 'English' | 'Spanish' | 'Portuguese'
  /** Who took part, by role, shown in the details drawer; a role left out had nobody. */
  people: Partial<Record<Role, string[]>>
}

const PAST_INTERVIEWS: PastInterview[] = [
  { id: 'INT-1187', name: 'Reasons for Cancelling', recorded: true, date: 'Dec 17, 2026', time: '2:00-3:00pm EST', market: 'US', language: 'English', people: { Respondent: ['Karen M.'], Moderator: ['You'], Observer: ['Ana Souza', 'Mark Lee'] } },
  { id: 'INT-1184', name: 'Win-Back Offers', recorded: true, date: 'Dec 16, 2026', time: '11:00am-12:00pm EST', market: 'US', language: 'English', people: { Respondent: ['Derek T.'], Moderator: ['You'], Observer: ['Ana Souza'] } },
  { id: 'INT-1179', name: 'Weekly Menu Choice', recorded: true, date: 'Dec 15, 2026', time: '4:00-5:00pm EST', market: 'BR', language: 'Portuguese', people: { Respondent: ['Juliana R.'], Moderator: ['Ana Souza'], Observer: ['You', 'Priya Nair'], Translator: ['Carla Mendes'] } },
  { id: 'INT-1162', name: 'Skipped Deliveries', recorded: true, date: 'Dec 10, 2026', time: '1:30-2:30pm EST', market: 'BR', language: 'Portuguese', people: { Respondent: ['Rafael C.'], Moderator: ['You'], Translator: ['Carla Mendes'] } },
  { id: 'INT-1158', name: 'Family Plan Needs', recorded: true, date: 'Dec 9, 2026', time: '6:00-7:30pm EST', market: 'US', language: 'English', people: { Respondent: ['Monica W.', 'James W.', 'Tara B.', 'Luis G.', 'Erin P.'], Moderator: ['You'], Observer: ['Ana Souza', 'Mark Lee', 'Tom Becker'] } },
  { id: 'INT-1131', name: 'First Box Experience', recorded: true, date: 'Dec 3, 2026', time: '10:00-11:00am EST', market: 'US', language: 'English', people: { Respondent: ['Nina K.'], Moderator: ['You'] } },
  { id: 'INT-1096', name: 'Price and Value', date: 'Nov 19, 2026', time: '3:00-4:00pm EST', market: 'US', language: 'English', people: { Moderator: ['You'], Observer: ['Mark Lee'] } },
  { id: 'INT-1093', name: 'Recipe Fatigue', recorded: true, date: 'Nov 18, 2026', time: '12:30-1:30pm EST', market: 'US', language: 'English', people: { Respondent: ['Paul H.'], Moderator: ['Mark Lee'], Observer: ['You', 'Ana Souza'] } },
  { id: 'INT-1078', name: 'Retention Pilot', recorded: true, date: 'Nov 12, 2026', time: '9:30-10:15am EST', market: 'US', language: 'Spanish', people: { Respondent: ['Sofia L.'], Moderator: ['You', 'Ana Souza'] } },
]

/**
 * A session in the personal meeting room. Nobody books or names one (people join the room's link whenever they want), so it is known by when it started and who was there
 * (Tamy, 2026-12-24).
 */
interface PastMeeting {
  /** The session's own ID, as an interview's; no two sessions share one. */
  id: string
  date: string
  time: string
  /** Everyone but the researcher, who is always in their own room; guests joined without a name. */
  people: string[]
  guests?: number
  minutes: number
  transcript: 'ready' | 'processing' | 'not-recorded'
}

const PAST_MEETINGS: PastMeeting[] = [
  { id: 'MTG-1203', date: 'Dec 24, 2026', time: '9:02am EST', people: ['Ana Souza'], minutes: 24, transcript: 'processing' },
  { id: 'MTG-1190', date: 'Dec 18, 2026', time: '3:04pm EST', people: ['Ana Souza', 'Mark Lee', 'Priya Nair', 'Tom Becker'], minutes: 47, transcript: 'ready' },
  { id: 'MTG-1149', date: 'Dec 8, 2026', time: '10:02am EST', people: ['Mark Lee'], minutes: 26, transcript: 'not-recorded' },
  { id: 'MTG-1071', date: 'Nov 10, 2026', time: '1:01pm EST', people: ['Ana Souza'], guests: 2, minutes: 31, transcript: 'ready' },
  { id: 'MTG-1054', date: 'Nov 3, 2026', time: '11:03am EST', people: ['Ana Souza', 'Priya Nair'], minutes: 58, transcript: 'ready' },
]

const MARKETS = { US: { flag: '🇺🇸', name: 'United States' }, BR: { flag: '🇧🇷', name: 'Brazil' } }

const CELLS = '[&_td]:h-14 [&_td]:whitespace-nowrap [&_td]:px-2.5 [&_td]:py-0 [&_th]:h-12 [&_th]:whitespace-nowrap [&_th]:px-2.5 [&_th]:py-0 [&_td:last-child]:px-1.5 [&_th:last-child]:px-1.5'

/**
 * The row menu's cell, pinned to the right edge of a table that scrolls sideways. A layer behind the button covers the cells under it with the row's own fill; it stops 1px short
 * of the row's lines, or it would hide half of each one there and the rest would look bolder (Tamy, 2026-12-24).
 */
const ACTIONS_CELL =
  'sticky right-0 z-10 w-14 text-right before:absolute before:inset-x-0 before:inset-y-px before:-z-10 before:bg-surface group-hover/row:before:bg-linear-to-r group-hover/row:before:from-accent-soft group-hover/row:before:to-accent-soft'

/** Placeholder labels: the project's own don't exist yet. */
const LABELS = ['Key insight', 'Follow up', 'For the report']

/** The menu button a drawer or dialog was opened from: focus goes back to it, since the menu item is gone by then. */
function useMenuFocus() {
  const opener = useRef<HTMLButtonElement | null>(null)
  const returnFocus = (e: Event) => {
    e.preventDefault()
    opener.current?.focus()
  }
  return { opener, returnFocus }
}

/** The live interviews that are over, in the Upcoming Live Interviews card. */
export function PastInterviews() {
  /** The interviews whose recording was deleted, by ID. */
  const [deleted, setDeleted] = useState<string[]>([])
  /** The interview whose recording is waiting for the researcher to confirm its deletion. */
  const [deleting, setDeleting] = useState<string | null>(null)
  /** New names, by the interview's ID (unsaved, like the deletions). */
  const [names, setNames] = useState<Record<string, string>>({})
  /** The interview being renamed. */
  const [renaming, setRenaming] = useState<string | null>(null)
  /** The interview in the details drawer; kept while the drawer slides out. */
  const [details, setDetails] = useState<PastInterview | null>(null)
  const [detailsOpen, setDetailsOpen] = useState(false)
  const { opener, returnFocus } = useMenuFocus()
  const nameOf = (id: string) => names[id] ?? PAST_INTERVIEWS.find((s) => s.id === id)?.name ?? ''
  return (
    <>
    <PastList label={`${PAST_INTERVIEWS.length} Past Interviews`}>
      <Table aria-label="Past interviews" className={CELLS}>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead>Date & Time</TableHead>
            <TableHead>Study Name</TableHead>
            <TableHead>Respondent</TableHead>
            <TableHead>Transcript</TableHead>
            <TableHead>Market</TableHead>
            <TableHead>Language</TableHead>
            <TableHead className="w-14"><span className="sr-only">Actions</span></TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {PAST_INTERVIEWS.map((s) => (
            <TableRow key={s.id}>
              <TableCell><TableCellTwoLines primary={s.date} secondary={s.time} /></TableCell>
              <TableCell className="text-surface-foreground"><span className="block min-w-22 whitespace-normal">{nameOf(s.id)}</span></TableCell>
              <TableCell><Respondents people={s.people.Respondent} /></TableCell>
              <TableCell>
                {s.recorded && !deleted.includes(s.id) ? (
                  <Button variant="link" size="sm" aria-label={`View transcript of ${nameOf(s.id)}`}>View transcript</Button>
                ) : (
                  <None>{s.recorded ? 'N/A' : 'Not recorded'}</None>
                )}
              </TableCell>
              <TableCell><span role="img" aria-label={MARKETS[s.market].name}>{MARKETS[s.market].flag}</span></TableCell>
              <TableCell className="text-surface-foreground">{s.language}</TableCell>
              <TableCell className={ACTIONS_CELL}>
                <SessionMenu
                  onOpen={(button) => { opener.current = button }}
                  id={s.id}
                  name={nameOf(s.id)}
                  recording={!!s.recorded && !deleted.includes(s.id)}
                  transcript={!!s.recorded && !deleted.includes(s.id)}
                  onDetails={() => {
                    setDetails(s)
                    setDetailsOpen(true)
                  }}
                  onRename={() => setRenaming(s.id)}
                  onDelete={() => setDeleting(s.id)}
                />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </PastList>
    {details && <InterviewDetails interview={details} name={nameOf(details.id)} open={detailsOpen} onOpenChange={setDetailsOpen} onCloseAutoFocus={returnFocus} />}
    <DeleteRecordingDialog
      name={deleting && nameOf(deleting)}
      onCancel={() => setDeleting(null)}
      onCloseAutoFocus={returnFocus}
      onDelete={() => {
        if (deleting) setDeleted((names) => [...names, deleting])
        setDeleting(null)
      }}
    />
    <RenameInterviewDialog
      key={renaming}
      name={renaming && nameOf(renaming)}
      onCancel={() => setRenaming(null)}
      onCloseAutoFocus={returnFocus}
      onSave={(name) => {
        if (renaming) setNames((all) => ({ ...all, [renaming]: name }))
        setRenaming(null)
      }}
    />
    </>
  )
}

/**
 * The sessions held in the personal meeting room, in its card, newest first: what happened, not what was booked (Tamy, 2026-12-24). View transcript leads nowhere yet
 * (no page for it, Tamy).
 */
export function PastMeetings() {
  /** The meeting in the details drawer; kept while the drawer slides out. */
  const [details, setDetails] = useState<PastMeeting | null>(null)
  const [detailsOpen, setDetailsOpen] = useState(false)
  const { opener, returnFocus } = useMenuFocus()
  return (
    <>
    <PastList label={`${PAST_MEETINGS.length} Past Meetings`}>
      <Table aria-label="Past meetings" className={CELLS}>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead>Date</TableHead>
            <TableHead>Duration</TableHead>
            <TableHead>Transcript</TableHead>
            <TableHead>Who joined</TableHead>
            <TableHead className="w-14"><span className="sr-only">Actions</span></TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {PAST_MEETINGS.map((s) => {
            const when = `${s.date} · ${s.time}`
            return (
              <TableRow key={s.id}>
                <TableCell><TableCellTwoLines primary={s.date} secondary={s.time} /></TableCell>
                <TableCell>{s.minutes} min</TableCell>
                <TableCell>
                  {s.transcript === 'ready' ? (
                    <Button variant="link" size="sm" aria-label={`View transcript of ${when}`}>View transcript</Button>
                  ) : (
                    <None>{s.transcript === 'processing' ? 'Processing…' : 'Not recorded'}</None>
                  )}
                </TableCell>
                <TableCell><Joined people={s.people} guests={s.guests} /></TableCell>
                <TableCell className={ACTIONS_CELL}>
                  <SessionMenu
                    onOpen={(button) => { opener.current = button }}
                    id={s.id}
                    name={when}
                    recording={s.transcript !== 'not-recorded'}
                    transcript={s.transcript === 'ready'}
                    onDetails={() => {
                      setDetails(s)
                      setDetailsOpen(true)
                    }}
                  />
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
    </PastList>
    {details && <MeetingDetails meeting={details} open={detailsOpen} onOpenChange={setDetailsOpen} onCloseAutoFocus={returnFocus} />}
    </>
  )
}

/**
 * Who was in the room, a small avatar and a name each (Tamy, 2026-12-24): the researcher, then up to two more; past that, the first one and a count whose names show on hover
 * or focus. Guests gave no name, so they are only a number.
 */
function Joined({ people, guests = 0 }: { people: string[]; guests?: number }) {
  const guestText = guests ? guestCount(guests) : ''
  const all = people.length + (guests ? 1 : 0) <= 2
  const shown = all ? people : people.slice(0, 1)
  const hidden = all ? [] : [...people.slice(1), guestText].filter(Boolean)
  return (
    <span className="flex items-center gap-1.5">
      <Person name="You" src={avatarUrl} />
      {shown.map((name) => <Person key={name} name={name} />)}
      {all && guestText}
      {hidden.length > 0 && (
        <More names={hidden} count={people.length + guests - shown.length} />
      )}
    </span>
  )
}

/**
 * Who was interviewed, by first name and last initial, never the email (Tamy, 2026-12-24): it tells apart two interviews of one study. A group shows the first one and a
 * count; None when nobody came.
 */
function Respondents({ people = [] }: { people?: string[] }) {
  if (!people.length) return <None>None</None>
  return (
    <span className="flex items-center gap-1.5">
      <Person name={people[0]} />
      {people.length > 1 && <More names={people.slice(1)} count={people.length - 1} />}
    </span>
  )
}

/** The people a table cell has no room for: a count whose names show on hover or focus. */
const More = ({ names, count }: { names: string[]; count: number }) => (
  <Tooltip>
    <TooltipTrigger asChild>
      <button type="button" className="rounded-full focus-visible:outline-2 focus-visible:outline-ring" aria-label={`and ${names.join(', ')}`}>
        <Badge type="count">+{count}</Badge>
      </button>
    </TooltipTrigger>
    <TooltipContent>{names.join(', ')}</TooltipContent>
  </Tooltip>
)

/** A person in a round outline, 2px around the avatar (Tamy, 2026-12-24). The avatar is hidden from screen readers: the name beside it says who it is. The classes stand in for the design system's `size="sm"` until that release is adopted. */
const Person = ({ name, src }: { name: string; src?: string }) => (
  <span className="flex items-center gap-1.5 rounded-full border border-border bg-surface p-0.5 pr-2.5">
    <Avatar className="size-6 rounded-full text-ui-caption" src={src} name={name} aria-hidden="true" />
    {name}
  </span>
)

/**
 * A past interview's or past meeting's menu (Tamy, 2026-12-24). An option that can't be used is left out, as in the studies' menu: no download or delete without a recording,
 * and no Rename for a meeting, which has no name. Labels are kept until the page is left; Download and Share do nothing yet.
 */
function SessionMenu({ onOpen, id, name, recording, transcript, onDetails, onRename, onDelete }: { onOpen?: (button: HTMLButtonElement | null) => void; id: string; name: string; recording: boolean; transcript: boolean; onDetails?: () => void; onRename?: () => void; onDelete?: () => void }) {
  const [labels, setLabels] = useState<string[]>([])
  const button = useRef<HTMLButtonElement>(null)
  return (
    <DropdownMenu onOpenChange={(open) => open && onOpen?.(button.current)}>
      <DropdownMenuTrigger asChild>
        <Button ref={button} variant="ghost" size="icon-sm" className="hover:bg-linear-to-r hover:from-overlay-dark-5 hover:to-overlay-dark-5" aria-label={`More for ${name}`}>
          <DotsThreeVertical aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        {onDetails && (
          <>
            <DropdownMenuItem icon={<Info aria-hidden />} onSelect={onDetails}>Details</DropdownMenuItem>
            <DropdownMenuSeparator />
          </>
        )}
        {recording && <DropdownMenuItem icon={<DownloadSimple aria-hidden />}>Download recording</DropdownMenuItem>}
        {transcript && <DropdownMenuItem icon={<FileText aria-hidden />}>Download transcript</DropdownMenuItem>}
        {onRename && <DropdownMenuItem icon={<PencilSimple aria-hidden />} onSelect={onRename}>Rename</DropdownMenuItem>}
        {/* As the studies' menu copies a study's ID. */}
        <DropdownMenuItem icon={<Copy aria-hidden />} onSelect={() => void navigator.clipboard?.writeText(id).catch(() => {})}>Copy session ID</DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuSub>
          <DropdownMenuSubTrigger><span className="flex items-center gap-2"><UserPlus aria-hidden /> Share</span></DropdownMenuSubTrigger>
          <DropdownMenuSubContent>
            <DropdownMenuItem icon={<UserPlus aria-hidden />}>Invite people</DropdownMenuItem>
            <DropdownMenuItem icon={<LinkSimple aria-hidden />}>Copy link</DropdownMenuItem>
          </DropdownMenuSubContent>
        </DropdownMenuSub>
        <DropdownMenuSub>
          <DropdownMenuSubTrigger><span className="flex items-center gap-2"><TagIcon aria-hidden /> Labels</span></DropdownMenuSubTrigger>
          <DropdownMenuSubContent>
            {LABELS.map((label) => (
              <DropdownMenuCheckboxItem
                key={label}
                checked={labels.includes(label)}
                // Stays open, so more than one can be picked.
                onSelect={(e) => e.preventDefault()}
                onCheckedChange={(on) => setLabels((all) => (on ? [...all, label] : all.filter((l) => l !== label)))}
              >
                {label}
              </DropdownMenuCheckboxItem>
            ))}
          </DropdownMenuSubContent>
        </DropdownMenuSub>
        {recording && onDelete && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={onDelete}>Delete recording</DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

interface DrawerProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onCloseAutoFocus: (e: Event) => void
}

/** A past session's details in a drawer from the right (Tamy, 2026-12-24): its ID, then what its table has no room for. */
function DetailsDrawer({ id, title, description, children, open, onOpenChange, onCloseAutoFocus }: DrawerProps & { id: string; title: string; description: string; children: ReactNode }) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent closeLabel="Close details" onCloseAutoFocus={onCloseAutoFocus} className="w-96 max-w-[85vw]">
        <SheetHeader>
          <SheetTitle>{title}</SheetTitle>
          <SheetDescription>{description}</SheetDescription>
        </SheetHeader>
        <SheetBody className="p-4">
          <dl className="flex flex-col gap-6">
            <Detail label="Session ID"><SessionId key={id} id={id} /></Detail>
            {children}
          </dl>
        </SheetBody>
      </SheetContent>
    </Sheet>
  )
}

/** Who took part by role, which were four columns of the table, with when and where. */
function InterviewDetails({ interview, name, ...drawer }: DrawerProps & { interview: PastInterview; name: string }) {
  const market = MARKETS[interview.market]
  return (
    <DetailsDrawer id={interview.id} title={name} description="Live interview details" {...drawer}>
      <Detail label="Date & Time">{interview.date}, {interview.time}</Detail>
      <Detail label="Market"><span aria-hidden>{market.flag}</span> {market.name}</Detail>
      <Detail label="Language">{interview.language}</Detail>
      {ROLES.map((role) => {
        const people = interview.people[role] ?? []
        return (
          <Detail key={role} label={people.length > 1 ? `${role}s (${people.length})` : people.length ? role : `${role}s`}>
            {people.length ? <PeopleList people={people} /> : <None>None</None>}
          </Detail>
        )
      })}
    </DetailsDrawer>
  )
}

/** A meeting has no name or roles: when it was, how long, and everyone who joined, the ones behind the table's +N too. */
function MeetingDetails({ meeting, ...drawer }: DrawerProps & { meeting: PastMeeting }) {
  const { people, guests = 0 } = meeting
  return (
    <DetailsDrawer id={meeting.id} title={meeting.date} description="Personal meeting room details" {...drawer}>
      <Detail label="Date & Time">{meeting.date}, {meeting.time}</Detail>
      <Detail label="Duration">{meeting.minutes} min</Detail>
      <Detail label={`Who joined (${1 + people.length + guests})`}>
        <PeopleList people={['You', ...people]} guests={guests} />
      </Detail>
    </DetailsDrawer>
  )
}

const PeopleList = ({ people, guests = 0 }: { people: string[]; guests?: number }) => (
  <span className="flex flex-wrap items-center gap-1.5">
    {people.map((person) => <Person key={person} name={person} src={person === 'You' ? avatarUrl : undefined} />)}
    {guests > 0 && guestCount(guests)}
  </span>
)

const guestCount = (guests: number) => `${guests} guest${guests === 1 ? '' : 's'}`

/**
 * The ID in a badge with a ghost button that copies it (Tamy, 2026-12-24); once copied, the badge is green with a check for two seconds. Stands in for the design system's Badge `copyValue` until that release
 * is adopted.
 */
function SessionId({ id }: { id: string }) {
  const [copied, setCopied] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(id)
    } catch {
      return
    }
    setCopied(true)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setCopied(false), 2000)
  }
  return (
    <Badge type="secondary" className={`relative gap-1 pr-0.5 ${copied ? 'bg-success-soft bg-none text-success-soft-foreground' : ''}`}>
      {id}
      <Button
        variant="ghost"
        size="icon-sm"
        className={`size-5 rounded-xs text-ui-caption ${copied ? 'text-success-soft-foreground hover:bg-transparent hover:text-success-soft-foreground' : ''}`}
        aria-label="Copy session ID"
        onClick={() => void copy()}
      >
        {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
      </Button>
      <span role="status" className="sr-only">{copied ? 'Copied' : ''}</span>
    </Badge>
  )
}

const Detail = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="flex flex-col gap-1.5">
    <dt className="text-ui-label text-surface-foreground">{label}</dt>
    <dd className="text-body-small text-surface-foreground">{children}</dd>
  </div>
)

/** Renames a past interview from its menu; mounted anew for each one, so the field starts with its name. */
function RenameInterviewDialog({ name, onSave, onCancel, onCloseAutoFocus }: { onCloseAutoFocus: (e: Event) => void; name: string | null; onSave: (name: string) => void; onCancel: () => void }) {
  const [value, setValue] = useState(name ?? '')
  const trimmed = value.trim()
  const save = () => trimmed && onSave(trimmed)
  return (
    <Dialog open={name !== null} onOpenChange={(open) => !open && onCancel()}>
      <DialogContent closeLabel="Cancel" onCloseAutoFocus={onCloseAutoFocus}>
        <DialogHeader>
          <DialogTitle>Rename study</DialogTitle>
        </DialogHeader>
        <DialogBody>
          <Field label="Study name" status={trimmed ? undefined : 'error'} message={trimmed ? undefined : 'Enter a name.'}>
            {(control) => <Input {...control} value={value} maxLength={80} onChange={(e) => setValue(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && save()} />}
          </Field>
        </DialogBody>
        <DialogFooter>
          <Button variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
          <Button disabled={!trimmed} onClick={save}>
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** Asks before deleting an interview's recording, and the transcript with it (Tamy, 2026-12-24): it can't be undone. The interview stays in the table. */
function DeleteRecordingDialog({ name, onDelete, onCancel, onCloseAutoFocus }: { onCloseAutoFocus: (e: Event) => void; name: string | null; onDelete: () => void; onCancel: () => void }) {
  return (
    <Dialog open={name !== null} onOpenChange={(open) => !open && onCancel()}>
      <DialogContent closeLabel="Cancel" onCloseAutoFocus={onCloseAutoFocus}>
        <DialogHeader>
          <DialogTitle>Delete recording?</DialogTitle>
        </DialogHeader>
        <DialogBody>
          <DialogDescription>The recording of “{name}” and its transcript will be deleted. The interview stays in the list. This can’t be undone.</DialogDescription>
        </DialogBody>
        <DialogFooter>
          <Button variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
          <Button variant="destructive" onClick={onDelete}>
            Delete recording
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

const None = ({ children }: { children: ReactNode }) => <span className="text-body-small italic text-secondary-muted-foreground">{children}</span>

/** A row that opens and closes the table under it; closed at first. The whole row is the button. */
function PastList({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => setOpen(!open)}
        className="flex w-full cursor-pointer items-center gap-4 border-b border-border py-3 text-left text-body-small text-surface-foreground transition-colors hover:text-accent-foreground focus-visible:outline-2 focus-visible:outline-ring"
      >
        <span className="flex-1">{label}</span>
        <CaretDown aria-hidden className={`size-4 transition-transform motion-reduce:transition-none ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && <div id={id} className="min-w-0">{children}</div>}
    </div>
  )
}
