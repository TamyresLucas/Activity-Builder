import { useId, useState, type ReactNode } from 'react'
import { Button, Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, Table, TableBody, TableCell, TableCellTwoLines, TableHead, TableHeader, TableRow } from '@discuss-ds/ui'
import { CaretDown, Trash } from '@phosphor-icons/react'

/**
 * The project's past sessions on the Overview (Tamy, 2026-12-24): a row that says how many there are and opens the platform's table in place. Placeholder rows for the
 * Meal kit retention project (Tamy, 2026-12-24; they were copied from the platform), since the prototype holds no live sessions. Delete removes an interview's recording after asking (until the page is left: nothing is saved); the links in the
 * tables do nothing yet, like the page's other platform controls.
 */

type Role = 'Respondent' | 'Moderator' | 'Observer' | 'Translator'
const ROLES: Role[] = ['Respondent', 'Moderator', 'Observer', 'Translator']

interface PastInterview {
  name: string
  /** Has a recording; without one (a respondent who didn't come) the column shows N/A. */
  recorded?: boolean
  date: string
  time: string
  market: 'US' | 'BR'
  /** How many people of each role; a role left out shows a muted 0, one that is here is a link. */
  people: Partial<Record<Role, number>>
}

const PAST_INTERVIEWS: PastInterview[] = [
  { name: 'Lapsed subscriber 5', recorded: true, date: 'Dec 17, 2026', time: '2:00-3:00pm EST', market: 'US', people: { Respondent: 1, Moderator: 1, Observer: 2 } },
  { name: 'Lapsed subscriber 4', recorded: true, date: 'Dec 16, 2026', time: '11:00am-12:00pm EST', market: 'US', people: { Respondent: 1, Moderator: 1, Observer: 1 } },
  { name: 'Active subscriber 2', recorded: true, date: 'Dec 15, 2026', time: '4:00-5:00pm EST', market: 'BR', people: { Respondent: 1, Moderator: 1, Observer: 2, Translator: 1 } },
  { name: 'Active subscriber 1', recorded: true, date: 'Dec 10, 2026', time: '1:30-2:30pm EST', market: 'BR', people: { Respondent: 1, Moderator: 1, Translator: 1 } },
  { name: 'Family plan group', recorded: true, date: 'Dec 9, 2026', time: '6:00-7:30pm EST', market: 'US', people: { Respondent: 5, Moderator: 1, Observer: 3 } },
  { name: 'Lapsed subscriber 3', recorded: true, date: 'Dec 3, 2026', time: '10:00-11:00am EST', market: 'US', people: { Respondent: 1, Moderator: 1 } },
  { name: 'Lapsed subscriber 2', date: 'Nov 19, 2026', time: '3:00-4:00pm EST', market: 'US', people: { Moderator: 1, Observer: 1 } },
  { name: 'Lapsed subscriber 1', recorded: true, date: 'Nov 18, 2026', time: '12:30-1:30pm EST', market: 'US', people: { Respondent: 1, Moderator: 1, Observer: 2 } },
  { name: 'Pilot interview', recorded: true, date: 'Nov 12, 2026', time: '9:30-10:15am EST', market: 'US', people: { Respondent: 1, Moderator: 2 } },
]

/** `recording` is its length; a meeting without one was not recorded. */
const PAST_MEETINGS: { name: string; recording?: string; date: string; time: string }[] = [
  { name: 'Findings readout', recording: '42 min', date: 'Dec 18, 2026', time: '3:00-4:00pm EST' },
  { name: 'Observer briefing', date: 'Dec 8, 2026', time: '10:00-10:30am EST' },
  { name: 'Discussion guide review', recording: '28 min', date: 'Nov 10, 2026', time: '1:00-1:30pm EST' },
  { name: 'Project kickoff', recording: '55 min', date: 'Nov 3, 2026', time: '11:00am-12:00pm EST' },
]

const MARKETS = { US: { flag: '🇺🇸', name: 'United States' }, BR: { flag: '🇧🇷', name: 'Brazil' } }

const CELLS = '[&_td]:h-14 [&_td]:whitespace-nowrap [&_td]:px-3 [&_td]:py-0 [&_th]:h-12 [&_th]:whitespace-nowrap [&_th]:px-3 [&_th]:py-0'

/** The live interviews that are over, in the Upcoming Live Interviews card. */
export function PastInterviews() {
  /** The interviews whose recording was deleted, by name. */
  const [deleted, setDeleted] = useState<string[]>([])
  /** The interview whose recording is waiting for the researcher to confirm its deletion. */
  const [deleting, setDeleting] = useState<string | null>(null)
  return (
    <>
    <PastList label={`${PAST_INTERVIEWS.length} Past Interviews`}>
      <Table aria-label="Past interviews" className={CELLS}>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead>Name</TableHead>
            <TableHead>Recording</TableHead>
            <TableHead>Date & Time</TableHead>
            <TableHead>Market</TableHead>
            {ROLES.map((role) => <TableHead key={role}>{role}s</TableHead>)}
          </TableRow>
        </TableHeader>
        <TableBody>
          {PAST_INTERVIEWS.map((s) => (
            <TableRow key={s.name}>
              <TableCell className="text-surface-foreground">{s.name}</TableCell>
              <TableCell>
                {!s.recorded || deleted.includes(s.name) ? (
                  <None>N/A</None>
                ) : (
                  <Button variant="outline" size="sm" className="border-destructive text-destructive-foreground hover:text-destructive-foreground" onClick={() => setDeleting(s.name)} aria-label={`Delete the recording of ${s.name}`}><Trash aria-hidden /> Delete</Button>
                )}
              </TableCell>
              <TableCell><TableCellTwoLines primary={s.date} secondary={s.time} /></TableCell>
              <TableCell><span role="img" aria-label={MARKETS[s.market].name}>{MARKETS[s.market].flag}</span></TableCell>
              {ROLES.map((role) => <TableCell key={role}><People role={role} count={s.people[role]} /></TableCell>)}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </PastList>
    <DeleteRecordingDialog
      name={deleting}
      onCancel={() => setDeleting(null)}
      onDelete={() => {
        if (deleting) setDeleted((names) => [...names, deleting])
        setDeleting(null)
      }}
    />
    </>
  )
}

/** The sessions held in the personal meeting room, in its card. */
export function PastMeetings() {
  return (
    <PastList label={`${PAST_MEETINGS.length} Past Meetings`}>
      <Table aria-label="Past meetings" className={CELLS}>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead>Name</TableHead>
            <TableHead>Recording</TableHead>
            <TableHead>Date & Time</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {PAST_MEETINGS.map((s) => (
            <TableRow key={s.name}>
              <TableCell className="text-surface-foreground">{s.name}</TableCell>
              <TableCell>
                {s.recording ? <Button variant="link" size="sm" aria-label={`Recording of ${s.name}, ${s.recording}`}>{s.recording}</Button> : <None>N/A</None>}
              </TableCell>
              <TableCell><TableCellTwoLines primary={s.date} secondary={s.time} /></TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </PastList>
  )
}

/** Asks before deleting an interview's recording (Tamy, 2026-12-24): it can't be undone. The interview stays in the table. */
function DeleteRecordingDialog({ name, onDelete, onCancel }: { name: string | null; onDelete: () => void; onCancel: () => void }) {
  return (
    <Dialog open={name !== null} onOpenChange={(open) => !open && onCancel()}>
      <DialogContent closeLabel="Cancel">
        <DialogHeader>
          <DialogTitle>Delete recording?</DialogTitle>
        </DialogHeader>
        <DialogBody>
          <DialogDescription>The recording of “{name}” will be deleted. The interview stays in the list. This can’t be undone.</DialogDescription>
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

function People({ role, count }: { role: Role; count?: number }) {
  const text = `${count ?? 0} ${role}${count === 1 ? '' : 's'}`
  return count === undefined ? <None>{text}</None> : <Button variant="link" size="sm">{text}</Button>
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
