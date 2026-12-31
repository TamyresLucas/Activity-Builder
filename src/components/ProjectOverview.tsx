import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  Avatar,
  Button,
  Card as DsCard,
  NavRail,
  NavRailItem,
  OrgMonogram,
  Progress,
  ProjectSidebar,
  RadioGroup,
  RadioGroupFieldItem,
  Sheet,
  SheetBody,
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetTrigger,
  SheetTitle,
  SidebarNavItem,
  Table,
  Tag,
  TableBody,
  TableCell,
  TableCellTwoLines,
  TableHead,
  TableHeader,
  TableRow,
  Toast,
  ToastInline,
  Dialog,
  DialogBody,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Field,
  Input,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
  VideoPlayer,
} from '@discuss-ds/ui'
import {
  ArrowRight,
  ArrowSquareOut,
  Book,
  Brain,
  CalendarBlank,
  CaretDown,
  CaretRight,
  Certificate,
  ChartBar,
  ChartDonut,
  Check,
  ClipboardText,
  CloudArrowUp,
  Copy,
  CopySimple,
  DotsThreeVertical,
  DownloadSimple,
  EnvelopeSimple,
  Eye,
  Files,
  FolderOpen,
  GearSix,
  Globe,
  House,
  Images,
  Lightbulb,
  LinkSimple,
  List,
  Monitor,
  Newspaper,
  PaperPlaneTilt,
  PencilSimple,
  PencilSimpleLine,
  Plus,
  PresentationChart,
  Sliders,
  SmileyMeh,
  Tag as TagIcon,
  Trash,
  UserCircle,
  Users,
  X,
} from '@phosphor-icons/react'
import { AccountMenu } from './AccountMenu'
import avatarUrl from '../assets/avatar.png'
import type { ActivityListItem } from '../state/useActivity'
import { fitName, NAME_LENGTH } from '../types'
import { canSetComplete, canSetDraft } from '../studyStatus'
import { StudyStatusTag } from './StudyStatusTag'
import { InfoTip } from './InfoTip'
import { UpcomingInterviews } from './UpcomingInterviews'
import { UploadRecordings } from './UploadRecordings'
import { upcomingInterviews } from '../upcomingInterviews'
import { PastInterviews, PastMeetings } from './PastSessions'
import { COVERING, useCovering } from './useCovering'

/** The Method column's words for each research method (live interviews are not listed here). */
const MODE_LABELS: Record<ActivityListItem['method'], string> = { 'ai-interview': 'AI Interview', 'self-paced': 'Self-paced', 'live-interview': 'Live Interview' }

/** The project every sample AI interview belongs to, and the one the Overview opens on. */
export const OVERVIEW_PROJECT = 'Meal kit retention'

/**
 * The projects the breadcrumb can switch to (Tamy, 2026-12-01): the prototype has one real project, so two sample ones (with no studies) stand in for the others, with any other
 * project a study names.
 */
export const SAMPLE_PROJECTS = [OVERVIEW_PROJECT, 'Checkout redesign', 'Brand perception']
export const projectsOf = (activities: Pick<ActivityListItem, 'projectName'>[]): string[] => [...new Set([...SAMPLE_PROJECTS, ...activities.map((a) => a.projectName)])]

interface Props {
  /** Opens a study in the Respondent Experience, in a new tab. */
  onPreview: (id: string) => void
  /** Copies the study's respondent link: the same study link Preview opens, without the preview bar (Tamy, 2026-12-21). */
  onCopyLink: (id: string) => Promise<void>
  /** The AI interviews listed under Asynchronous Studies (the project's, newest first, are picked here). */
  activities: ActivityListItem[]
  /** The project showing (its breadcrumb no longer switches project: Tamy, 2026-12-04). */
  project: string
  /** New AI Interview: the only working button, opens "What do you want to create?". */
  onNewInterview: () => void
  /** A click on a row opens that interview in the builder (Tamy, 2026-11-28). */
  onEdit: (id: string) => void
  /** The pencil on a row renames the study in place (Tamy, 2026-11-28). */
  onRename: (id: string, name: string) => void
  /** The More menu's Set study as completed, Duplicate study and Delete study (Tamy, 2026-12-04). */
  onComplete: (id: string) => void
  /** The More menu's Set as Draft, for a Complete study (Tamy, 2026-12-14). */
  onSetDraft: (id: string) => void
  /** The More menu's Publish study, for a Draft or a published study's draft version (Tamy, 2026-12-14). */
  onPublish: (id: string) => void
  onDuplicate: (id: string) => void
  onDelete: (id: string) => void
}

/**
 * The project's Overview page, the prototype's first screen (Tamy, 2026-11-26): today's platform Overview rebuilt from the design system, with the
 * global rail and the project sidebar (Figma 848:223 and 848:263) holding the platform's menu names in its order. Only New AI Interview and Edit work.
 */
type CountColumn = 'incomplete' | 'complete'

/**
 * How many respondents started and finished a study. The prototype has no respondents yet, so they are 0, except for one sample study with example counts, so Set study as completed
 * (offered from one complete response) can be seen (Tamy, 2026-12-04). The table sorts by them already.
 */
const SAMPLE_COUNTS: Record<string, Record<CountColumn, number>> = { 'ai-interview': { incomplete: 3, complete: 12 } }
const responseCounts = (a: ActivityListItem): Record<CountColumn, number> => SAMPLE_COUNTS[a.id] ?? { incomplete: 0, complete: 0 }

/** The organization rail's items (the platform's order); Projects is the page's section. Shared by the rail and the navigation sheet below 1024px. */
const ORG_ITEMS = [
  { icon: <FolderOpen weight="fill" />, label: 'Projects', selected: true },
  { icon: <UserCircle />, label: 'Personas' },
  { icon: <Brain />, label: 'Intelligence' },
  { icon: <ChartDonut />, label: 'Segments' },
  { icon: <GearSix />, label: 'Admin' },
]

/** The project navigation's items (the platform's menu names in its order). Shared by the floating sidebar and the navigation sheet. */
const PROJECT_ITEMS = [
  { icon: <House weight="fill" />, label: 'Overview', selected: true },
  { icon: <CalendarBlank />, label: 'Calendar' },
  { icon: <Users />, label: 'Respondents', expandable: true },
  { icon: <ClipboardText />, label: 'Interview Prep', expandable: true },
  { icon: <Lightbulb />, label: 'Insights', expandable: true },
  { icon: <Sliders />, label: 'Settings' },
]

export function ProjectOverview({ activities, project, onNewInterview, onEdit, onPreview, onRename, onComplete, onSetDraft, onPublish, onDuplicate, onDelete, onCopyLink }: Props) {
  // With interviews listed, their Join is the primary button (Tamy, 2026-12-31).
  const interviewActions = <><Button variant="outline"><EnvelopeSimple aria-hidden /> Invites <CaretDown aria-hidden /></Button><Button variant={HAS_UPCOMING ? 'outline' : 'default'} aria-label="Schedule Interview"><CalendarBlank aria-hidden /> Schedule</Button></>
  const roomActions = <><Button variant="outline"><LinkSimple aria-hidden /> Copy Link</Button><Button variant="outline"><PaperPlaneTilt aria-hidden /> Join Room</Button></>
  const { viewport, covering } = useCovering()
  /** The recordings uploaded from elsewhere: five placeholders and the ones added here, until the page is left. */
  const [uploaded, setUploaded] = useState(5)
  /** The study waiting for the researcher to confirm its deletion. */
  const [deleting, setDeleting] = useState<{ id: string; name: string } | null>(null)
  /** The last study can't be deleted: the builder always has one open. */
  const canDelete = activities.length > 1
  /** Each copy of a respondent link shows a "Link copied" toast for 5 seconds (Tamy, 2026-12-04); the count restarts it when the link is copied again. */
  const [copied, setCopied] = useState(0)
  /**
   * Copies a study's respondent link (`onCopyLink`): a working link to the Respondent Experience that carries the study, as Preview opens it (Tamy, 2026-12-21; the
   * placeholder on this site led to a 404). The toast shows once the link is on the clipboard.
   */
  const copyLink = (id: string) => {
    void onCopyLink(id).then(() => setCopied((n) => n + 1), () => undefined)
  }
  /** The study being renamed from its row's pencil (a dialog with Save and Cancel, Tamy 2026-11-28). */
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null)
  const [sidebarOpen, setSidebarOpen] = useState(true)
  /** The column the studies are sorted by, Incomplete or Complete (Tamy, 2026-12-01); none sorts by the last edit. */
  const [sortBy, setSortBy] = useState<{ column: CountColumn; dir: 'asc' | 'desc' } | null>(null)
  const sortOn = (column: CountColumn) => setSortBy((s) => (s?.column === column ? { column, dir: s.dir === 'desc' ? 'asc' : 'desc' } : { column, dir: 'desc' }))
  const sortFor = (column: CountColumn) => (sortBy?.column === column ? sortBy.dir : 'none')
  const interviews = activities
    // Asynchronous: every AI interview (and self-paced study) of the project; a live interview is listed under Upcoming Live Interviews, not here.
    .filter((a) => a.projectName === project && a.method !== 'live-interview')
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    // Sorted by a count: the first click puts the most first, the next the fewest; equal counts keep the last edited first (the sort is stable).
    .sort((a, b) => (sortBy ? (responseCounts(a)[sortBy.column] - responseCounts(b)[sortBy.column]) * (sortBy.dir === 'asc' ? 1 : -1) : 0))
  return (
    <div className="flex min-h-0 flex-1">
      {/* From 768px; below it the rail and the project navigation are in the top bar's menu (phones only, Tamy 2026-12-30; it was tablets too). */}
      <NavRail
        aria-label="Organization"
        hierarchy="primary"
        className="max-md:hidden bg-surface"
        header={<OrgMonogram aria-label="Discuss">D</OrgMonogram>}
        footer={
          <>
            {/* The account, under a divider (Figma "Account"). */}
            <div className="flex w-full justify-center border-t border-border pt-3">
              <AccountMenu side="right">
                <button type="button" aria-label="Your account" className="rounded-full outline-offset-2">
                  <Avatar src={avatarUrl} name="Your account" aria-hidden="true" />
                </button>
              </AccountMenu>
            </div>
          </>
        }
      >
        {/* Projects is selected, so the open folder (Figma 848:223). */}
        {ORG_ITEMS.map((item) => <NavRailItem key={item.label} {...item} />)}
      </NavRail>
      {/* Right of the organization rail (its "D" sits level with the bar, Tamy 2026-12-01): the top bar, then the project navigation and the page under it. */}
      <div className="flex min-w-0 flex-1 flex-col">
      <OverviewTopBar project={project} />
      <div className="flex min-h-0 flex-1">
      {/* Hidden below md (Tamy 2026-12-30: only on phones; it was below lg), where the top bar's menu holds it. The project navigation is the design system's floating card (Tamy, 2026-12-18; it was a full-height
          column that turned into a rail): expanded, a card of rows; collapsed, a card of icon squares with tooltips that opens over the page while the mouse is on it.
          Its own Collapse / Expand control is at its top (Tamy, 2026-12-18: the top bar's toggle went). */}
      <div className="hidden shrink-0 items-start py-6 pl-4 md:flex">
        <ProjectSidebar aria-label="Project" variant="floating" collapsed={!sidebarOpen} onCollapsedChange={(collapsed) => setSidebarOpen(!collapsed)}>
          {PROJECT_ITEMS.map((item) => <SidebarNavItem key={item.label} {...item} />)}
        </ProjectSidebar>
      </div>

      <main className="no-scrollbar relative @container min-w-0 flex-1 overflow-y-auto" aria-label="Overview">
        {/* The left column is 200px wider at most (Tamy, 2026-12-02: 1013px, was 813px); the right column is 395px, and narrower with the page (36% of it, 240px at
            least) so the left one keeps the larger share. Two columns from lg, one below it: the project navigation beside the page (from md) leaves no room for two.
            In one column on touch (phones and tablets only) the two columns are `contents`, so the cards can change places: Project Members first and Services last (Tamy, 2026-12-23); `reading-flow` keeps the
            keyboard order the same as the one on screen, where the browser supports it. */}
        <div className="mx-auto grid w-full max-w-[1480px] grid-cols-1 gap-6 [reading-flow:grid-order] px-4 py-8 sm:px-6 lg:grid-cols-[minmax(0,1fr)_clamp(15rem,36cqi,395px)]">
          <h1 className="pointer-coarse:max-lg:-order-2 text-heading-h1 text-surface-foreground lg:col-span-full">Overview</h1>
          <div className="flex min-w-0 flex-col gap-6 pointer-coarse:max-lg:contents">
            {/* Below 1024px, its buttons go under the translator options when they don't fit beside the title (28rem of the card's own room; Tamy, 2026-12-31). */}
            <Card title="Personal Meeting Room" className="@container" actionsClass="max-lg:hidden max-lg:@min-[28rem]:flex" actions={roomActions}>
              <p className="text-body-small text-secondary-muted-foreground">The personal meeting room is always available to you via this customizable link.</p>
              <div className="flex flex-col gap-2">
                {/* The size of the builder's card titles, with its detail in an info icon as theirs (Tamy, 2026-12-31). */}
                <p className="flex items-center gap-2 text-body-section text-surface-foreground">
                  Select Translator Type
                  <span className="-my-1 flex"><InfoTip about="translator type">Applies to future sessions</InfoTip></span>
                </p>
                <RadioGroup defaultValue="none" className="flex flex-row flex-wrap gap-x-6 gap-y-2" aria-label="Translator type">
                  <RadioGroupFieldItem value="none" label="No Translator" />
                  <RadioGroupFieldItem value="simultaneous" label="Test Simultaneous Translator" />
                  <RadioGroupFieldItem value="consecutive" label="Test Consecutive Translator" />
                </RadioGroup>
              </div>
              <div className="grid grid-cols-2 gap-2 lg:hidden @min-[28rem]:hidden [&>button]:px-2">{roomActions}</div>
              <PastMeetings />
            </Card>

            <Card
              title="Asynchronous Studies"
              className="@container"
              actionsClass={BY_LABEL}
              actions={
                <>
                  {/* Side by side, with shorter labels where the card is too narrow for the full ones (Tamy, 2026-12-31): the plus says new, the card says studies. */}
                  <Button onClick={onNewInterview} aria-label="New AI Interview"><Plus aria-hidden /> <span><span className="@max-[26rem]:hidden">New </span>AI Interview</span></Button>
                  <Button aria-label="New Self-Paced Study"><Plus aria-hidden /> <span><span className="@max-[26rem]:hidden">New </span>Self-Paced<span className="@max-[26rem]:hidden"> Study</span></span> <CaretDown aria-hidden /></Button>
                </>
              }
            >
              {/* The studies are a table from lg, and cards below it when the table no longer fits this card (844px and its border; Tamy, 2026-12-23);
                  the cards are two per row, and one per row when this card is under 544px. Beside the navigation, a table that doesn't fit scrolls sideways. Every column always shows in the table
                  (Tamy, 2026-11-27): the other columns are as narrow as their content allows, and the study name takes the room they leave and ends in "…". */}
              <div className="@container">
              <div className="hidden overflow-x-auto lg:block @min-[52.875rem]:block [&>div]:rounded-md">
                <Table containerRef={viewport} className={`${covering ? COVERING : ''} min-w-211 table-fixed [&_td]:h-14 [&_td]:px-3 [&_td]:py-0 [&_th]:h-14 [&_th]:whitespace-nowrap [&_th]:px-3 [&_th]:py-0`}>
                  <TableHeader>
                    {/* The header row keeps its background on hover (the design system's rows turn accent-soft). Only a title that sorts the column (a sortable TableHead, which has aria-sort)
                        turns accent-foreground on hover (Tamy, 2026-12-01). Its caret shows only once it is clicked, so only the column the studies are sorted by
                        shows one (Tamy, 2026-12-01). */}
                    <TableRow className="hover:bg-transparent [&_th[aria-sort]]:transition-colors [&_th[aria-sort]]:hover:text-accent-foreground [&_th[aria-sort=none]_svg]:hidden">
                      <TableHead>Study Name</TableHead>
                      {/* Shown again (Tamy, 2026-12-14): Draft, Published or Complete. */}
                      <TableHead className="w-28">Status</TableHead>
                      <TableHead className="w-28">Method</TableHead>
                      <TableHead className="w-28">Updated</TableHead>
                      <TableHead className="w-27">End Date</TableHead>
                      <TableHead className="w-24" sortable sort={sortFor('incomplete')} onSort={() => sortOn('incomplete')}>Incomplete</TableHead>
                      <TableHead className="w-22" sortable sort={sortFor('complete')} onSort={() => sortOn('complete')}>Complete</TableHead>
                      <TableHead className="sticky -right-0.5 z-10 w-14 bg-surface pointer-coarse:w-16"><span className="sr-only">Actions</span></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {interviews.map((a) => (
                      // A click anywhere on the row opens the study in the builder, and Enter does when the row has keyboard focus (Tamy, 2026-11-28); the row's buttons and the
                      // rename field keep their clicks to themselves.
                      <TableRow
                        key={a.id}
                        tabIndex={0}
                        aria-label={`Open ${a.name}`}
                        // Stays in its hover state while its More menu is open (Tamy, 2026-12-04): the menu is portaled, so the pointer leaves the row to reach it.
                        className="cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-input-accent focus-visible:ring-inset has-[[aria-expanded=true]]:bg-accent-soft"
                        onClick={() => onEdit(a.id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && e.target === e.currentTarget) onEdit(a.id)
                        }}
                      >
                        {/* The name stays on one line and ends in "…" when it does not fit, with the full name on hover (Tamy, 2026-11-27). */}
                        <TableCell className="text-surface-foreground">
                          <TruncatedName name={a.name} />
                        </TableCell>
                        <TableCell><StudyStatusTag study={a} /></TableCell>
                        <TableCell><Tag variant="default">{MODE_LABELS[a.method]}</Tag></TableCell>
                        {/* Updated, was Recent (Tamy, 2026-12-04): the date of the last edit, with its time under it. */}
                        <TableCell className="whitespace-nowrap">
                          <TableCellTwoLines primary={shortDate(a.updatedAt)} secondary={shortTime(a.updatedAt)} />
                        </TableCell>
                        {/* The study's end date, with its time under it, as Updated; blank when it has none (Tamy, 2026-12-14: was "Open Ended"). */}
                        <TableCell className="whitespace-nowrap">
                          {a.endDate && <TableCellTwoLines primary={shortDate(a.endDate)} secondary={shortTime(a.endDate)} />}
                        </TableCell>
                        <TableCell>{responseCounts(a).incomplete}</TableCell>
                        <TableCell>{responseCounts(a).complete}</TableCell>
                        {/* Every row action is in the More menu, which always shows (Tamy, 2026-12-24; Preview and Copy respondent link were buttons shown on hover). Its column is as in the
                            past sessions' tables: pinned to the right edge and solid (the surface plus the row's accent-soft on top), with a line on its left while it covers other columns.
                            It stops 1px short of the row's lines so it doesn't hide half of them. */}
                        <TableCell className="sticky -right-0.5 z-10 bg-surface [clip-path:inset(1px_0)] group-hover/row:bg-linear-to-r group-hover/row:from-accent-soft group-hover/row:to-accent-soft has-[[aria-expanded=true]]:bg-linear-to-r has-[[aria-expanded=true]]:from-accent-soft has-[[aria-expanded=true]]:to-accent-soft">
                          <div className="flex justify-end">
                            <StudyMoreMenu
                              study={a}
                              canDelete={canDelete}
                              onPreview={() => onPreview(a.id)}
                              onRename={() => setRenaming({ id: a.id, name: a.name })}
                              onCopyLink={() => copyLink(a.id)}
                              canComplete={canSetComplete(a.status, responseCounts(a).complete)}
                              onComplete={() => onComplete(a.id)}
                              canSetDraft={canSetDraft(a.status)}
                              onSetDraft={() => onSetDraft(a.id)}
                              onPublish={() => onPublish(a.id)}
                              onDuplicate={() => onDuplicate(a.id)}
                              onDelete={() => setDeleting({ id: a.id, name: a.name })}
                            />
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                    {interviews.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={8} className="text-secondary-muted-foreground">No studies yet.</TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </div>
              {/* Below lg, where the table does not fit, the studies are design-system cards (Tamy, 2026-12-23; was a list on phones only): the whole name, its status and method, its last edit and
                  responses, and the More menu always showing (a touch has no hover), which also holds Preview. A click on the card opens the study, as the table's row does. */}
              <ul className="grid gap-3 @min-[34rem]:grid-cols-2 lg:hidden @min-[52.875rem]:hidden" aria-label="Studies">
                {interviews.map((a) => (
                  <li key={a.id} className="flex">
                    <DsCard interactive className="flex-row items-start gap-2 rounded-md p-4">
                      <button type="button" className="flex min-w-0 flex-1 flex-col gap-2 text-left focus-visible:outline-2 focus-visible:outline-ring" onClick={() => onEdit(a.id)} aria-label={`Open ${a.name}`}>
                        <span className="line-clamp-2 text-body-section text-surface-foreground">{a.name}</span>
                        <span className="text-body-small text-secondary-muted-foreground">
                          Updated {shortDate(a.updatedAt)} · {responseCounts(a).complete} complete · {responseCounts(a).incomplete} incomplete
                        </span>
                        {/* The badges come last, as the study's badge does in a live interview's card (Tamy, 2026-12-31). */}
                        <span className="flex flex-wrap items-center gap-2">
                          <StudyStatusTag study={a} />
                          <Tag variant="default">{MODE_LABELS[a.method]}</Tag>
                        </span>
                      </button>
                      <StudyMoreMenu
                        study={a}
                        canDelete={canDelete}
                        onPreview={() => onPreview(a.id)}
                        onRename={() => setRenaming({ id: a.id, name: a.name })}
                        onCopyLink={() => copyLink(a.id)}
                        canComplete={canSetComplete(a.status, responseCounts(a).complete)}
                        onComplete={() => onComplete(a.id)}
                        canSetDraft={canSetDraft(a.status)}
                        onSetDraft={() => onSetDraft(a.id)}
                        onPublish={() => onPublish(a.id)}
                        onDuplicate={() => onDuplicate(a.id)}
                        onDelete={() => setDeleting({ id: a.id, name: a.name })}
                      />
                    </DsCard>
                  </li>
                ))}
                {interviews.length === 0 && <li className="text-body-small text-secondary-muted-foreground">No studies yet.</li>}
              </ul>
              </div>
            </Card>

            <Card
              title="Upcoming Live Interviews"
              besideFrom="32rem"
              belowClass={HALF_EACH}
              actions={HAS_UPCOMING && interviewActions}
              support={
                <p className="text-body-small text-secondary-muted-foreground">
                  Conduct live, moderated interviews to ask all of your qualitative research questions in a meeting room built just for researchers like you.{' '}
                  <Button variant="link" size="sm">Learn how to get started</Button>
                </p>
              }>
              {/* With none scheduled there is nothing to filter or show times for: an empty state, with the two actions in it, takes the place of the tabs and the timezone (Tamy, 2026-12-31). */}
              {HAS_UPCOMING ? (
                <UpcomingInterviews />
              ) : (
                <div className="flex flex-col items-center gap-4 rounded-md border border-border bg-background px-4 py-6 text-center">
                  <CalendarBlank size={24} className="text-secondary-muted-foreground" aria-hidden />
                  <p className="text-ui-label text-surface-foreground">No live interviews scheduled</p>
                  <div className={`flex flex-wrap justify-center gap-2 ${HALF_EACH}`}>{interviewActions}</div>
                </div>
              )}
              <PastInterviews />
            </Card>

            {/* What is uploaded and the space used, then the upload area, then what it is for (Tamy, 2026-12-31). */}
            <Card
              title="Upload Off-Platform Research"
              besideFrom="36rem"
              belowClass={BY_LABEL}
              actions={
                <>
                  <Button variant="ghost" aria-label="Learn more about uploads">Learn more</Button>
                  {/* Its arrow is on the right, as Explore's is: the two exceptions to the icon rule (Tamy, 2026-12-31; buttonIcons.test.ts). */}
                  <Button variant="outline">Watch recordings <ArrowRight aria-hidden /></Button>
                </>
              }
              // A status, so a finished upload's new count is announced. The space used is a placeholder.
              support={<p role="status" className="text-body-small text-secondary-muted-foreground">{uploaded} recordings uploaded · 50 of 200 GB used</p>}>
              <UploadRecordings onUploaded={() => setUploaded((n) => n + 1)} />
              {/* One paragraph, so the links read as part of the text (Tamy, 2026-12-31). */}
              <p className="text-body-small text-secondary-muted-foreground">
                Uncover insights from your previously recorded research. <Button variant="link" size="sm">View supported formats</Button> or <Button variant="link" size="sm">learn how to get started</Button>.
              </p>
            </Card>

            <Card title="Documents">
              {/* The rows touch the card's borders, as every row with a caret in a card (Tamy, 2026-12-31): the negative margins are the card's padding. */}
              <ul className="-mx-5 -mb-5 flex flex-col">
                {/* The icons of Interview Materials where the item is the same (Tamy, 2026-12-31). */}
                {([
                  [Images, 'Stimuli', 'Empty'],
                  [Certificate, 'Consent Forms', '1 file(s)'],
                  [Globe, 'Custom Vocabulary Lists', 'Empty'],
                  [PresentationChart, 'Reports', 'Empty'],
                  [Files, 'Other documents', 'Empty'],
                ] as const).map(([ItemIcon, name, count]) => (
                  <li key={name}><Row icon={<ItemIcon aria-hidden />} label={name} value={count} trailing={<CaretRight aria-hidden />} /></li>
                ))}
              </ul>
            </Card>
          </div>

          <div className="flex min-w-0 flex-col gap-6 pointer-coarse:max-lg:contents">
            <Card title="Project Members (11)" className="pointer-coarse:max-lg:-order-1">
              <Button variant="outline" className="self-start"><Users aria-hidden /> Manage Members</Button>
            </Card>

            <Card
              title="Services"
              className="pointer-coarse:max-lg:order-1"
              besideFrom="18rem"
              actions={<Button variant="outline"><ArrowSquareOut aria-hidden /> Request Services</Button>}
              support={<p className="text-body-small text-secondary-muted-foreground">No services have been requested for this project yet. Our experts can help you with recruitment, scheduling, document creation and more.</p>}>
              <ToastInline variant="neutral" className="min-h-11.5">Your subscription includes some services!</ToastInline>
            </Card>

            <Card title="Insights" actionsClass="ml-auto" actions={<Button variant="outline" aria-label="Explore Insights">Explore <ArrowRight aria-hidden /></Button>}>
              {/* Positive in the success tokens (the fill), Neutral in the warning tokens (the rest of the track); the design system's Progress has no tone prop. The fill has square ends and the
                  rounded track crops it, and a 2px line in the surface token (white, or the dark surface in
                  dark mode) separates the two (Tamy, 2026-11-30). */}
              <Progress
                value={33}
                label="Clips Sentiment"
                detailsStart={<span className="text-success-foreground">33% Positive</span>}
                detailsEnd={<span className="text-warning-foreground">67% Neutral</span>}
                className="[&_[role=progressbar]]:overflow-hidden [&_[role=progressbar]]:bg-warning [&_[role=progressbar]>div]:rounded-none [&_[role=progressbar]>div]:border-r-2 [&_[role=progressbar]>div]:border-surface [&_[role=progressbar]>div]:bg-success"
              />
              <div className="flex flex-col gap-2 border-t border-border pt-4">
                <p className="text-ui-label text-surface-foreground">Latest Insight</p>
                {/* A sample clip that looks like an interview, so the thumbnail and the play button on it can be seen (Tamy, 2026-12-31): a still photo with no sound, by SHVETS production on Pexels (free license, https://www.pexels.com/photo/7516247/). `#t` shows a frame of it before it plays, in iPhone Safari too. */}
                <VideoPlayer
                  // Its title and support text in the style of every card in a card (text-body-section, text-body-small); the player has no prop for it.
                  className="rounded-md [&_p.text-ui-caption]:text-body-small [&_p.text-ui-label]:text-body-section"
                  src="/samples/interview-clip.mp4#t=0.1"
                  aspect="video"
                  compactInfo
                  controls="hover"
                  moreIn="info"
                  // The clip's overall sentiment, in the warning tone like Neutral in Clips Sentiment.
                  badge={<Tag variant="warning"><SmileyMeh aria-hidden /> Neutral Sentiment</Tag>}
                  name="Highlight Reel Test"
                  details={['No Tags Added']}
                  initialDuration={52}
                  onMore={() => {}}
                />
              </div>
            </Card>

            <Card title="Interview Materials">
              <p className="text-body-small text-secondary-muted-foreground">Our suite of integrated features enables you to customize your research experience to your needs.</p>
              {/* The Documents card's rows, to the card's borders with a divider between (Tamy, 2026-12-31). */}
              <ul className="-mx-5 -mb-5 flex flex-col">
                {/* The platform's icons for each material, in the regular (outlined) weight. */}
                {([
                  [<Certificate />, 'Consent Forms', '1 created'],
                  [<Book />, 'Discussion Guides', '2 created'],
                  [<TagIcon />, 'Manage Tags', '0 pinned tags'],
                  [<ChartBar />, 'Polls', '0 created'],
                  [<Images />, 'Stimuli', '0 uploaded'],
                  [<Globe />, 'Custom Vocabulary', '0 list(s)'],
                  [<Newspaper />, 'Takeaways', 'Not Customized'],
                  [<Monitor />, 'Video Test Question', 'Not Customized'],
                ] as const).map(([icon, name, status]) => (
                  <li key={name}><Row icon={icon} label={name} value={status} trailing={<CaretRight aria-hidden />} /></li>
                ))}
              </ul>
            </Card>

            <Card title="Quick Downloads">
              <p className="text-body-small text-secondary-muted-foreground">One-click to download all the transcripts or recordings from your studies and interviews in this project.</p>
              <div className="flex flex-wrap gap-3 [&>*]:min-w-fit [&>*]:flex-1">
                <Button variant="outline"><DownloadSimple aria-hidden /> All Transcripts</Button>
                <Button variant="outline"><DownloadSimple aria-hidden /> All Recordings</Button>
              </div>
            </Card>
          </div>
        </div>
      </main>
      </div>
      </div>
      {/* Outside the table, so clicks in the dialog never reach a row (which opens its study). */}
      <RenameDialog
        study={renaming}
        onCancel={() => setRenaming(null)}
        onSave={(name) => {
          if (renaming) onRename(renaming.id, name)
          setRenaming(null)
        }}
      />
      {copied > 0 && (
        <Toast key={copied} open duration={5000} variant="success" title="Link copied" onOpenChange={(open) => !open && setCopied(0)} />
      )}
      <DeleteDialog
        study={deleting}
        onCancel={() => setDeleting(null)}
        onDelete={() => {
          if (deleting) onDelete(deleting.id)
          setDeleting(null)
        }}
      />
    </div>
  )
}

/**
 * The Overview's top bar, the builder's (`TopBar`) for the project page (Tamy, 2026-12-01): right of the organization rail, level with its 64px header, with a border below
 * and 12px sides, over the project navigation and the page. It names the project, the page the researcher is on (the navigation's collapse control is in the navigation itself).
 */
function OverviewTopBar({ project }: { project: string }) {
  return (
    <header className="flex h-16 shrink-0 items-center gap-2 border-b border-border bg-surface pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] lg:gap-4">
      <NavigationSheet />
      {/* Projects / the project (the menu to switch project was removed, Tamy, 2026-12-04), in the builder's breadcrumb style: the open folder stays with the project name (Tamy), which is
          the page, in bold. "Projects" hovers like the builder's project crumb, with "Back to projects" at once (Tamy, 2026-12-01); this prototype has no projects page, so a click
          goes nowhere. */}
      <nav className="flex min-w-0 items-center gap-2 text-sm" aria-label="Breadcrumb">
        <Tooltip delayDuration={0}>
          <TooltipTrigger asChild>
            <button type="button" className="shrink-0 rounded-sm text-muted-foreground transition-colors hover:text-foreground">
              Projects
            </button>
          </TooltipTrigger>
          <TooltipContent>Back to projects</TooltipContent>
        </Tooltip>
        <span className="shrink-0 text-muted-foreground">/</span>
        <span className="inline-flex min-w-0 items-center gap-1.5 font-semibold text-foreground" aria-current="page">
          <FolderOpen size={16} weight="fill" aria-hidden className="shrink-0" />
          <span className="truncate">{project}</span>
        </span>
      </nav>
    </header>
  )
}

/** One section of the page: a surface card with a title (no icon: Tamy, 2026-11-26), optional actions at the right, then its content. */
/**
 * The navigation below 768px (phones only, Tamy 2026-12-30): a menu button at the top bar's left that opens the organization rail's and the project
 * navigation's items in a sheet from the left, Organization first (Tamy, 2026-12-23). An app recipe, not a design-system component: it holds the platform's own menu (design-system `Sheet` and `SidebarNavItem`).
 */
function NavigationSheet() {
  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon" className="shrink-0 md:hidden" aria-label="Open navigation">
          <List size={20} aria-hidden />
        </Button>
      </SheetTrigger>
      <SheetContent side="left" hideClose className="w-80 max-w-[85vw]" aria-describedby={undefined}>
        {/* The X is in the title's row, so the monogram, the name and the X are centred on one line, and the name is as small and light as the study's in the builder's phone menu (Tamy, 2026-12-29). */}
        <SheetHeader className="flex-row items-center gap-2 py-3 pr-3">
          <SheetTitle className="flex min-w-0 flex-1 items-center gap-3 text-ui-label font-medium text-secondary-muted-foreground">
            <OrgMonogram aria-hidden className="size-8">D</OrgMonogram>
            Discuss
          </SheetTitle>
          <SheetClose asChild>
            <Button variant="ghost" size="icon-sm" className="shrink-0" aria-label="Close navigation">
              <X size={16} aria-hidden />
            </Button>
          </SheetClose>
        </SheetHeader>
        <SheetBody className="flex flex-col gap-6">
          {([['Organization', ORG_ITEMS], ['Project', PROJECT_ITEMS]] as const).map(([name, items]) => (
            <nav key={name} aria-label={name} className="flex flex-col gap-1">
              <p className="px-2 text-ui-caption text-secondary-muted-foreground">{name}</p>
              <ul className="flex flex-col gap-0.5">
                {/* The organization's selected item is filled with primary, as on the primary rail it stands in for; the project's keeps the secondary fill (Tamy, 2026-12-23). */}
                {items.map((item) => (
                  <SidebarNavItem key={item.label} {...item} className={items === ORG_ITEMS && 'selected' in item ? 'bg-primary bg-none text-primary-foreground' : undefined} />
                ))}
              </ul>
            </nav>
          ))}
          <div className="mt-auto border-t border-border pt-4">
            <AccountMenu side="top">
              <button type="button" className="flex w-full items-center gap-3 rounded-md text-left text-ui-label text-surface-foreground outline-offset-2">
                <Avatar src={avatarUrl} name="Your account" aria-hidden="true" />
                Your account
              </button>
            </AccountMenu>
          </div>
        </SheetBody>
      </SheetContent>
    </Sheet>
  )
}

/** Without live interviews coming up, their card shows its empty state. */
const HAS_UPCOMING = upcomingInterviews(Date.now()).length > 0

/** On a phone, two actions share a row, half each. */
const HALF_EACH = 'max-sm:grid max-sm:w-full max-sm:grid-cols-2 max-sm:[&>button]:px-2'
/** The same, by the length of each label, one under the other when they don't fit side by side. */
const BY_LABEL = 'max-sm:flex max-sm:w-full max-sm:flex-wrap max-sm:[&>button]:grow max-sm:[&>button]:px-2'

/** Where a card's buttons fit beside its title, by the card's own room. Whole class names, for Tailwind to find. */
const BESIDE_FROM = {
  '18rem': { beside: 'hidden @min-[18rem]:flex', below: '@min-[18rem]:hidden' },
  '32rem': { beside: 'hidden @min-[32rem]:flex', below: '@min-[32rem]:hidden' },
  '36rem': { beside: 'hidden @min-[36rem]:flex', below: '@min-[36rem]:hidden' },
}

/**
 * A card of the page, 12px at the corners (`rounded-lg`). Whatever has a border inside it (a study, an interview, a table, a clip) is one step down, 8px (`rounded-md`), so
 * its corners never look rounder than the card's (Tamy, 2026-12-31): the design system's Card, tables and video player are rounder by default. Its title is
 * `text-body-section`, like a live interview's (Tamy, same day).
 */
interface CardProps {
  title: string
  className?: string
  actions?: ReactNode
  /** Where the actions go on a phone: one under the other by default, `ml-auto` beside the title (one short button). */
  actionsClass?: string
  /** What the card is for. With `besideFrom` it is always right under the title: the actions come after it where they don't fit beside the title (Tamy, 2026-12-31). */
  support?: ReactNode
  /** The room the title and the actions need to share a row. */
  besideFrom?: keyof typeof BESIDE_FROM
  /** How the actions are laid out after the support text. */
  belowClass?: string
  children: ReactNode
}

function Card({ title, className = '', actions, actionsClass = 'max-sm:w-full max-sm:flex-col max-sm:items-stretch', support, besideFrom, belowClass = 'max-sm:[&>button]:w-full', children }: CardProps) {
  const at = besideFrom && BESIDE_FROM[besideFrom]
  return (
    <section className={`flex min-w-0 flex-col gap-4 rounded-lg border border-border bg-surface p-5 ${at ? '@container' : ''} ${className}`} aria-label={title}>
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-3">
        <h2 className="text-heading-h4 text-surface-foreground">{title}</h2>
        {/* Below 640px the actions take the card's width, one under the other, so they're easy to tap (mobile, Tamy 2026-12-22). */}
        {actions && <div className={`flex-wrap items-center gap-2 ${at ? at.beside : `flex ${actionsClass}`}`}>{actions}</div>}
      </div>
      {support}
      {actions && at && <div className={`flex flex-wrap gap-2 ${at.below} ${belowClass}`}>{actions}</div>}
      {children}
    </section>
  )
}

/** A list row with a label, an optional value in the middle and a trailing icon (Documents). */
/** An item of a card that opens something: the whole row is the button, its words plain text and not a link (Tamy, 2026-12-31). */
function Row({ icon, label, value, trailing }: { icon: ReactNode; label: string; value?: string; trailing: ReactNode }) {
  return (
    <button
      type="button"
      className="flex w-full items-center gap-4 border-t border-border px-4 py-3 text-left text-body-small text-surface-foreground [&>svg]:size-4 transition-colors hover:bg-accent-soft focus-visible:-outline-offset-2 focus-visible:outline-2 focus-visible:outline-ring in-[li:last-child]:rounded-b-lg [&>svg]:shrink-0"
    >
      <span className="flex min-w-0 flex-1 items-center gap-2 [&>svg]:size-5 [&>svg]:shrink-0">
        {icon}
        {label}
      </span>
      {value && <span className="w-1/3 text-secondary-muted-foreground">{value}</span>}
      {trailing}
    </button>
  )
}

function shortDate(iso: string): string {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

/** The time of day, as the platform writes it ("4:41pm"). */
function shortTime(iso: string): string {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).replace(' ', '').toLowerCase()
}

/** Renames a study from its row (Tamy, 2026-11-28): the name in a field, then Save or Cancel. Save waits for a name of at least the minimum length; Enter saves too. */
function RenameDialog({ study, onSave, onCancel }: { study: { id: string; name: string } | null; onSave: (name: string) => void; onCancel: () => void }) {
  const [name, setName] = useState('')
  const [shownFor, setShownFor] = useState<string | null>(null)
  const field = useRef<HTMLInputElement>(null)
  if (study && shownFor !== study.id) {
    setShownFor(study.id)
    setName(study.name)
  }
  if (!study && shownFor) setShownFor(null)
  // Selected again just after the dialog opens: its own focus handling runs after the open-focus step and leaves the cursor at the end.
  useEffect(() => {
    if (!shownFor) return
    const t = window.setTimeout(() => {
      field.current?.focus()
      field.current?.select()
    }, 60)
    return () => window.clearTimeout(t)
  }, [shownFor])
  const fitted = fitName(name)
  const valid = fitted.length >= NAME_LENGTH.min
  const save = () => valid && onSave(fitted)
  return (
    <Dialog open={!!study} onOpenChange={(open) => !open && onCancel()}>
      {/* The dialog's own opening focus is replaced: the name field takes it with the name selected, so typing replaces it. */}
      <DialogContent
        closeLabel="Cancel"
        onOpenAutoFocus={(e) => {
          e.preventDefault()
          field.current?.focus()
          field.current?.select()
        }}
      >
        <DialogHeader>
          <DialogTitle>Rename study</DialogTitle>
        </DialogHeader>
        <DialogBody>
          <Field label="Study name" status={valid ? undefined : 'error'} message={valid ? undefined : `Use at least ${NAME_LENGTH.min} characters.`}>
            {(control) => (
              <Input
                {...control}
                ref={field}
                value={name}
                maxLength={NAME_LENGTH.max}
                onChange={(e) => setName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') save()
                }}
              />
            )}
          </Field>
        </DialogBody>
        <DialogFooter>
          <Button variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
          <Button disabled={!valid} onClick={save}>
            <Check aria-hidden />
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/**
 * A study row's More menu (Tamy, 2026-12-04): the platform's actions for an activity, worded for a study. Preview study opens the study in the Respondent Experience, in a new tab (Tamy, 2026-12-14); Rename study is there too, and one
 * Download responses holds what the platform splits into three zip choices: every response in its original file type plus a CSV of them all. Download responses does nothing yet (no
 * study is live, so none has responses); Copy respondent link copies the study's working respondent link. An option that can't be used is left out, not shown disabled (Tamy, 2026-12-04): Set study as completed shows once the study has at least one complete response (`canSetComplete`), and Delete study (which asks first) not for the last study. The last-updated line is not shown (Tamy, 2026-12-04): the Updated column has it. The menu is portaled, but React still bubbles its events to the row, so they stop at the menu.
 */
function StudyMoreMenu({
  study,
  canDelete,
  canComplete,
  onPreview,
  onCopyLink,
  onRename,
  onComplete,
  canSetDraft,
  onSetDraft,
  onPublish,
  onDuplicate,
  onDelete,
}: {
  study: ActivityListItem
  canDelete: boolean
  canComplete: boolean
  onPreview: () => void
  onCopyLink: () => void
  onRename: () => void
  onComplete: () => void
  canSetDraft: boolean
  onSetDraft: () => void
  onPublish: () => void
  onDuplicate: () => void
  onDelete: () => void
}) {
  const stop = (e: { stopPropagation: () => void }) => e.stopPropagation()
  // Closes when the mouse leaves the open menu (Tamy, 2026-12-04); a touch has no hover, so it closes the usual way (a choice, outside or Escape).
  const [open, setOpen] = useState(false)
  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <Tooltip>
        <TooltipTrigger asChild>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon-sm"
              className="hover:bg-linear-to-r hover:from-overlay-dark-5 hover:to-overlay-dark-5 pointer-coarse:[&_svg]:size-5"
              aria-label={`More for ${study.name}`}
              onClick={stop}
              onKeyDown={stop}
            >
              <DotsThreeVertical aria-hidden />
            </Button>
          </DropdownMenuTrigger>
        </TooltipTrigger>
        <TooltipContent>More</TooltipContent>
      </Tooltip>
      {/* It never runs off the screen: as tall as the room it has, scrolling past that (mobile, Tamy 2026-12-22; every width since it holds all the row's actions, 2026-12-24; the design system's menu doesn't cap its height). */}
      <DropdownMenuContent align="end" className="w-80 max-h-(--radix-dropdown-menu-content-available-height) overflow-y-auto" onClick={stop} onKeyDown={stop} onPointerLeave={(e) => e.pointerType === 'mouse' && setOpen(false)}>
        {/* Publish study, first, while the study is a Draft or a published study has a draft version (Tamy, 2026-12-14). Never disabled (Tamy, 2026-12-18): when something keeps the
            study from being published, choosing it shows an error notification saying what (App's `requestPublish`). */}
        {study.status === 'draft' && (
          <>
            <DropdownMenuItem icon={<CloudArrowUp aria-hidden />} onSelect={onPublish}>
              Publish study
            </DropdownMenuItem>
            <DropdownMenuSeparator />
          </>
        )}
        <DropdownMenuItem icon={<Eye aria-hidden />} onSelect={onPreview}>Preview study</DropdownMenuItem>
        <DropdownMenuItem icon={<LinkSimple aria-hidden />} onSelect={onCopyLink}>Copy respondent link</DropdownMenuItem>
        <DropdownMenuItem icon={<PencilSimple aria-hidden />} onSelect={onRename}>Rename study</DropdownMenuItem>
        <DropdownMenuItem icon={<Copy aria-hidden />} onSelect={() => void navigator.clipboard?.writeText(study.id).catch(() => {})}>Copy study ID</DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          icon={<DownloadSimple aria-hidden />}
          description="Every response in its original file type, with comments by task, and a CSV of all responses in a table"
        >
          Download responses
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem icon={<CopySimple aria-hidden />} onSelect={onDuplicate}>Duplicate study</DropdownMenuItem>
        {canComplete && (
          <DropdownMenuItem icon={<Check aria-hidden />} onSelect={onComplete}>
            Set as Complete
          </DropdownMenuItem>
        )}
        {/* A Complete study can go back to a Draft (Tamy, 2026-12-14). */}
        {canSetDraft && (
          <DropdownMenuItem icon={<PencilSimpleLine aria-hidden />} onSelect={onSetDraft}>
            Set as Draft
          </DropdownMenuItem>
        )}
        {canDelete && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={onDelete}>Delete study</DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** Asks before deleting a study (Tamy, 2026-12-04): it can't be undone. Outside the table, so its clicks never reach a row. */
function DeleteDialog({ study, onDelete, onCancel }: { study: { id: string; name: string } | null; onDelete: () => void; onCancel: () => void }) {
  return (
    <Dialog open={!!study} onOpenChange={(open) => !open && onCancel()}>
      <DialogContent closeLabel="Cancel">
        <DialogHeader>
          <DialogTitle>Delete study?</DialogTitle>
        </DialogHeader>
        <DialogBody>
          <DialogDescription>“{study?.name}” and everything in it will be deleted. This can’t be undone.</DialogDescription>
        </DialogBody>
        <DialogFooter>
          <Button variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
          <Button variant="destructive" onClick={onDelete}>
            <Trash aria-hidden />
            Delete study
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** A study name on one line, ending in "…" when it does not fit; hovering or focusing it shows the full name, only when it was cut. On touch, with no hover, it takes up to two lines. */
function TruncatedName({ name }: { name: string }) {
  const ref = useRef<HTMLSpanElement>(null)
  const [open, setOpen] = useState(false)
  const cut = () => !!ref.current && ref.current.scrollWidth > ref.current.clientWidth
  return (
    <Tooltip open={open} onOpenChange={(next) => setOpen(next && cut())}>
      <TooltipTrigger asChild>
        <span ref={ref} className="block truncate pointer-coarse:line-clamp-2 pointer-coarse:whitespace-normal">
          {name}
        </span>
      </TooltipTrigger>
      <TooltipContent>{name}</TooltipContent>
    </Tooltip>
  )
}
