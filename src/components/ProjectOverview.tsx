import { useRef, useState, type ReactNode } from 'react'
import {
  Avatar,
  Button,
  NavRail,
  NavRailItem,
  OrgMonogram,
  Progress,
  ProjectSidebar,
  RadioGroup,
  RadioGroupFieldItem,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SidebarNavItem,
  Table,
  Tag,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TabItem,
  TabNavigation,
  Tabs,
  ToastInline,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
  VideoPlayer,
} from '@discuss-ds/ui'
import {
  ArrowSquareOut,
  Book,
  Brain,
  CalendarBlank,
  CaretDown,
  CaretRight,
  Certificate,
  ChartBar,
  ChartDonut,
  ClipboardText,
  DotsThreeVertical,
  DownloadSimple,
  EnvelopeSimple,
  Eye,
  FolderOpen,
  Globe,
  GearSix,
  House,
  Images,
  Lightbulb,
  LinkSimple,
  Monitor,
  Newspaper,
  PencilSimple,
  SidebarSimple,
  SmileyMeh,
  Sliders,
  Tag as TagIcon,
  UploadSimple,
  UserCircle,
  Users,
  VideoCamera,
} from '@phosphor-icons/react'
import avatarUrl from '../assets/avatar.png'
import { SlidePanel } from './SlidePanel'
import type { ActivityListItem } from '../state/useActivity'

/** The Mode column's words for each data collection mode (live interviews are not listed here). */
const MODE_LABELS: Record<ActivityListItem['method'], string> = { 'ai-interview': 'AI Interview', 'self-paced': 'Self-paced', 'live-interview': 'Live Interview' }

/** The project every sample AI interview belongs to; the overview is this project's page. */
export const OVERVIEW_PROJECT = 'Meal kit retention'

interface Props {
  /** The AI interviews listed under Asynchronous Studies (the project's, newest first, are picked here). */
  activities: ActivityListItem[]
  /** New AI Interview: the only working button, opens "What do you want to create?". */
  onNewInterview: () => void
  /** Edit on a row opens that interview in the builder. */
  onEdit: (id: string) => void
}

/**
 * The project's Overview page, the prototype's first screen (Tamy, 2026-11-26): today's platform Overview rebuilt from the design system, with the
 * global rail and the project sidebar (Figma 848:223 and 848:263) holding the platform's menu names in its order. Only New AI Interview and Edit work.
 */
export function ProjectOverview({ activities, onNewInterview, onEdit }: Props) {
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const interviews = activities
    // Asynchronous: every AI interview (and self-paced study) of the project; a live interview is listed under Upcoming Live Interviews, not here.
    .filter((a) => a.projectName === OVERVIEW_PROJECT && a.method !== 'live-interview')
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  return (
    <div className="flex min-h-0 flex-1">
      <NavRail
        aria-label="Organization"
        hierarchy="primary"
        className="bg-surface"
        header={<OrgMonogram aria-label="Discuss">D</OrgMonogram>}
        footer={
          <>
            {/* The account, under a divider (Figma "Account"). */}
            <div className="flex w-full justify-center border-t border-border pt-3">
              <Avatar src={avatarUrl} name="Your account" />
            </div>
          </>
        }
      >
        {/* Selected, so the open folder (Figma 848:223). */}
        <NavRailItem icon={<FolderOpen weight="fill" />} label="Projects" selected />
        <NavRailItem icon={<UserCircle />} label="Personas" />
        <NavRailItem icon={<Brain />} label="Intelligence" />
        <NavRailItem icon={<ChartDonut />} label="Segments" />
        <NavRailItem icon={<GearSix />} label="Admin" />
      </NavRail>
      {/* Slides in and out like the builder's panels (`SlidePanel`, Tamy 2026-11-26); hidden below md, where the page has no room for it. */}
      <div className="hidden md:flex">
      <SlidePanel open={sidebarOpen} side="left" width="240px">
      <ProjectSidebar
        aria-label="Project"
        project={OVERVIEW_PROJECT}
        label="Project"
        action={
          <Button variant="ghost" size="icon-sm" aria-label="Collapse sidebar" onClick={() => setSidebarOpen(false)}>
            <SidebarSimple aria-hidden />
          </Button>
        }
      >
        <SidebarNavItem icon={<House weight="fill" />} label="Overview" selected />
        <SidebarNavItem icon={<CalendarBlank />} label="Calendar" />
        <SidebarNavItem icon={<Users />} label="Respondents" expandable />
        <SidebarNavItem icon={<ClipboardText />} label="Interview Prep" expandable />
        <SidebarNavItem icon={<Lightbulb />} label="Insights" expandable />
        <SidebarNavItem icon={<Sliders />} label="Settings" />
      </ProjectSidebar>
      </SlidePanel>
      </div>

      <main className="no-scrollbar relative min-w-0 flex-1 overflow-y-auto" aria-label="Overview">
        {/* A collapsed sidebar leaves no strip: its expand button floats at the page's top corner (as the builder's panels do). */}
        {!sidebarOpen && (
          <Button variant="ghost" size="icon-sm" aria-label="Expand sidebar" onClick={() => setSidebarOpen(true)} className="absolute top-4 left-2 hidden md:inline-flex">
            <SidebarSimple aria-hidden />
          </Button>
        )}
        <div className="mx-auto grid w-full max-w-7xl gap-6 px-4 py-8 sm:px-6 lg:grid-cols-3">
          <h1 className="text-heading-h1 text-surface-foreground lg:col-span-3">Overview</h1>
          <div className="flex min-w-0 flex-col gap-6 lg:col-span-2">
            <Card title="Personal Meeting Room" actions={<><Button variant="outline"><LinkSimple aria-hidden /> Copy Link</Button><Button variant="outline">Join Room</Button></>}>
              <p className="text-body-small text-secondary-muted-foreground">The personal meeting room is always available to you via this customizable link.</p>
              <div className="flex flex-col gap-2">
                <p className="text-ui-label text-surface-foreground">Select Translator Type <span className="text-body-small text-secondary-muted-foreground">(applies to future sessions)</span></p>
                <RadioGroup defaultValue="none" className="flex flex-row flex-wrap gap-x-6 gap-y-2" aria-label="Translator type">
                  <RadioGroupFieldItem value="none" label="No Translator" />
                  <RadioGroupFieldItem value="simultaneous" label="Test Simultaneous Translator" />
                  <RadioGroupFieldItem value="consecutive" label="Test Consecutive Translator" />
                </RadioGroup>
              </div>
            </Card>

            <Card
              title="Asynchronous Studies"
              actions={
                <>
                  <Button onClick={onNewInterview}>New AI Interview</Button>
                  <Button>New Self-Paced Study <CaretDown aria-hidden /></Button>
                </>
              }
            >
              {/* The table always fits the card, with no sideways scroll (Tamy, 2026-11-27): the name takes the room the fixed-width columns leave and ends in "…", and the columns
                  that matter least step out as the card narrows (Incomplete and Complete under 56rem, Recent and End Date under 40rem), by the card's width, not the screen's. */}
              <div className="@container">
                <Table className="table-fixed [&_td]:h-14 [&_td]:px-3 [&_td]:py-0 [&_th]:h-14 [&_th]:whitespace-nowrap [&_th]:px-3 [&_th]:py-0">
                  <TableHeader>
                    <TableRow>
                      <TableHead>Study Name</TableHead>
                      <TableHead className="w-32">Mode</TableHead>
                      <TableHead className={`w-28 ${WIDE}`}>Recent</TableHead>
                      <TableHead className={`w-28 ${WIDE}`}>End Date</TableHead>
                      <TableHead className={`w-24 ${WIDEST}`}>Incomplete</TableHead>
                      <TableHead className={`w-24 ${WIDEST}`}>Complete</TableHead>
                      <TableHead className="w-30"><span className="sr-only">Actions</span></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {interviews.map((a) => (
                      <TableRow key={a.id}>
                        {/* The name stays on one line and ends in "…" when it does not fit, with the full name on hover (Tamy, 2026-11-27). */}
                        <TableCell className="text-surface-foreground">
                          <TruncatedName name={a.name} />
                        </TableCell>
                        <TableCell><Tag className="whitespace-nowrap">{MODE_LABELS[a.method]}</Tag></TableCell>
                        <TableCell className={`whitespace-nowrap text-secondary-muted-foreground ${WIDE}`}>{shortDate(a.updatedAt)}</TableCell>
                        <TableCell className={`whitespace-nowrap italic text-secondary-muted-foreground ${WIDE}`}>Open Ended</TableCell>
                        <TableCell className={WIDEST}>0</TableCell>
                        <TableCell className={WIDEST}>0</TableCell>
                        <TableCell>
                          {/* The row turns accent-soft on hover too, so its buttons add the 5% dark overlay to stand out from it (Tamy, 2026-11-26).
                              They show only while the row is hovered, or one of them has keyboard focus (Tamy, 2026-11-26). */}
                          <div className="flex items-center justify-end opacity-0 transition-opacity group-hover/row:opacity-100 focus-within:opacity-100">
                            <Button variant="ghost" size="icon-sm" className="hover:bg-linear-to-r hover:from-overlay-dark-5 hover:to-overlay-dark-5" aria-label={`View ${a.name}`}><Eye aria-hidden /></Button>
                            <Button variant="ghost" size="icon-sm" className="hover:bg-linear-to-r hover:from-overlay-dark-5 hover:to-overlay-dark-5" onClick={() => onEdit(a.id)} aria-label={`Edit ${a.name}`}><PencilSimple aria-hidden /></Button>
                            <Button variant="ghost" size="icon-sm" className="hover:bg-linear-to-r hover:from-overlay-dark-5 hover:to-overlay-dark-5" aria-label={`More for ${a.name}`}><DotsThreeVertical aria-hidden /></Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                    {interviews.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={7} className="text-secondary-muted-foreground">No studies yet.</TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </div>
            </Card>

            <Card
              title="Upcoming Live Interviews"
              beside={
                <Tabs defaultValue="all">
                  <TabNavigation aria-label="Whose interviews">
                    <TabItem value="all">All</TabItem>
                    <TabItem value="mine">Mine</TabItem>
                  </TabNavigation>
                </Tabs>
              }
              actions={<><Button variant="outline"><EnvelopeSimple aria-hidden /> Invites <CaretDown aria-hidden /></Button><Button><CalendarBlank aria-hidden /> Schedule Interview</Button></>}>
              <div className="flex items-center gap-3">
                <span className="text-ui-label text-surface-foreground">Timezone:</span>
                <Select defaultValue="toronto">
                  <SelectTrigger className="w-64" aria-label="Timezone"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="toronto">America/Toronto</SelectItem>
                    <SelectItem value="sao-paulo">America/Sao_Paulo</SelectItem>
                    <SelectItem value="london">Europe/London</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <p className="max-w-150 text-body-small text-surface-foreground">
                Conduct live, moderated interviews to ask all of your qualitative research questions in a meeting room built just for researchers like you.{' '}
                <Button variant="link" size="sm" className="h-auto p-0">Learn how to get started</Button>
              </p>
              <Row label="12 Past Interviews" trailing={<CaretDown aria-hidden />} />
            </Card>

            <Card title="Upload Off-Platform Research" actions={<Button variant="outline"><UploadSimple aria-hidden /> Upload Recordings</Button>}>
              <ToastInline variant="neutral" className="min-h-11.5" actions={<Button variant="ghost" size="sm" className="hover:bg-transparent hover:text-accent-foreground">Learn more</Button>}>1788.8 GB or 2834 files left</ToastInline>
              <div className="flex flex-col gap-1 text-body-small text-surface-foreground">
                <p>Uncover insights from your previously recorded research</p>
                <p>10 GB max per file. <Button variant="link" size="sm" className="h-auto p-0">View supported formats.</Button></p>
                <Button variant="link" size="sm" className="h-auto self-start p-0">Learn how to get started.</Button>
              </div>
              <div className="flex items-center justify-between border-t border-border pt-4">
                <span className="flex items-center gap-2 text-ui-label text-surface-foreground"><VideoCamera aria-hidden /> 5 uploaded recordings in this project</span>
                <Button variant="outline">Watch Recordings</Button>
              </div>
            </Card>

            <Card title="Documents">
              <ul className="flex flex-col">
                {[['Stimuli', 'Empty'], ['Consent Forms', '1 file(s)'], ['Custom Vocabulary Lists', 'Empty'], ['Reports', 'Empty'], ['Other documents', 'Empty']].map(([name, count]) => (
                  <li key={name}><Row label={name} value={count} trailing={<CaretRight aria-hidden />} /></li>
                ))}
              </ul>
            </Card>
          </div>

          <div className="flex min-w-0 flex-col gap-6">
            <Card title="Project Members (11)">
              <Button variant="outline" className="self-start"><Users aria-hidden /> Manage Members</Button>
            </Card>

            <Card title="Services" actions={<Button variant="outline"><ArrowSquareOut aria-hidden /> Request Services</Button>}>
              <p className="text-body-small text-surface-foreground">No services have been requested for this project yet. Our experts can help you with recruitment, scheduling, document creation and more.</p>
              <ToastInline variant="neutral" className="min-h-11.5">Your subscription includes some services!</ToastInline>
            </Card>

            <Card title="Insights" actions={<Button variant="outline">Explore Insights</Button>}>
              {/* Positive in the success tokens (the fill), Neutral in the warning tokens (the rest of the track); the design system's Progress has no tone prop. */}
              <Progress
                value={33}
                label="Clips Sentiment"
                detailsStart={<span className="text-success-foreground">33% Positive</span>}
                detailsEnd={<span className="text-warning-foreground">67% Neutral</span>}
                className="[&_[role=progressbar]]:bg-warning [&_[role=progressbar]>div]:bg-success"
              />
              <div className="flex flex-col gap-2 border-t border-border pt-4">
                <p className="text-ui-label text-surface-foreground">Latest Insight</p>
                <VideoPlayer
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
              <ul className="flex flex-col gap-1">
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
                  <li key={name} className="flex items-center justify-between gap-4">
                    <span className="flex items-center gap-2 text-surface-foreground [&>svg]:size-5 [&>svg]:shrink-0">
                      {icon}
                      <Button variant="link" size="sm" className="px-0">{name}</Button>
                    </span>
                    <span className="text-body-xs italic text-secondary-muted-foreground">{status}</span>
                  </li>
                ))}
              </ul>
            </Card>

            <Card title="Quick Downloads">
              <p className="text-body-small text-surface-foreground">One-click to download all the transcripts or recordings from your studies and interviews in this project.</p>
              <div className="grid grid-cols-2 gap-3">
                <Button variant="outline"><DownloadSimple aria-hidden /> All Transcripts</Button>
                <Button variant="outline"><DownloadSimple aria-hidden /> All Recordings</Button>
              </div>
            </Card>
          </div>
        </div>
      </main>
    </div>
  )
}

/** One section of the page: a surface card with a title (no icon: Tamy, 2026-11-26), optional actions at the right, then its content. */
function Card({ title, beside, actions, children }: { title: string; beside?: ReactNode; actions?: ReactNode; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-5" aria-label={title}>
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-3">
        {/* With something beside the title (Upcoming Live Interviews' All / Mine, the right panel's tab style), it sits right after it. */}
        <div className={beside ? 'mr-auto flex items-center gap-4' : 'contents'}>
          <h2 className="text-heading-h4 text-surface-foreground">{title}</h2>
          {beside}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {children}
    </section>
  )
}

/** A list row with a label, an optional value in the middle and a trailing icon (Documents, Past Interviews). */
function Row({ label, value, trailing }: { label: string; value?: string; trailing: ReactNode }) {
  return (
    <div className="flex items-center gap-4 border-b border-border py-3 text-body-small text-surface-foreground [&>svg]:size-4">
      <span className="flex-1">{label}</span>
      {value && <span className="w-1/3 text-secondary-muted-foreground">{value}</span>}
      {trailing}
    </div>
  )
}

function shortDate(iso: string): string {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

/** Studies table columns shown only on a card at least this wide (container queries on the table's wrapper). */
const WIDE = 'hidden @min-[40rem]:table-cell'
const WIDEST = 'hidden @min-[56rem]:table-cell'

/** A study name on one line, ending in "…" when it does not fit; hovering or focusing it shows the full name, only when it was cut. */
function TruncatedName({ name }: { name: string }) {
  const ref = useRef<HTMLSpanElement>(null)
  const [open, setOpen] = useState(false)
  const cut = () => !!ref.current && ref.current.scrollWidth > ref.current.clientWidth
  return (
    <Tooltip open={open} onOpenChange={(next) => setOpen(next && cut())}>
      <TooltipTrigger asChild>
        <span ref={ref} className="block truncate">
          {name}
        </span>
      </TooltipTrigger>
      <TooltipContent>{name}</TooltipContent>
    </Tooltip>
  )
}
