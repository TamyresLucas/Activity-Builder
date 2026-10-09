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
import { CaretDown, DownloadSimple, Eye, Sidebar } from '@phosphor-icons/react'
import { timeAgo } from '../lib'
import type { ActivityListItem } from '../state/useActivity'
import { RESEARCH_METHOD_LABELS, type Activity } from '../types'

interface Props {
  activity: Activity
  /** Every activity (one per research method) the breadcrumb menu can switch to. */
  activities: ActivityListItem[]
  onSwitchActivity: (id: string) => void
  /** The "New activity" start screen is showing instead of an activity. */
  creating: boolean
  /** The left panel (summary, settings, AI moderator) is showing. */
  leftPanelOpen: boolean
  onToggleLeftPanel: () => void
  onExport: () => void
  onPreview: () => void
}

/** The breadcrumb menu's id for the "New activity" start screen. */
export const NEW_ACTIVITY = 'new'

export function TopBar({ activity, activities, onSwitchActivity, creating, leftPanelOpen, onToggleLeftPanel, onExport, onPreview }: Props) {
  const [, tick] = useState(0)

  // Keep "Edited x min ago" fresh.
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 30000)
    return () => clearInterval(id)
  }, [])

  return (
    <header className="relative flex h-16 shrink-0 items-center justify-between border-b border-border bg-surface px-6">
      <div className="flex items-center gap-4">
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              aria-label={leftPanelOpen ? 'Hide side panel' : 'Show side panel'}
              aria-pressed={leftPanelOpen}
              onClick={onToggleLeftPanel}
            >
              <Sidebar size={20} />
            </Button>
          </TooltipTrigger>
          <TooltipContent>{leftPanelOpen ? 'Hide side panel' : 'Show side panel'}</TooltipContent>
        </Tooltip>
        <nav className="flex items-center gap-2 text-sm" aria-label="Breadcrumb">
          <span className="text-muted-foreground">{activity.projectName}</span>
          <span className="text-muted-foreground">/</span>
          <span className="font-semibold text-foreground">{creating ? 'New activity' : activity.name || 'Untitled activity'}</span>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-sm" aria-label="Switch activity">
                <CaretDown size={16} aria-hidden />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start">
              <DropdownMenuRadioGroup value={creating ? NEW_ACTIVITY : activity.id} onValueChange={onSwitchActivity}>
                {activities.map((a) => (
                  <DropdownMenuRadioItem key={a.id} value={a.id}>
                    <span className="flex flex-col">
                      <span>{a.name || 'Untitled activity'}</span>
                      <span className="text-ui-caption text-secondary-muted-foreground">{RESEARCH_METHOD_LABELS[a.method]}</span>
                    </span>
                  </DropdownMenuRadioItem>
                ))}
                <DropdownMenuRadioItem value={NEW_ACTIVITY}>New activity</DropdownMenuRadioItem>
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </nav>
      </div>

      {!creating && (
        // Design is where the activity is built; Launch is not part of this prototype yet.
        <Tabs value="design" className="absolute inset-y-0 left-1/2 -translate-x-1/2">
          <TabNavigation variant="underline" aria-label="Activity stages" className="h-16">
            <TabItem value="design">Design</TabItem>
            <TabItem value="launch" disabled>
              Launch
            </TabItem>
          </TabNavigation>
        </Tabs>
      )}

      {!creating && (
        <div className="flex items-center gap-3">
          <span className="mr-2 text-sm text-secondary-muted-foreground">Edited {timeAgo(activity.updatedAt)}</span>
          <Button variant="outline" onClick={onExport}>
            <DownloadSimple size={16} /> Export
          </Button>
          <Button onClick={onPreview}>
            <Eye size={16} /> Preview
          </Button>
        </div>
      )}

    </header>
  )
}
