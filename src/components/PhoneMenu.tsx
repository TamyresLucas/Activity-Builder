import { useState, type ReactNode } from 'react'
import { Button, Sheet, SheetBody, SheetClose, SheetContent, SheetHeader, SheetTitle, SheetTrigger, SidebarNavItem } from '@discuss-ds/ui'
import { ArrowLeft, CaretRight, List, PencilSimpleLine, RocketLaunch, SlidersHorizontal, X } from '@phosphor-icons/react'
import type { Stage } from './TopBar'

interface Props {
  studyName: string
  /** The stage showing; none while a study is being set up, which has no stages yet. */
  stage?: Stage
  /** The study's numbers, under its name (Tamy, 2026-12-29: moved here from the Summary, which a phone doesn't have). */
  stats?: ReactNode
  onStageChange: (stage: Stage) => void
  /** The study's settings, a row under Design (Tamy, 2026-12-29: moved here from the top bar): whether they show, and how to open them. */
  settingsOpen?: boolean
  onOpenSettings: () => void
  onBack?: () => void
}

/**
 * The builder's menu on a phone (Tamy, 2026-12-29), in place of the project's folder button and the bar of stages at the bottom: titled with the open study's name, Design, Settings and
 * Launch, the selected one's icon filled, and Return to projects, a ghost button. A sheet from the left in the style of the project page's own menu on small screens (`NavigationSheet`).
 * No study switcher on a phone (Tamy, same day): another study is opened from its project's page.
 */
export function PhoneMenu({ studyName, stage, stats, onStageChange, settingsOpen, onOpenSettings, onBack }: Props) {
  const [open, setOpen] = useState(false)
  const settings = stage === 'design' && !!settingsOpen
  const design = stage === 'design' && !settings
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
      <SheetContent side="left" hideClose className="w-80 max-w-[85vw]" aria-describedby={undefined}>
        <SheetHeader className="flex-row items-start gap-2 py-3 pt-[max(0.75rem,env(safe-area-inset-top))] pr-3">
          {/* Smaller and lighter than a sheet's title, and centred on the X, which is in the same row for that (Tamy, 2026-12-29). It wraps: the top bar cuts a long name. */}
          <SheetTitle className="min-w-0 flex-1 text-ui-label font-medium text-secondary-muted-foreground break-words">{studyName}</SheetTitle>
          <SheetClose asChild>
            <Button variant="ghost" size="icon-sm" className="shrink-0" aria-label="Close menu">
              <X size={16} aria-hidden />
            </Button>
          </SheetClose>
        </SheetHeader>
        <SheetBody className="gap-6 pb-[max(1rem,env(safe-area-inset-bottom))]">
          {stats}
          {stage && (
            <nav aria-label="Builder">
              <ul className="flex flex-col gap-0.5">
                <SidebarNavItem icon={<PencilSimpleLine weight={design ? 'fill' : 'regular'} />} label="Design" selected={design} onClick={pick(() => onStageChange('design'))} />
                {/* A chevron: it opens a screen over the study (Tamy, 2026-12-29). */}
                <SidebarNavItem icon={<SlidersHorizontal weight={settings ? 'fill' : 'regular'} />} label={<span className="flex items-center justify-between gap-2">Settings<CaretRight size={16} aria-hidden /></span>} selected={settings} onClick={pick(onOpenSettings)} />
                <SidebarNavItem icon={<RocketLaunch weight={stage === 'launch' ? 'fill' : 'regular'} />} label="Launch" selected={stage === 'launch'} onClick={pick(() => onStageChange('launch'))} />
              </ul>
            </nav>
          )}
          {/* At the bottom of the menu (Tamy, 2026-12-29); its arrow lines up with the rows' icons. */}
          <Button variant="ghost" className="mt-auto shrink-0 self-start px-2" onClick={pick(() => onBack?.())}>
            <ArrowLeft size={16} aria-hidden /> Return to projects
          </Button>
        </SheetBody>
      </SheetContent>
    </Sheet>
  )
}
