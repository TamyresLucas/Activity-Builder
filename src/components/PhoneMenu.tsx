import { useState } from 'react'
import { Button, Sheet, SheetBody, SheetContent, SheetFooter, SheetHeader, SheetTitle, SheetTrigger, SidebarNavItem, SidebarNavSubItem } from '@discuss-ds/ui'
import { ClipboardText, FolderOpen, List, PencilSimpleLine, Plus, RocketLaunch } from '@phosphor-icons/react'
import type { ActivityListItem } from '../state/useActivity'
import { RESEARCH_METHOD_LABELS } from '../types'
import type { Stage } from './TopBar'

interface Props {
  projectName: string
  /** The open study's name, and its id in `activities` (or the New study screen's). */
  studyName: string
  studyId: string
  activities: ActivityListItem[]
  onSwitch: (id: string) => void
  onNew: () => void
  /** The stage showing; none while a study is being set up, which has no stages yet. */
  stage?: Stage
  onStageChange: (stage: Stage) => void
  onBack?: () => void
}

/** A row a thumb can hit (44px); the design system's are 32px, for a mouse. */
const ROW = 'h-auto min-h-11 py-2 text-body-base'

/**
 * The builder's menu on a phone (Tamy, 2026-12-29), in place of the project's folder button and the bar of stages at the bottom: the open study, which opens the list to pick another; the
 * builder's stages, Design and Launch, the selected one's icon filled; and Return to projects. A sheet from the left, as the project page's own menu on small screens (`NavigationSheet`).
 */
export function PhoneMenu({ projectName, studyName, studyId, activities, onSwitch, onNew, stage, onStageChange, onBack }: Props) {
  const [open, setOpenState] = useState(false)
  // The other studies show once the open one is tapped; closed again each time the menu opens.
  const [listing, setListing] = useState(false)
  const setOpen = (next: boolean) => {
    if (next) setListing(false)
    setOpenState(next)
  }
  const pick = (then: () => void) => () => {
    setOpen(false)
    then()
  }
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon" className="order-2 -ml-1 shrink-0" aria-label="Open menu">
          <List size={20} aria-hidden />
        </Button>
      </SheetTrigger>
      <SheetContent side="left" closeLabel="Close menu" className="w-80 max-w-[85vw]" aria-describedby={undefined}>
        <SheetHeader className="pt-[max(1rem,env(safe-area-inset-top))]">
          <SheetTitle className="truncate">{projectName}</SheetTitle>
        </SheetHeader>
        <SheetBody className="gap-6 py-4">
          <nav aria-label="Study" className="flex flex-col gap-1">
            <p className="px-2 text-ui-caption text-secondary-muted-foreground">Study</p>
            <ul className="flex flex-col gap-1">
              <SidebarNavItem expandable expanded={listing} onExpandedChange={setListing} className={`${ROW} bg-secondary font-semibold text-surface-foreground`} icon={<ClipboardText weight="fill" />} label={studyName}>
                {activities.map((a) => (
                  <SidebarNavSubItem
                    key={a.id}
                    className={ROW}
                    selected={a.id === studyId}
                    label={
                      <span className="flex min-w-0 flex-col">
                        <span className="truncate">{a.name || 'Untitled study'}</span>
                        <span className="truncate text-ui-caption font-normal text-secondary-muted-foreground">{RESEARCH_METHOD_LABELS[a.method]}</span>
                      </span>
                    }
                    onClick={pick(() => a.id !== studyId && onSwitch(a.id))}
                  />
                ))}
                <SidebarNavSubItem
                  className={ROW}
                  label={
                    <span className="flex items-center gap-2">
                      <Plus size={16} aria-hidden /> New study
                    </span>
                  }
                  onClick={pick(onNew)}
                />
              </SidebarNavItem>
            </ul>
          </nav>
          {stage && (
            <nav aria-label="Builder" className="flex flex-col gap-1">
              <p className="px-2 text-ui-caption text-secondary-muted-foreground">Builder</p>
              <ul className="flex flex-col gap-1">
                <SidebarNavItem className={ROW} icon={<PencilSimpleLine weight={stage === 'design' ? 'fill' : 'regular'} />} label="Design" selected={stage === 'design'} onClick={pick(() => onStageChange('design'))} />
                <SidebarNavItem className={ROW} icon={<RocketLaunch weight={stage === 'launch' ? 'fill' : 'regular'} />} label="Launch" selected={stage === 'launch'} onClick={pick(() => onStageChange('launch'))} />
              </ul>
            </nav>
          )}
        </SheetBody>
        <SheetFooter className="pb-[max(1rem,env(safe-area-inset-bottom))]">
          <Button variant="outline" className="h-11 w-full" onClick={pick(() => onBack?.())}>
            <FolderOpen size={16} aria-hidden /> Return to projects
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}
