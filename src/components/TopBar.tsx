import { useEffect, useState } from 'react'
import {
  Button,
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  Input,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@discuss-ds/ui'
import { CaretDown, CheckCircle, Eye, Gear, Sidebar } from '@phosphor-icons/react'
import { timeAgo } from '../lib'
import type { Activity } from '../types'

interface Props {
  activity: Activity
  leftPanel: 'outline' | 'chat'
  canUndo: boolean
  onToggleLeftPanel: () => void
  onRename: (updates: { name?: string; projectName?: string }) => void
  onPublish: () => void
  onUndo: () => void
  onReset: () => void
}

export function TopBar({ activity, leftPanel, canUndo, onToggleLeftPanel, onRename, onPublish, onUndo, onReset }: Props) {
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [name, setName] = useState(activity.name)
  const [project, setProject] = useState(activity.projectName)
  const [, tick] = useState(0)

  // Keep "Edited x min ago" fresh.
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 30000)
    return () => clearInterval(id)
  }, [])

  const published = activity.status === 'published'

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
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="flex items-center gap-1 rounded-sm font-semibold text-foreground">
                {activity.name || 'Untitled activity'}
                <CaretDown size={14} />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start">
              <DropdownMenuItem disabled={!canUndo} onSelect={onUndo}>Undo last change</DropdownMenuItem>
              <DropdownMenuItem onSelect={onReset}>Reset to sample activity</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </nav>
      </div>

      <div className="flex items-center gap-3">
        <span className="mr-2 text-sm text-muted-foreground">Edited {timeAgo(activity.updatedAt)}</span>
        <Button
          variant="outline"
          onClick={() => {
            setName(activity.name)
            setProject(activity.projectName)
            setSettingsOpen(true)
          }}
        >
          <Gear size={16} /> Settings
        </Button>
        <Tooltip>
          <TooltipTrigger asChild>
            <span>
              <Button variant="outline" disabled>
                <Eye size={16} /> Preview
              </Button>
            </span>
          </TooltipTrigger>
          <TooltipContent>Respondent preview is coming soon</TooltipContent>
        </Tooltip>
        <Button onClick={onPublish} disabled={published}>
          <CheckCircle size={16} /> {published ? 'Published' : 'Publish'}
        </Button>
      </div>

      <Dialog open={settingsOpen} onOpenChange={setSettingsOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Activity settings</DialogTitle>
            <DialogDescription>Names are only visible to your team.</DialogDescription>
          </DialogHeader>
          <DialogBody className="flex flex-col gap-4">
            <Input label="Project" value={project} onChange={(e) => setProject(e.target.value)} />
            <Input label="Activity name" value={name} onChange={(e) => setName(e.target.value)} />
          </DialogBody>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">Cancel</Button>
            </DialogClose>
            <DialogClose asChild>
              <Button onClick={() => onRename({ name: name.trim() || activity.name, projectName: project.trim() || activity.projectName })}>
                Save
              </Button>
            </DialogClose>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </header>
  )
}
