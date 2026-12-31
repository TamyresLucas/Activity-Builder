import { createContext, use, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  Avatar,
  Badge,
  Button,
  Card,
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
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
  Tag,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
  type DataTableColumnDef,
} from '@discuss-ds/ui'
import { CaretDown, Check, Copy, DotsThreeVertical, DownloadSimple, FileText, Info, LinkSimple, PencilSimple, Tag as TagIcon, Trash, UserPlus } from '@phosphor-icons/react'
import avatarUrl from '../assets/avatar.png'
import { SessionTable, type SessionFilter } from './SessionTable'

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
  { id: 'MTG-1042', date: 'Oct 28, 2026', time: '2:15pm EST', people: ['Tom Becker'], minutes: 18, transcript: 'ready' },
  { id: 'MTG-1037', date: 'Oct 21, 2026', time: '10:30am EST', people: ['Mark Lee', 'Priya Nair'], minutes: 42, transcript: 'ready' },
  { id: 'MTG-1020', date: 'Oct 14, 2026', time: '4:00pm EST', people: ['Ana Souza'], guests: 1, minutes: 35, transcript: 'not-recorded' },
]

/** Each respondent's own ID, the same in every session they join: placeholders in a made-up format, as the sessions' IDs are. Project members have none here (Tamy, 2026-12-24). */
const RESPONDENT_IDS: Record<string, string> = {
  'Karen M.': 'RSP-4821', 'Derek T.': 'RSP-4797', 'Juliana R.': 'RSP-4760', 'Rafael C.': 'RSP-4688', 'Monica W.': 'RSP-4652', 'James W.': 'RSP-4653', 'Tara B.': 'RSP-4659',
  'Luis G.': 'RSP-4664', 'Erin P.': 'RSP-4671', 'Nina K.': 'RSP-4530', 'Paul H.': 'RSP-4396', 'Sofia L.': 'RSP-4318',
}

/** A filter's options: each value once, in alphabetical order. */
const optionsOf = (values: string[]) => [...new Set(values)].sort()

/** An interview's study name: the new one once renamed. */
const interviewName = (names: Record<string, string>, id: string) => names[id] ?? PAST_INTERVIEWS.find((s) => s.id === id)?.name ?? ''

const MARKETS = { US: { flag: '🇺🇸', name: 'United States' }, BR: { flag: '🇧🇷', name: 'Brazil' } }

/** Placeholder labels: the project's own don't exist yet. */
const LABELS = ['Key insight', 'Follow up', 'For the report']

/** The menu button a drawer or dialog was opened from: focus goes back to it, since the menu item is gone by then. */
function useMenuFocus() {
  const opener = useRef<HTMLButtonElement | null>(null)
  const returnFocus = (e: Event) => {
    e.preventDefault()
    opener.current?.focus()
  }
  const onOpen = (button: HTMLButtonElement | null) => {
    opener.current = button
  }
  return { onOpen, returnFocus }
}

/** What a table's cells need from it. A context, so the cells can be components of their own (see `SessionTable`'s columns). */
interface TableState<T> {
  /** A row's menu opened, from this button. */
  onOpen: (button: HTMLButtonElement | null) => void
  /** The labels each session has, by ID: kept here, since a row leaves the page with its menu. */
  labels: Record<string, string[]>
  setLabels: (id: string, labels: string[]) => void
  onDetails: (session: T) => void
}

interface InterviewState extends TableState<PastInterview> {
  nameOf: (id: string) => string
  /** Has a recording and its transcript, neither deleted. */
  available: (interview: PastInterview) => boolean
  onRename: (id: string) => void
  onDelete: (id: string) => void
}

const InterviewContext = createContext<InterviewState | null>(null)
const MeetingContext = createContext<TableState<PastMeeting> | null>(null)

function useSessionLabels() {
  const [labels, setAll] = useState<Record<string, string[]>>({})
  return { labels, setLabels: (id: string, next: string[]) => setAll((all) => ({ ...all, [id]: next })) }
}

const When = ({ row }: { row: { original: { date: string; time: string } } }) => <TableCellTwoLines primary={row.original.date} secondary={row.original.time} />

const ActionsTitle = () => <span className="sr-only">Actions</span>

interface InterviewCell {
  row: { original: PastInterview }
}

function CardStudy({ row }: InterviewCell) {
  const { nameOf } = use(InterviewContext)!
  return <StudyBadge>{nameOf(row.original.id)}</StudyBadge>
}

/** One person of a role and how many more there were, which open the details. */
function useMore({ row }: InterviewCell) {
  const { onOpen, onDetails } = use(InterviewContext)!
  return (people: string[]) =>
    people.length > 1 && (
      <More
        names={people.slice(1)}
        count={people.length - 1}
        onClick={(button) => {
          onOpen(button)
          onDetails(row.original)
        }}
      />
    )
}

/**
 * Who was interviewed, by first name and last initial, never the email (Tamy, 2026-12-24), as the title, like an upcoming interview's (Tamy, 2026-12-31). A group shows the first one and a
 * count; "No respondent" when nobody came.
 */
function CardRespondents({ row }: InterviewCell) {
  const people = row.original.people.Respondent ?? []
  const more = useMore({ row })
  return <span className="flex items-center gap-1.5 text-body-section text-surface-foreground [&>button]:flex">{people[0] ?? 'No respondent'}{more(people)}</span>
}

function CardModerator({ row }: InterviewCell) {
  const people = row.original.people.Moderator ?? []
  const more = useMore({ row })
  if (!people.length) return <None>None</None>
  return <span className="flex items-center gap-1.5 text-body-xs text-surface-foreground [&>button]:flex"><Person name={people[0]} src={people[0] === 'You' ? avatarUrl : undefined} />{more(people)}</span>
}

function InterviewName({ row }: InterviewCell) {
  const { nameOf } = use(InterviewContext)!
  return <span className="block min-w-22 whitespace-normal text-surface-foreground">{nameOf(row.original.id)}</span>
}

function InterviewRespondents({ row }: InterviewCell) {
  const { onOpen, onDetails } = use(InterviewContext)!
  return (
    <Respondents
      people={row.original.people.Respondent}
      onMore={(button) => {
        onOpen(button)
        onDetails(row.original)
      }}
    />
  )
}

function InterviewTranscript({ row }: InterviewCell) {
  const { nameOf, available } = use(InterviewContext)!
  const s = row.original
  return available(s) ? (
    <Button variant="outline" size="sm" aria-label={`View transcript of ${nameOf(s.id)}`}><FileText aria-hidden /> View transcript</Button>
  ) : (
    <None>{s.recorded ? 'N/A' : 'Not recorded'}</None>
  )
}

const InterviewMarket = ({ row }: InterviewCell) => {
  const market = MARKETS[row.original.market]
  return <span role="img" aria-label={market.name}>{market.flag}</span>
}

const InterviewLanguage = ({ row }: InterviewCell) => <span className="text-surface-foreground">{row.original.language}</span>

/* The same, as a card shows it (Tamy, 2026-12-31). */

function CardTranscript({ row }: InterviewCell) {
  const { nameOf, available } = use(InterviewContext)!
  const s = row.original
  return available(s) ? (
    <Button variant="outline" size="sm" aria-label={`View transcript of ${s.people.Respondent?.[0] ?? 'the interview'}, ${nameOf(s.id)}`}><FileText aria-hidden /> View transcript</Button>
  ) : (
    <None>{s.recorded ? 'N/A' : 'Not recorded'}</None>
  )
}

function InterviewMenu({ row }: InterviewCell) {
  const { onOpen, labels, setLabels, nameOf, available, onDetails, onRename, onDelete } = use(InterviewContext)!
  const s = row.original
  return (
    <SessionMenu
      onOpen={onOpen}
      id={s.id}
      name={nameOf(s.id)}
      recording={available(s)}
      transcript={available(s)}
      labels={labels[s.id] ?? []}
      onLabels={(next) => setLabels(s.id, next)}
      onDetails={() => onDetails(s)}
      onRename={() => onRename(s.id)}
      onDelete={() => onDelete(s.id)}
    />
  )
}

/** A past meeting on a narrow screen, laid out as the studies' cards; it isn't clickable, as its row in the table isn't (Tamy, 2026-12-24). */
const SessionCard = ({ title, when, people, footer, menu }: { title: string; when: string; people: ReactNode; footer: ReactNode; menu: ReactNode }) => (
  <Card className="min-w-0 flex-1 flex-row items-start gap-2 rounded-md p-4">
    <div className="flex min-w-0 flex-1 flex-col items-start gap-2 text-body-small text-surface-foreground">
      <span className="line-clamp-2 text-body-section text-surface-foreground">{title}</span>
      <span className="text-body-small text-secondary-muted-foreground">{when}</span>
      {people}
      <span className="flex flex-wrap items-center gap-x-3 gap-y-1">{footer}</span>
    </div>
    {menu}
  </Card>
)

/** A study's name in a badge: a long one wraps. */
export const StudyBadge = ({ children }: { children: ReactNode }) => <Tag variant="default" className="h-auto min-w-0 text-left whitespace-normal">{children}</Tag>

const MarketLanguage = ({ market, language }: { market: keyof typeof MARKETS; language: string }) => (
  <span className="flex items-center gap-1.5 text-body-small text-surface-foreground">
    <span role="img" aria-label={MARKETS[market].name}>{MARKETS[market].flag}</span>
    {language}
  </span>
)

/**
 * What a live interview's card holds, the same for one coming up and one that is over (Tamy, 2026-12-31): the person interviewed with the language beside them and the menu at the right, when it is, its study,
 * then a last row with the moderator on the left and what to do with it on the right.
 */
export const InterviewLayout = ({ name, market, language, menu, when, study, moderator, action }: { name: ReactNode; market: keyof typeof MARKETS; language: string; menu: ReactNode; when: string; study: ReactNode; moderator: ReactNode; action: ReactNode }) => (
  <div className="flex w-full min-w-0 flex-col items-start gap-2 rounded-md border border-border bg-surface p-4 text-body-small text-surface-foreground">
    <div className="flex w-full items-start justify-between gap-1">
      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
        <span className="text-body-section">{name}</span>
        <MarketLanguage market={market} language={language} />
      </div>
      <div className="-my-0.5 shrink-0 [&_svg]:size-5">{menu}</div>
    </div>
    <span className="text-body-small text-secondary-muted-foreground">{when}</span>
    {study}
    <div className="mt-auto flex w-full flex-wrap items-center justify-between gap-x-3 gap-y-2">
      {moderator}
      <span className="ml-auto shrink-0">{action}</span>
    </div>
  </div>
)

const InterviewCard = ({ row }: InterviewCell) => (
  <InterviewLayout
    name={<CardRespondents row={row} />}
    market={row.original.market}
    language={row.original.language}
    menu={<InterviewMenu row={row} />}
    when={`${row.original.date} · ${row.original.time}`}
    study={<CardStudy row={row} />}
    moderator={<span className="relative"><span className="sr-only">Moderator: </span><CardModerator row={row} /></span>}
    action={<CardTranscript row={row} />}
  />
)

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
  const { onOpen, returnFocus } = useMenuFocus()
  const { labels, setLabels } = useSessionLabels()
  const nameOf = (id: string) => interviewName(names, id)
  const available = (s: PastInterview) => !!s.recorded && !deleted.includes(s.id)
  const columns = useMemo<DataTableColumnDef<PastInterview>[]>(() => [
    { id: 'date', accessorFn: (s) => Date.parse(s.date), header: 'Date & Time', cell: When, sortFn: 'basic' },
    { id: 'name', accessorKey: 'name', header: 'Study Name', cell: InterviewName, sortFn: (a, b) => interviewName(names, a.original.id).localeCompare(interviewName(names, b.original.id)) },
    { id: 'respondent', header: 'Respondent', cell: InterviewRespondents },
    { id: 'transcript', header: 'Transcript', cell: InterviewTranscript },
    { id: 'market', accessorFn: (s) => MARKETS[s.market].name, header: 'Market', cell: InterviewMarket, sortFn: 'text' },
    { id: 'language', accessorKey: 'language', header: 'Language', cell: InterviewLanguage, sortFn: 'text' },
    { id: 'actions', header: ActionsTitle, cell: InterviewMenu },
  ], [names])
  const filters: SessionFilter<PastInterview>[] = [
    { label: 'Market', options: optionsOf(PAST_INTERVIEWS.map((s) => MARKETS[s.market].name)), of: (s) => [MARKETS[s.market].name] },
    { label: 'Language', options: optionsOf(PAST_INTERVIEWS.map((s) => s.language)), of: (s) => [s.language] },
    { label: 'Transcript', options: ['Available', 'Not available'], of: (s) => [available(s) ? 'Available' : 'Not available'] },
  ]
  return (
    <>
    <PastList label={`${PAST_INTERVIEWS.length} Past Interviews`}>
      <InterviewContext
        value={{
          onOpen,
          labels,
          setLabels,
          nameOf,
          available,
          onDetails: (s) => {
            setDetails(s)
            setDetailsOpen(true)
          },
          onRename: setRenaming,
          onDelete: setDeleting,
        }}
      >
        <SessionTable
          label="Past interviews"
          noun="interview"
          searchHint="Search by study, person or ID"
          card={InterviewCard}
          rows={PAST_INTERVIEWS}
          columns={columns}
          stacked
          filters={filters}
          searchText={(s) => [s.id, nameOf(s.id), ...Object.values(s.people).flat(), ...(s.people.Respondent ?? []).map((name) => RESPONDENT_IDS[name])].join('\n')}
        />
      </InterviewContext>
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

const whenOf = (s: PastMeeting) => `${s.date} · ${s.time}`

interface MeetingCell {
  row: { original: PastMeeting }
}

const MeetingDuration = ({ row }: MeetingCell) => `${row.original.minutes} min`

const MeetingTranscript = ({ row }: MeetingCell) =>
  row.original.transcript === 'ready' ? (
    <Button variant="outline" size="sm" aria-label={`View transcript of ${whenOf(row.original)}`}><FileText aria-hidden /> View transcript</Button>
  ) : (
    <None>{MEETING_TRANSCRIPTS[row.original.transcript]}</None>
  )

function MeetingPeople({ row }: MeetingCell) {
  const { onOpen, onDetails } = use(MeetingContext)!
  return (
    <Joined
      people={row.original.people}
      guests={row.original.guests}
      onMore={(button) => {
        onOpen(button)
        onDetails(row.original)
      }}
    />
  )
}

function MeetingMenu({ row }: MeetingCell) {
  const { onOpen, labels, setLabels, onDetails } = use(MeetingContext)!
  const s = row.original
  return (
    <SessionMenu
      onOpen={onOpen}
      id={s.id}
      name={whenOf(s)}
      recording={s.transcript !== 'not-recorded'}
      transcript={s.transcript === 'ready'}
      labels={labels[s.id] ?? []}
      onLabels={(next) => setLabels(s.id, next)}
      onDetails={() => onDetails(s)}
    />
  )
}

const MeetingCard = ({ row }: MeetingCell) => (
  <SessionCard title={row.original.date} when={`${row.original.time} · ${row.original.minutes} min`} people={<MeetingPeople row={row} />} footer={<MeetingTranscript row={row} />} menu={<MeetingMenu row={row} />} />
)

const MEETING_TRANSCRIPTS = { ready: 'Available', processing: 'Processing…', 'not-recorded': 'Not recorded' }

const MEETING_COLUMNS: DataTableColumnDef<PastMeeting>[] = [
  { id: 'date', accessorFn: (s) => Date.parse(s.date), header: 'Date', cell: When, sortFn: 'basic' },
  { id: 'duration', accessorKey: 'minutes', header: 'Duration', cell: MeetingDuration, sortFn: 'basic' },
  { id: 'transcript', header: 'Transcript', cell: MeetingTranscript },
  { id: 'people', header: 'Who joined', cell: MeetingPeople },
  { id: 'actions', header: ActionsTitle, cell: MeetingMenu },
]

const MEETING_FILTERS: SessionFilter<PastMeeting>[] = [
  { label: 'Transcript', options: Object.values(MEETING_TRANSCRIPTS), of: (s) => [MEETING_TRANSCRIPTS[s.transcript]] },
  { label: 'Who joined', options: [...optionsOf(PAST_MEETINGS.flatMap((s) => s.people)), 'Guests'], of: (s) => [...s.people, ...(s.guests ? ['Guests'] : [])] },
]

/**
 * The sessions held in the personal meeting room, in its card, newest first: what happened, not what was booked (Tamy, 2026-12-24). View transcript leads nowhere yet
 * (no page for it, Tamy).
 */
export function PastMeetings() {
  /** The meeting in the details drawer; kept while the drawer slides out. */
  const [details, setDetails] = useState<PastMeeting | null>(null)
  const [detailsOpen, setDetailsOpen] = useState(false)
  const { onOpen, returnFocus } = useMenuFocus()
  const { labels, setLabels } = useSessionLabels()
  return (
    <>
    <PastList label={`${PAST_MEETINGS.length} Past Meetings`}>
      <MeetingContext
        value={{
          onOpen,
          labels,
          setLabels,
          onDetails: (s) => {
            setDetails(s)
            setDetailsOpen(true)
          },
        }}
      >
        <SessionTable
          label="Past meetings"
          noun="meeting"
          searchHint="Search by person or ID"
          card={MeetingCard}
          rows={PAST_MEETINGS}
          columns={MEETING_COLUMNS}
          filters={MEETING_FILTERS}
          searchText={(s) => [s.id, 'You', ...s.people].join('\n')}
        />
      </MeetingContext>
    </PastList>
    {details && <MeetingDetails meeting={details} open={detailsOpen} onOpenChange={setDetailsOpen} onCloseAutoFocus={returnFocus} />}
    </>
  )
}

/**
 * Who was in the room, a small avatar and a name each (Tamy, 2026-12-24): the researcher, then up to two more; past that, the first one and a count whose names show on hover
 * or focus. Guests gave no name, so they are only a number.
 */
function Joined({ people, guests = 0, onMore }: { people: string[]; guests?: number; onMore: OpenDetails }) {
  const guestText = guests ? guestCount(guests) : ''
  const all = people.length + (guests ? 1 : 0) <= 2
  const shown = all ? people : people.slice(0, 1)
  const hidden = all ? [] : [...people.slice(1), guestText].filter(Boolean)
  return (
    <span className="flex items-center gap-1.5 in-[li]:flex-wrap">
      <Person name="You" src={avatarUrl} />
      {shown.map((name) => <Person key={name} name={name} />)}
      {all && guestText}
      {hidden.length > 0 && (
        <More names={hidden} count={people.length + guests - shown.length} onClick={onMore} />
      )}
    </span>
  )
}

/**
 * Who was interviewed, by first name and last initial, never the email (Tamy, 2026-12-24): it tells apart two interviews of one study. A group shows the first one and a
 * count; None when nobody came.
 */
function Respondents({ people = [], onMore }: { people?: string[]; onMore: OpenDetails }) {
  if (!people.length) return <None>None</None>
  return (
    <span className="flex items-center gap-1.5">
      <Person name={people[0]} />
      {people.length > 1 && <More names={people.slice(1)} count={people.length - 1} onClick={onMore} />}
    </span>
  )
}

/** Opens a session's details drawer from this button, which gets the focus back when it closes. */
type OpenDetails = (button: HTMLButtonElement) => void

/** The people a table cell has no room for: a count whose names show on hover or focus, and which opens the details drawer, where everyone is listed (Tamy, 2026-12-24). */
const More = ({ names, count, onClick }: { names: string[]; count: number; onClick: OpenDetails }) => (
  <Tooltip>
    <TooltipTrigger asChild>
      <button type="button" className="cursor-pointer rounded-full focus-visible:outline-2 focus-visible:outline-ring" aria-label={`and ${names.join(', ')}: open details`} onClick={(e) => onClick(e.currentTarget)}>
        <Badge type="count">+{count}</Badge>
      </button>
    </TooltipTrigger>
    <TooltipContent>{names.join(', ')}</TooltipContent>
  </Tooltip>
)

/** A person in a round outline, 2px around the avatar (Tamy, 2026-12-24). The avatar is hidden from screen readers: the name beside it says who it is. */
export const Person = ({ name, src, children }: { name: string; src?: string; children?: ReactNode }) => (
  <span className="flex items-center gap-1.5 rounded-full border border-border bg-surface p-0.5 pr-2.5">
    <Avatar size="sm" className="rounded-full" src={src} name={name} aria-hidden="true" />
    {name}
    {children}
  </span>
)

/**
 * A past interview's or past meeting's menu (Tamy, 2026-12-24). An option that can't be used is left out, as in the studies' menu: no download or delete without a recording,
 * and no Rename for a meeting, which has no name. Labels are kept until the page is left; Download and Share do nothing yet.
 */
function SessionMenu({ onOpen, id, name, recording, transcript, labels, onLabels, onDetails, onRename, onDelete }: { onOpen?: (button: HTMLButtonElement | null) => void; id: string; name: string; recording: boolean; transcript: boolean; labels: string[]; onLabels: (labels: string[]) => void; onDetails?: () => void; onRename?: () => void; onDelete?: () => void }) {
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
                onCheckedChange={(on) => onLabels(on ? [...labels, label] : labels.filter((l) => l !== label))}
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
            <Detail label="Session ID"><CopyId key={id} id={id} label="Copy session ID" /></Detail>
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
          <Detail key={role} labelHidden={role === 'Respondent' && people.length > 0} label={people.length > 1 ? `${role}s (${people.length})` : people.length ? role : `${role}s`}>
            {!people.length ? <None>None</None> : role === 'Respondent' ? <RespondentTable people={people} /> : <PeopleList people={people} />}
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

/** Every respondent with their ID, which can be copied, in two columns, and how many there are at the bottom, as in the platform's Respondents table (Tamy, 2026-12-24). */
const RespondentTable = ({ people }: { people: string[] }) => (
  <Table aria-label="Respondents" className="[&_td]:h-11 [&_td]:px-3 [&_td]:py-0 [&_th]:h-10 [&_th]:px-3 [&_th]:py-0">
    <TableHeader>
      <TableRow className="hover:bg-transparent">
        <TableHead>Respondents</TableHead>
        <TableHead>ID</TableHead>
      </TableRow>
    </TableHeader>
    <TableBody>
      {people.map((person) => (
        <TableRow key={person} className="hover:bg-transparent">
          <TableCell><span className="flex"><Person name={person} /></span></TableCell>
          <TableCell><CopyId id={RESPONDENT_IDS[person]} label={`Copy ${person}'s respondent ID`} /></TableCell>
        </TableRow>
      ))}
    </TableBody>
    <TableFooter className="bg-transparent">
      <TableRow className="hover:bg-transparent">
        <TableCell colSpan={2} className="font-normal text-secondary-muted-foreground">
          Respondents: <span className="font-medium text-surface-foreground">{people.length}</span>
        </TableCell>
      </TableRow>
    </TableFooter>
  </Table>
)

/** The drawer has room for the design system's regular avatar with the name beside it, as the account in the navigation menu; the tables keep the small one in an outline (Tamy, 2026-12-24). */
const PeopleList = ({ people, guests = 0 }: { people: string[]; guests?: number }) => (
  <ul className="flex flex-col gap-3">
    {people.map((person) => (
      <li key={person} className="flex items-center gap-3">
        <Avatar src={person === 'You' ? avatarUrl : undefined} name={person} aria-hidden="true" />
        {person}
      </li>
    ))}
    {guests > 0 && <li>{guestCount(guests)}</li>}
  </ul>
)

const guestCount = (guests: number) => `${guests} guest${guests === 1 ? '' : 's'}`

/** Once copied, the badge is green for as long as its check shows (Tamy, 2026-12-24): the design system's Badge shows only the check, and fills its status text while it does. */
const COPIED = 'has-[[role=status]:not(:empty)]:bg-success-soft has-[[role=status]:not(:empty)]:bg-none has-[[role=status]:not(:empty)]:text-success-soft-foreground [&:has([role=status]:not(:empty))_button]:bg-transparent [&:has([role=status]:not(:empty))_button]:text-success-soft-foreground'

/** The ID in a badge with a button that copies it (Tamy, 2026-12-24). */
const CopyId = ({ id, label }: { id: string; label: string }) => (
  <Badge type="secondary" copyValue={id} copyLabel={label} className={COPIED}>{id}</Badge>
)

/** `labelHidden`: only screen readers get the label, when what is under it already says it. */
const Detail = ({ label, labelHidden, children }: { label: string; labelHidden?: boolean; children: ReactNode }) => (
  <div className="relative flex flex-col gap-1.5">
    <dt className={labelHidden ? 'sr-only' : 'text-ui-label text-surface-foreground'}>{label}</dt>
    <dd className="min-w-0 text-body-small text-surface-foreground">{children}</dd>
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
            <Check aria-hidden />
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
            <Trash aria-hidden />
            Delete recording
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

const None = ({ children }: { children: ReactNode }) => <span className="text-body-small italic text-secondary-muted-foreground">{children}</span>

/** A row that opens and closes the table under it; closed at first. The whole row is the button. Last in its card, it touches the card's borders, with 16px at each side inside (Tamy, 2026-12-31):
    the negative margins are the Overview card's padding (`p-5`). */
function PastList({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  return (
    <div className="-mx-5 -mb-5 flex min-w-0 flex-col border-t border-border">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => setOpen(!open)}
        className={`flex w-full cursor-pointer items-center gap-4 px-4 py-3 text-left text-body-small text-surface-foreground transition-colors hover:text-accent-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring ${open ? '' : 'rounded-b-lg'}`}
      >
        <span className="flex-1">{label}</span>
        <CaretDown aria-hidden className={`size-4 transition-transform motion-reduce:transition-none ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && <div id={id} className="min-w-0 px-4 pb-4">{children}</div>}
    </div>
  )
}
