import { useState } from 'react'
import { Button, Sheet, SheetBody, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger, SidebarNavItem } from '@discuss-ds/ui'
import { ArrowLeft, CaretRight, List, PencilSimpleLine, RocketLaunch } from '@phosphor-icons/react'
import type { Stage } from './TopBar'

interface Props {
  projectName: string
  studyName: string
  /** The stage showing; none while a study is being set up, which has no stages yet. */
  stage?: Stage
  onStageChange: (stage: Stage) => void
  onBack?: () => void
}

/** A row a thumb can hit (56px); the design system's are 32px, for a mouse. */
const ROW = 'h-auto min-h-14 gap-3 rounded-none px-4 py-2 text-body-base -outline-offset-2'
/** Rows with a line between them, both from one edge of the panel to the other (Tamy, 2026-12-29). */
const LIST = 'flex flex-col divide-y divide-border'

/** A row's text, with the arrow of a row that goes somewhere. */
function RowLabel({ name }: { name: string }) {
  return (
    <span className="flex items-center gap-2">
      <span className="min-w-0 flex-1 truncate">{name}</span>
      <CaretRight size={16} aria-hidden className="shrink-0" />
    </span>
  )
}

/** The band between two parts of the menu. */
const Band = () => <div aria-hidden className="h-2 shrink-0 bg-background" />

/**
 * The builder's menu on a phone (Tamy, 2026-12-29), in place of the project's folder button and the bar of stages at the bottom: which study is open, the builder's stages, Design and Launch, the
 * selected one's icon filled; and Return to projects. A sheet from the left, as the project page's own menu on small screens (`NavigationSheet`).
 * Laid out as the reference Tamy gave (same day), in the design system's look: the study's name as the title (Tamy, same day), then a captioned section of rows with an icon, an arrow and a line between them, and
 * the way out as the last row. No study switcher on a phone (Tamy, same day): another study is opened from its project's page.
 */
export function PhoneMenu({ projectName, studyName, stage, onStageChange, onBack }: Props) {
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
      <SheetContent side="left" closeLabel="Close menu" className="w-80 max-w-[85vw]">
        <SheetHeader className="pt-[max(1rem,env(safe-area-inset-top))]">
          {/* The study's name is the menu's title, with its project under it. It wraps: the top bar cuts a long one. */}
          <SheetTitle className="break-words">{studyName}</SheetTitle>
          <SheetDescription>{projectName}</SheetDescription>
        </SheetHeader>
        <SheetBody className="gap-0 px-0 py-0 pb-[max(1rem,env(safe-area-inset-bottom))]">
          {stage && (
            <>
              <nav aria-label="Builder" className="pt-4">
                <p className="px-4 pb-2 text-body-small text-secondary-muted-foreground">Builder</p>
                <ul className={LIST}>
                  <SidebarNavItem className={ROW} icon={<PencilSimpleLine weight={stage === 'design' ? 'fill' : 'regular'} />} label={<RowLabel name="Design" />} selected={stage === 'design'} onClick={pick(() => onStageChange('design'))} />
                  <SidebarNavItem className={ROW} icon={<RocketLaunch weight={stage === 'launch' ? 'fill' : 'regular'} />} label={<RowLabel name="Launch" />} selected={stage === 'launch'} onClick={pick(() => onStageChange('launch'))} />
                </ul>
              </nav>
              <Band />
            </>
          )}
          <ul className={`${LIST} border-b border-border`}>
            <SidebarNavItem className={ROW} icon={<ArrowLeft />} label="Return to projects" onClick={pick(() => onBack?.())} />
          </ul>
        </SheetBody>
      </SheetContent>
    </Sheet>
  )
}
