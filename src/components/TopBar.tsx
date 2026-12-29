import { useEffect, useState } from 'react'
import {
  Button,
  Drawer,
  DrawerBody,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
  TabItem,
  TabNavigation,
  Tabs,
} from '@discuss-ds/ui'
import { CaretDown, Check, Eye, Plus, FolderOpen, PaperPlaneTilt, SidebarSimple, SlidersHorizontal, WarningCircle } from '@phosphor-icons/react'
import { timeAgo } from '../lib'
import { isPhone, useWindowWidth } from '../narrowPanels'
import type { ActivityListItem } from '../state/useActivity'
import { draftReasons, draftVersion, studyStatus } from '../studyStatus'
import { PhoneMenu } from './PhoneMenu'
import { StudyStatusTag } from './StudyStatusTag'
import { RESEARCH_METHOD_LABELS, type Activity } from '../types'

interface Props {
  activity: Activity
  /** Every activity (one per study type) the breadcrumb menu can switch to. */
  activities: ActivityListItem[]
  onSwitchActivity: (id: string) => void
  /** The "New activity" start screen is showing instead of an activity. */
  creating: boolean
  /** While creating: the Draft study the New study chat is listed as, once the researcher has sent a message (Tamy, 2026-12-04). */
  draftId?: string | null
  /** The project in the breadcrumb: the study's, or while creating, the one the new study goes into (Tamy, 2026-12-01). */
  projectName: string
  /** The outline (left) and the right column: whether each is showing, and how to hide or show it. */
  sideOpen: boolean
  onToggleSide: () => void
  rightOpen: boolean
  onToggleRight: () => void
  /** Phones: the study's details are showing, and how to open or close them (the settings button beside Preview; Tamy, 2026-12-29). */
  detailsOpen: boolean
  onToggleDetails: () => void
  /** Goes back (to the project the activity belongs to). */
  onBack?: () => void
  onExport: () => void
  onPreview: () => void
  /** Publishes the open study (Tamy, 2026-12-14): its Draft, or a published study's draft version. */
  onPublish: () => void
  /** The stage showing: Design builds the activity; Launch is an empty page (out of scope for this project). */
  stage: Stage
  onStageChange: (stage: Stage) => void
  /** The browser refused the last save: "Not saved" replaces "Edited …". */
  saveFailed?: boolean
}

export type Stage = 'design' | 'launch'

/** Why the study isn't saved and what to do, for the top bar's Not saved. */
export const SAVE_FAILED = 'This browser refused to store your last change (its storage may be full, or blocked in private browsing). Keep this tab open: closing or reloading it loses what wasn’t saved.'

/** The breadcrumb menu's id for the "New activity" start screen. */
export const NEW_ACTIVITY = 'new'

export function TopBar({ activity, activities, onSwitchActivity, creating, draftId, projectName, sideOpen, onToggleSide, rightOpen, onToggleRight, detailsOpen, onToggleDetails, onBack, onPreview, onPublish, stage, onStageChange, saveFailed }: Props) {
  const [, tick] = useState(0)
  const phone = isPhone(useWindowWidth())

  // Keep "Edited x min ago" fresh.
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 30000)
    return () => clearInterval(id)
  }, [])

  return (
    <header className="relative flex shrink-0 items-center gap-4 border-b border-border bg-surface pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] max-md:flex-wrap max-md:gap-x-2 max-md:gap-y-0 md:h-16">
      {/* 12px sides, so the left collapse button lines up with the rail's icons below it (both centred 32px from the edge; Tamy, 2026-11-25), or the phone's safe area when it is wider. */}
      {/* Desktop (lg): the left and right groups share the space equally (so the tabs stay in the middle) and can shrink: a long name is cut with … instead of running under the tabs.
          Tablet (md to lg): the study name gets the room, the tabs follow it and the actions are pushed right.
          Phone (below md): one row, the groups being `contents` so every control is an item of the header: the menu (PhoneMenu.tsx: the study, Design and Launch, Return to projects), study name (the whole name opens Switch study), status, study settings, Preview, Publish.
          Not saved takes a second row when it shows. */}
      <div className="flex min-w-0 items-center gap-4 max-md:contents lg:flex-1">
        {!creating && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button className="shrink-0 max-md:hidden" variant="ghost" size="icon" aria-label={sideOpen ? 'Hide outline' : 'Show outline'} aria-pressed={sideOpen} onClick={onToggleSide}>
                <SidebarSimple size={20} aria-hidden />
              </Button>
            </TooltipTrigger>
            <TooltipContent>{sideOpen ? 'Hide outline' : 'Show outline'}</TooltipContent>
          </Tooltip>
        )}
        {phone && (
          <PhoneMenu
            projectName={projectName}
            studyName={(!creating && activity.name) || 'Untitled study'}
            studyId={creating ? (draftId ?? NEW_ACTIVITY) : activity.id}
            activities={activities}
            onSwitch={onSwitchActivity}
            onNew={() => onSwitchActivity(NEW_ACTIVITY)}
            stage={creating ? undefined : stage}
            onStageChange={onStageChange}
            onBack={onBack}
          />
        )}
        <nav className="flex min-w-0 items-center gap-2 text-sm max-md:contents" aria-label="Breadcrumb">
          {/* "Back to project" shows as soon as the project name is hovered, with no delay (Tamy, 2026-11-23). */}
          <Tooltip delayDuration={0}>
            <TooltipTrigger asChild>
              {/* An open folder before the project name, outlined, and filled on hover and keyboard focus (Taryn and Tamy, 2026-11-20; Tamy 2026-11-23). */}
              {/* Below lg only the folder shows, as a 40px tap target; the name stays in the button's label. */}
              <button type="button" aria-label={`Back to project ${projectName}`} className="group inline-flex max-w-48 min-w-0 shrink items-center gap-1.5 rounded-sm text-muted-foreground transition-colors hover:text-foreground max-lg:size-10 max-lg:shrink-0 max-lg:justify-center max-md:hidden" onClick={onBack}>
                <FolderOpen size={16} aria-hidden className="shrink-0 group-hover:hidden group-focus-visible:hidden" />
                <FolderOpen size={16} weight="fill" aria-hidden className="hidden shrink-0 group-hover:block group-focus-visible:block" />
                <span className="hidden truncate lg:inline">{projectName}</span>
              </button>
            </TooltipTrigger>
            <TooltipContent>Back to project</TooltipContent>
          </Tooltip>
          <span className="hidden shrink-0 text-muted-foreground lg:inline">/</span>
          {/* The name and the switch-study caret. From md up this wrapper is `contents` and `order` keeps the status between them; on a phone it is one item, all of it
              the button that opens Switch study (StudySwitcher). */}
          <span className="relative flex min-w-0 items-center gap-1 md:contents max-md:order-3 max-md:max-w-max max-md:flex-1 max-md:basis-0 max-md:h-14">
            {/* A study being set up is untitled until it is built and named (Tamy, 2026-12-04). */}
            <span className="min-w-0 truncate font-semibold text-foreground md:order-1" title={creating ? undefined : activity.name}>{(!creating && activity.name) || 'Untitled study'}</span>
            {phone ? <StudySwitcher activities={activities} value={creating ? (draftId ?? NEW_ACTIVITY) : activity.id} onSwitch={onSwitchActivity} /> : (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button className="shrink-0 md:order-3" variant="ghost" size="icon-sm" aria-label="Switch study">
                  <CaretDown size={16} aria-hidden />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start">
                <DropdownMenuRadioGroup value={creating ? (draftId ?? NEW_ACTIVITY) : activity.id} onValueChange={onSwitchActivity}>
                  {activities.map((a) => (
                    <DropdownMenuRadioItem key={a.id} value={a.id}>
                      <span className="flex flex-col">
                        <span>{a.name || 'Untitled study'}</span>
                        <span className="text-ui-caption text-secondary-muted-foreground">{RESEARCH_METHOD_LABELS[a.method]}</span>
                      </span>
                    </DropdownMenuRadioItem>
                  ))}
                  <DropdownMenuRadioItem value={NEW_ACTIVITY}>New study</DropdownMenuRadioItem>
                </DropdownMenuRadioGroup>
              </DropdownMenuContent>
            </DropdownMenu>
            )}
          </span>
          {/* The study's status, between its name and the switch-study button (Tamy, 2026-12-14), as in the Overview's Status column. On a phone it sits right beside the caret (Tamy, 2026-12-29), and under 360px it gives the name its room. */}
          {!creating && (
            <span className="shrink-0 md:order-2 max-md:order-3 max-[359px]:hidden">
              <StudyStatusTag study={{ status: studyStatus(activity), draftReasons: draftReasons(activity) }} />
            </span>
          )}
        </nav>
      </div>

      {/* Phone: ends row 1 when Not saved needs a second one. */}
      {!creating && saveFailed && <div aria-hidden className="hidden max-md:order-7 max-md:block max-md:basis-full" />}

      {!creating && (
        // Design is where the activity is built, and where every blocker is shown; Launch is out of scope here, so its page is blank.
        <Tabs value={stage} onValueChange={(v) => onStageChange(v as Stage)} className="shrink-0 self-stretch max-md:hidden">
          <TabNavigation variant="underline" aria-label="Study stages" className="h-16">
            <TabItem value="design">Design</TabItem>
            <TabItem value="launch">Launch</TabItem>
          </TabNavigation>
        </Tabs>
      )}

      {!creating && (
        <div className="flex min-w-0 items-center justify-end gap-3 max-md:contents md:max-lg:ml-auto md:max-lg:shrink-0 lg:flex-1">
          {/* Only when there is room beside the tabs (desktop); below lg Preview and Publish are icons too, so the study name keeps the room. */}
          {/* A refused save shows at every width, and is announced (auto-save handoff, 2026-12-08: it was silent, and the edit was gone after a reload). */}
          {saveFailed ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <button type="button" role="alert" className="mr-2 flex max-md:order-10 max-md:mr-0 max-md:pb-3 max-md:pl-2 items-center gap-1 whitespace-nowrap rounded-sm text-sm font-medium text-destructive-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
                  <WarningCircle size={16} weight="fill" aria-hidden />
                  Not saved
                  <span className="sr-only">: {SAVE_FAILED}</span>
                </button>
              </TooltipTrigger>
              <TooltipContent className="max-w-xs">{SAVE_FAILED}</TooltipContent>
            </Tooltip>
          ) : (
            stage !== 'launch' && <span className="mr-2 hidden whitespace-nowrap text-sm text-secondary-muted-foreground lg:inline">Edited {timeAgo(activity.updatedAt)}</span>
          )}
          {/* Export is hidden in the first release (the onExport prop stays wired). */}
          {/* The Launch tab has its own actions on the page (2026-11-20), so the bar shows Preview on Design only. */}
          {/* Preview is outline and Publish, on its right, the primary action (Tamy, 2026-12-14). */}
          {phone && stage !== 'launch' && (
            <Button className="order-4 ml-auto size-10 px-0 aria-pressed:bg-accent-soft" variant="outline" aria-label="Study settings" aria-pressed={detailsOpen} onClick={onToggleDetails}>
              <SlidersHorizontal size={16} aria-hidden />
            </Button>
          )}
          {stage !== 'launch' && (
            <Button className="max-md:order-4 max-md:size-10 max-md:px-0" variant="outline" aria-label="Preview" onClick={onPreview}>
              <Eye size={16} /> <span className="hidden lg:inline">Preview</span>
            </Button>
          )}
          {stage !== 'launch' && <PublishButton className="max-md:order-5 max-md:size-10 max-md:px-0" activity={activity} onPublish={onPublish} />}
          <Tooltip>
            <TooltipTrigger asChild>
              <Button className="max-md:hidden" variant="ghost" size="icon" aria-label={rightOpen ? 'Hide side panel' : 'Show side panel'} aria-pressed={rightOpen} onClick={onToggleRight}>
                <SidebarSimple size={20} mirrored aria-hidden />
              </Button>
            </TooltipTrigger>
            <TooltipContent>{rightOpen ? 'Hide side panel' : 'Show side panel'}</TooltipContent>
          </Tooltip>
        </div>
      )}

    </header>
  )
}

/** Switch study on a phone: the studies in a drawer from the bottom, with rows a thumb can hit, instead of a small menu (Tamy, 2026-12-29). */
function StudySwitcher({ activities, value, onSwitch }: { activities: ActivityListItem[]; value: string; onSwitch: (id: string) => void }) {
  const [open, setOpen] = useState(false)
  const pick = (id: string) => {
    setOpen(false)
    if (id !== value) onSwitch(id)
  }
  return (
    <Drawer open={open} onOpenChange={setOpen}>
      <DrawerTrigger asChild>
        {/* Its ::after covers the name too (on touch it replaces the design system's 44px square, which would cover only the middle). */}
        <Button className="static shrink-0 after:absolute after:inset-0 pointer-coarse:after:inset-0 pointer-coarse:after:size-auto pointer-coarse:after:translate-0" variant="ghost" size="icon-sm" aria-label="Switch study">
          <CaretDown size={16} aria-hidden />
        </Button>
      </DrawerTrigger>
      <DrawerContent aria-describedby={undefined}>
        <DrawerHeader>
          <DrawerTitle>Switch study</DrawerTitle>
        </DrawerHeader>
        <DrawerBody className="gap-1 px-2 pb-[max(1rem,env(safe-area-inset-bottom))]">
          {activities.map((a) => (
            <Button key={a.id} variant="ghost" className="h-auto min-h-14 w-full shrink-0 justify-between gap-3 px-3 py-2 text-left whitespace-normal" aria-current={a.id === value ? 'true' : undefined} onClick={() => pick(a.id)}>
              <span className="flex min-w-0 flex-col">
                <span className="text-body-base text-surface-foreground">{a.name || 'Untitled study'}</span>
                <span className="text-ui-caption text-secondary-muted-foreground">{RESEARCH_METHOD_LABELS[a.method]}</span>
              </span>
              {a.id === value && <Check size={20} aria-hidden className="shrink-0" />}
            </Button>
          ))}
          <Button variant="outline" className="mx-2 mt-2 h-12 shrink-0" onClick={() => pick(NEW_ACTIVITY)}>
            <Plus size={16} aria-hidden /> New study
          </Button>
        </DrawerBody>
      </DrawerContent>
    </Drawer>
  )
}

/**
 * The top bar's Publish (Tamy, 2026-12-14). It publishes a Draft, or a published study's draft version (`draftVersion`). It is never disabled (Tamy, 2026-12-18): when the study
 * can't be published, clicking it shows an error notification saying why (`publishBlocked`, in App), so its tooltip only says what publishing does.
 */
export function PublishButton({ activity, onPublish, className }: { activity: Activity; onPublish: () => void; className?: string }) {
  const next = draftVersion(activity)
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button className={className} aria-label="Publish" onClick={onPublish}>
          <PaperPlaneTilt size={16} aria-hidden /> <span className="hidden lg:inline">Publish</span>
        </Button>
      </TooltipTrigger>
      <TooltipContent className="max-w-64">{next !== null ? `Publish version ${next}: respondents get your changes from now on.` : 'Publish the study so respondents can take it.'}</TooltipContent>
    </Tooltip>
  )
}
