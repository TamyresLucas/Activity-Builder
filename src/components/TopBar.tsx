import { useEffect, useState, type ReactNode } from 'react'
import {
  Button,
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
import { CaretDown, Eye, FolderOpen, PaperPlaneTilt, WarningCircle } from '@phosphor-icons/react'
import { timeAgo } from '../lib'
import { isPhone, isTablet, useWindowWidth } from '../narrowPanels'
import type { ActivityListItem } from '../state/useActivity'
import { draftReasons, draftVersion, studyStatus } from '../studyStatus'
import { StudyStatsRow } from './ActivitySummary'
import { PanelToggle } from './PanelToggle'
import { PhoneMenu, type SettingsNav } from './PhoneMenu'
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
  /** Phones and tablets: the study's settings, a view of the menu (Tamy, 2026-12-29). */
  settings: (nav: SettingsNav) => ReactNode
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

export function TopBar({ activity, activities, onSwitchActivity, creating, draftId, projectName, sideOpen, onToggleSide, rightOpen, onToggleRight, settings, onBack, onPreview, onPublish, stage, onStageChange, saveFailed }: Props) {
  const [, tick] = useState(0)
  const windowWidth = useWindowWidth()
  const phone = isPhone(windowWidth)
  /** Tablets have no panel buttons, so the study's name gets the room (Tamy, 2026-12-30). */
  const tablet = isTablet(windowWidth)

  // Keep "Edited x min ago" fresh.
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 30000)
    return () => clearInterval(id)
  }, [])

  return (
    <header className="relative flex shrink-0 items-center gap-4 border-b border-border bg-surface pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] max-md:flex-wrap max-md:gap-x-2 max-md:gap-y-0 md:h-16">
      {/* 12px sides, so the left collapse button lines up with the rail's icons below it (both centred 32px from the edge; Tamy, 2026-11-25), or the phone's safe area when it is wider. */}
      {/* From md up, the left and right groups share the space equally, so Design and Launch are always in the middle of the bar (Tamy, 2026-12-30; below lg they followed the name), and can shrink: a long name is cut with … instead of running under the tabs.
          Phone (below md): one row, the groups being `contents` so every control is an item of the header: the menu (PhoneMenu.tsx: the study, Design, Settings and Launch, Return to projects), study name (plain text: there is no study switcher on a phone; Tamy, 2026-12-29), status, Preview, Publish.
          Not saved takes a second row when it shows. */}
      <div className="flex min-w-0 items-center gap-4 max-md:contents md:flex-1">
        {!creating && !tablet && <PanelToggle side="left" open={sideOpen} onToggle={onToggleSide} className="shrink-0 max-md:hidden" />}
        {/* Tablets have the phone's menu too, in place of the back arrow (Tamy, 2026-12-30); Design and Launch stay in the bar there. */}
        {(phone || tablet) && (
          <PhoneMenu
            studyName={(!creating && activity.name) || 'Untitled study'}
            stage={creating ? undefined : stage}
            stats={creating ? undefined : <StudyStatsRow activity={activity} />}
            onStageChange={onStageChange}
            settings={creating ? undefined : settings}
            onBack={onBack}
          />
        )}
        <nav className="flex min-w-0 items-center gap-2 text-sm max-md:contents" aria-label="Breadcrumb">
          {/* "Back to project" shows as soon as the project name is hovered, with no delay (Tamy, 2026-11-23). */}
          <Tooltip delayDuration={0}>
            <TooltipTrigger asChild>
              {/* An open folder before the project name, outlined, and filled on hover and keyboard focus (Taryn and Tamy, 2026-11-20; Tamy 2026-11-23). */}
              {/* Below lg the menu has Return to projects instead (Tamy, 2026-12-30). */}
              <button type="button" aria-label={`Back to project ${projectName}`} className="group inline-flex max-w-48 min-w-0 shrink items-center gap-1.5 rounded-sm text-muted-foreground transition-colors hover:text-foreground max-lg:hidden" onClick={onBack}>
                <FolderOpen size={16} aria-hidden className="shrink-0 group-hover:hidden group-focus-visible:hidden" />
                <FolderOpen size={16} weight="fill" aria-hidden className="hidden shrink-0 group-hover:block group-focus-visible:block" />
                <span className="truncate">{projectName}</span>
              </button>
            </TooltipTrigger>
            <TooltipContent>Back to project</TooltipContent>
          </Tooltip>
          <span className="hidden shrink-0 text-muted-foreground lg:inline">/</span>
          {/* The name and the switch-study caret. From md up this wrapper is `contents` and `order` keeps the status between them; on a phone it is the name alone. */}
          <span className="relative flex min-w-0 items-center gap-1 md:contents max-md:order-3 max-md:max-w-max max-md:flex-1 max-md:basis-0 max-md:h-14">
            {/* A study being set up is untitled until it is built and named (Tamy, 2026-12-04). */}
            <span className="flex min-w-0 flex-col md:order-1">
              <span className="truncate font-semibold text-foreground" title={creating ? undefined : activity.name}>{(!creating && activity.name) || 'Untitled study'}</span>
              {/* Tablets and phones: the last autosave under the name (Tamy, 2026-12-31), in place of "Edited …" on the right, which a phone didn't have. */}
              {(phone || tablet) && !creating && !saveFailed && (
                <time dateTime={activity.updatedAt} title={new Date(activity.updatedAt).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })} className="truncate text-ui-caption font-normal text-secondary-muted-foreground">
                  Saved {timeAgo(activity.updatedAt)}
                </time>
              )}
            </span>
            {!phone && (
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
          {/* The study's status, between its name and the switch-study button (Tamy, 2026-12-14), as in the Overview's Status column. On a phone it sits right beside the name (Tamy, 2026-12-29), and under 360px it gives the name its room. */}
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
        <div className="flex min-w-0 items-center justify-end gap-3 max-md:contents md:flex-1 lg:max-xl:gap-2">
          {/* The edited time is here on desktop; below lg it is under the study's name (Tamy, 2026-12-31), and Preview and Publish are icons, so the study name keeps the room. */}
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
            stage !== 'launch' && <span className="mr-2 hidden min-w-0 truncate text-sm max-xl:mr-0 lg:max-xl:-ml-1 text-secondary-muted-foreground lg:inline">Edited {timeAgo(activity.updatedAt)}</span>
          )}
          {/* Export is hidden in the first release (the onExport prop stays wired). */}
          {/* Preview is on Design only (the Launch page has none either; Tamy, 2026-12-30). */}
          {/* Preview is outline and Publish, on its right, the primary action (Tamy, 2026-12-14). */}
          {stage !== 'launch' && (
            <Button className="max-md:order-4 max-md:ml-auto max-lg:size-10 max-lg:px-0" variant="outline" aria-label="Preview" onClick={onPreview}>
              <Eye size={16} /> <span className="hidden lg:inline">Preview</span>
            </Button>
          )}
          {stage !== 'launch' && <PublishButton className="max-md:order-5 max-lg:size-10 max-lg:px-0" activity={activity} onPublish={onPublish} />}
          {!tablet && <PanelToggle side="right" open={rightOpen} onToggle={onToggleRight} className="max-md:hidden" />}
        </div>
      )}

    </header>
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
