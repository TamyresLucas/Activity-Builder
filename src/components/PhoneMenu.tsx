import { useState } from 'react'
import { Button, Sheet, SheetBody, SheetContent, SheetHeader, SheetTitle, SheetTrigger, SidebarNavItem } from '@discuss-ds/ui'
import { ArrowLeft, List, PencilSimpleLine, RocketLaunch } from '@phosphor-icons/react'
import type { Stage } from './TopBar'

interface Props {
  studyName: string
  /** The stage showing; none while a study is being set up, which has no stages yet. */
  stage?: Stage
  onStageChange: (stage: Stage) => void
  onBack?: () => void
}

/**
 * The builder's menu on a phone (Tamy, 2026-12-29), in place of the project's folder button and the bar of stages at the bottom: titled with the open study's name, the builder's stages, Design and
 * Launch, the selected one's icon filled, and Return to projects, a ghost button. A sheet from the left in the style of the project page's own menu on small screens (`NavigationSheet`).
 * No study switcher on a phone (Tamy, same day): another study is opened from its project's page.
 */
export function PhoneMenu({ studyName, stage, onStageChange, onBack }: Props) {
  const [open, setOpen] = useState(false)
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
          {/* It wraps: the top bar cuts a long name. */}
          <SheetTitle className="break-words">{studyName}</SheetTitle>
        </SheetHeader>
        <SheetBody className="gap-6 pb-[max(1rem,env(safe-area-inset-bottom))]">
          {stage && (
            <nav aria-label="Builder" className="flex flex-col gap-1">
              <p className="px-2 text-ui-caption text-secondary-muted-foreground">Builder</p>
              <ul className="flex flex-col gap-0.5">
                <SidebarNavItem icon={<PencilSimpleLine weight={stage === 'design' ? 'fill' : 'regular'} />} label="Design" selected={stage === 'design'} onClick={pick(() => onStageChange('design'))} />
                <SidebarNavItem icon={<RocketLaunch weight={stage === 'launch' ? 'fill' : 'regular'} />} label="Launch" selected={stage === 'launch'} onClick={pick(() => onStageChange('launch'))} />
              </ul>
            </nav>
          )}
          {/* Its arrow lines up with the rows' icons. */}
          <Button variant="ghost" className="shrink-0 self-start px-2" onClick={pick(() => onBack?.())}>
            <ArrowLeft size={16} aria-hidden /> Return to projects
          </Button>
        </SheetBody>
      </SheetContent>
    </Sheet>
  )
}
