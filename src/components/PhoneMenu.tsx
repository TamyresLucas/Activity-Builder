import { useId, useState, type ReactNode } from 'react'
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
  /** The study's settings, shown inside the menu when their row at the bottom is opened (Tamy, 2026-12-29); given how to close the menu. */
  settings?: (closeMenu: () => void) => ReactNode
  onBack?: () => void
}

/**
 * The builder's menu on a phone (Tamy, 2026-12-29), in place of the project's folder button and the bar of stages at the bottom: titled with the open study's name, Design, Settings and
 * Launch, the selected one's icon filled, and Return to projects, a ghost button. A sheet from the left in the style of the project page's own menu on small screens (`NavigationSheet`).
 * No study switcher on a phone (Tamy, same day): another study is opened from its project's page.
 */
export function PhoneMenu({ studyName, stage, stats, onStageChange, settings, onBack }: Props) {
  const [open, setOpen] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const settingsId = useId()
  const pick = (then: () => void) => () => {
    setOpen(false)
    then()
  }
  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        // It opens with its settings closed.
        if (next) setExpanded(false)
      }}
    >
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
        <SheetBody className="gap-6 pb-[env(safe-area-inset-bottom)]">
          {stats}
          {stage && (
            <nav aria-label="Builder">
              <ul className="flex flex-col gap-0.5">
                <SidebarNavItem icon={<PencilSimpleLine weight={stage === 'design' ? 'fill' : 'regular'} />} label="Design" selected={stage === 'design'} onClick={pick(() => onStageChange('design'))} />
                <SidebarNavItem icon={<RocketLaunch weight={stage === 'launch' ? 'fill' : 'regular'} />} label="Launch" selected={stage === 'launch'} onClick={pick(() => onStageChange('launch'))} />
              </ul>
            </nav>
          )}
          {/* At the bottom of the menu, each with a line above it from edge to edge (Tamy, 2026-12-29): Settings, an option that opens in place and not a page of the menu (never the selected row), and Return to
              projects, whose arrow lines up with the rows' icons. Open, the settings take the room between the rows above and Return to projects, and scroll in it. */}
          <div className={`-mx-2 mt-auto flex flex-col ${expanded ? 'min-h-70 flex-1' : 'shrink-0'}`}>
            {settings && (
              <>
                <ul className="shrink-0 border-t border-border p-2">
                  <SidebarNavItem
                    icon={<SlidersHorizontal />}
                    label={
                      <span className="flex items-center justify-between gap-2">
                        Settings
                        <CaretRight size={16} className={`transition-transform motion-reduce:transition-none ${expanded ? 'rotate-90' : ''}`} aria-hidden />
                      </span>
                    }
                    aria-expanded={expanded}
                    aria-controls={expanded ? settingsId : undefined}
                    onClick={() => setExpanded(!expanded)}
                  />
                </ul>
                {expanded && (
                  <div id={settingsId} className="min-h-0 flex-1 overflow-y-auto border-t border-border bg-background">
                    {settings(() => setOpen(false))}
                  </div>
                )}
              </>
            )}
            <div className="shrink-0 border-t border-border p-2">
              <Button variant="ghost" className="px-2" onClick={pick(() => onBack?.())}>
                <ArrowLeft size={16} aria-hidden /> Return to projects
              </Button>
            </div>
          </div>
        </SheetBody>
      </SheetContent>
    </Sheet>
  )
}
