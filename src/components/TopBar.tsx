import { useEffect, useState } from 'react'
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
import { CaretDown, Eye, FolderOpen, PaperPlaneTilt, SidebarSimple, WarningCircle } from '@phosphor-icons/react'
import { timeAgo } from '../lib'
import type { ActivityListItem } from '../state/useActivity'
import { canPublish, draftReasons, draftVersion, studyStatus } from '../studyStatus'
import { StudyStatusTag } from './StudyStatusTag'
import { RESEARCH_METHOD_LABELS, type Activity } from '../types'

interface Props {
  activity: Activity
  /** Every activity (one per research method) the breadcrumb menu can switch to. */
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

export function TopBar({ activity, activities, onSwitchActivity, creating, draftId, projectName, sideOpen, onToggleSide, rightOpen, onToggleRight, onBack, onPreview, onPublish, stage, onStageChange, saveFailed }: Props) {
  const [, tick] = useState(0)

  // Keep "Edited x min ago" fresh.
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 30000)
    return () => clearInterval(id)
  }, [])

  return (
    <header className="relative flex h-16 shrink-0 items-center gap-4 border-b border-border bg-surface px-3">
      {/* 12px sides, so the left collapse button lines up with the rail's icons below it (both centred 32px from the edge; Tamy, 2026-11-25). */}
      {/* The left and right groups share the space equally (so the tabs stay in the middle) and can shrink: a long name is cut with … instead of running under the tabs. */}
      <div className="flex min-w-0 flex-1 items-center gap-4">
        {!creating && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button className="shrink-0" variant="ghost" size="icon" aria-label={sideOpen ? 'Hide outline' : 'Show outline'} aria-pressed={sideOpen} onClick={onToggleSide}>
                <SidebarSimple size={20} aria-hidden />
              </Button>
            </TooltipTrigger>
            <TooltipContent>{sideOpen ? 'Hide outline' : 'Show outline'}</TooltipContent>
          </Tooltip>
        )}
        <nav className="flex min-w-0 items-center gap-2 text-sm" aria-label="Breadcrumb">
          {/* "Back to project" shows as soon as the project name is hovered, with no delay (Tamy, 2026-11-23). */}
          <Tooltip delayDuration={0}>
            <TooltipTrigger asChild>
              {/* An open folder before the project name, outlined, and filled on hover and keyboard focus (Taryn and Tamy, 2026-11-20; Tamy 2026-11-23). */}
              <button type="button" className="group inline-flex max-w-48 min-w-0 shrink items-center gap-1.5 rounded-sm text-muted-foreground transition-colors hover:text-foreground" onClick={onBack}>
                <FolderOpen size={16} aria-hidden className="shrink-0 group-hover:hidden group-focus-visible:hidden" />
                <FolderOpen size={16} weight="fill" aria-hidden className="hidden shrink-0 group-hover:block group-focus-visible:block" />
                <span className="truncate">{projectName}</span>
              </button>
            </TooltipTrigger>
            <TooltipContent>Back to project</TooltipContent>
          </Tooltip>
          <span className="shrink-0 text-muted-foreground">/</span>
          {/* A study being set up is untitled until it is built and named (Tamy, 2026-12-04). */}
          <span className="min-w-0 truncate font-semibold text-foreground" title={creating ? undefined : activity.name}>{(!creating && activity.name) || 'Untitled study'}</span>
          {/* The study's status, between its name and the switch-study button (Tamy, 2026-12-14), as in the Overview's Status column. */}
          {!creating && (
            <span className="shrink-0">
              <StudyStatusTag study={{ status: studyStatus(activity), draftReasons: draftReasons(activity) }} />
            </span>
          )}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button className="shrink-0" variant="ghost" size="icon-sm" aria-label="Switch study">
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
        </nav>
      </div>

      {!creating && (
        // Design is where the activity is built, and where every blocker is shown; Launch is out of scope here, so its page is blank.
        <Tabs value={stage} onValueChange={(v) => onStageChange(v as Stage)} className="shrink-0 self-stretch">
          <TabNavigation variant="underline" aria-label="Study stages" className="h-16">
            <TabItem value="design">Design</TabItem>
            <TabItem value="launch">Launch</TabItem>
          </TabNavigation>
        </Tabs>
      )}

      {!creating && (
        <div className="flex min-w-0 flex-1 items-center justify-end gap-3">
          {/* Only when there is room beside the tabs. */}
          {/* A refused save shows at every width, and is announced (auto-save handoff, 2026-12-08: it was silent, and the edit was gone after a reload). */}
          {saveFailed ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <button type="button" role="alert" className="mr-2 flex items-center gap-1 whitespace-nowrap rounded-sm text-sm font-medium text-destructive-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
                  <WarningCircle size={16} weight="fill" aria-hidden />
                  Not saved
                  <span className="sr-only">: {SAVE_FAILED}</span>
                </button>
              </TooltipTrigger>
              <TooltipContent className="max-w-xs">{SAVE_FAILED}</TooltipContent>
            </Tooltip>
          ) : (
            stage !== 'launch' && <span className="mr-2 hidden whitespace-nowrap text-sm text-secondary-muted-foreground min-[800px]:inline">Edited {timeAgo(activity.updatedAt)}</span>
          )}
          {/* Export is hidden in the first release (the onExport prop stays wired). */}
          {/* The Launch tab has its own actions on the page (2026-11-20), so the bar shows Preview on Design only. */}
          {/* Preview is outline and Publish, on its right, the primary action (Tamy, 2026-12-14). */}
          {stage !== 'launch' && (
            <Button variant="outline" aria-label="Preview" onClick={onPreview}>
              <Eye size={16} /> <span className="hidden min-[800px]:inline">Preview</span>
            </Button>
          )}
          {stage !== 'launch' && <PublishButton activity={activity} onPublish={onPublish} />}
          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="ghost" size="icon" aria-label={rightOpen ? 'Hide side panel' : 'Show side panel'} aria-pressed={rightOpen} onClick={onToggleRight}>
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

/**
 * The top bar's Publish (Tamy, 2026-12-14). It publishes a Draft, or a published study's draft version (`draftVersion`). Otherwise it is disabled, and its tooltip says why: what
 * still keeps the study from being published, that the published version has no changes yet, or that the study is complete.
 */
export function PublishButton({ activity, onPublish }: { activity: Activity; onPublish: () => void }) {
  const next = draftVersion(activity)
  const reasons = draftReasons(activity)
  const enabled = canPublish(activity)
  const tip = activity.completedAt
    ? 'This study is complete, so it can’t be published. Set it as Draft from the Overview to change it.'
    : activity.published && next === null
      ? `Version ${activity.published.version} is published. Your next edit starts a draft version you can publish.`
      : reasons.length
        ? null
        : next !== null
          ? `Publish version ${next}: respondents get your changes from now on.`
          : 'Publish the study so respondents can take it.'
  const button = (
    <Button aria-label="Publish" disabled={!enabled} onClick={onPublish}>
      <PaperPlaneTilt size={16} aria-hidden /> <span className="hidden min-[800px]:inline">Publish</span>
    </Button>
  )
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        {/* A disabled button gets no hover, so the span carries the tooltip. */}
        <span className="inline-flex" tabIndex={enabled ? undefined : 0}>{button}</span>
      </TooltipTrigger>
      <TooltipContent className="max-w-64">
        {tip ?? (
          <>
            <p className="font-semibold">To publish it:</p>
            <ul className="list-disc pl-4">
              {reasons.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          </>
        )}
      </TooltipContent>
    </Tooltip>
  )
}
