import { useEffect, useState } from 'react'
import { Button, Tooltip, TooltipContent, TooltipTrigger } from '@discuss-ds/ui'
import { Eye, Sidebar } from '@phosphor-icons/react'
import { timeAgo } from '../lib'
import type { Activity } from '../types'

interface Props {
  activity: Activity
  leftPanel: 'outline' | 'chat'
  onToggleLeftPanel: () => void
  onPreview: () => void
}

export function TopBar({ activity, leftPanel, onToggleLeftPanel, onPreview }: Props) {
  const [, tick] = useState(0)

  // Keep "Edited x min ago" fresh.
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 30000)
    return () => clearInterval(id)
  }, [])

  return (
    <header className="flex h-16 shrink-0 items-center justify-between border-b border-border bg-card px-6">
      <div className="flex items-center gap-4">
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              aria-label={leftPanel === 'outline' ? 'Open AI chat' : 'Open outline'}
              onClick={onToggleLeftPanel}
            >
              <Sidebar size={20} />
            </Button>
          </TooltipTrigger>
          <TooltipContent>{leftPanel === 'outline' ? 'Open AI chat' : 'Open outline'}</TooltipContent>
        </Tooltip>
        <nav className="flex items-center gap-2 text-sm" aria-label="Breadcrumb">
          <span className="text-muted-foreground">{activity.projectName}</span>
          <span className="text-muted-foreground">/</span>
          <span className="font-semibold text-foreground">{activity.name || 'Untitled activity'}</span>
        </nav>
      </div>

      <div className="flex items-center gap-3">
        <span className="mr-2 text-sm text-secondary-muted-foreground">Edited {timeAgo(activity.updatedAt)}</span>
        <Button onClick={onPreview}>
          <Eye size={16} /> Preview
        </Button>
      </div>

    </header>
  )
}
