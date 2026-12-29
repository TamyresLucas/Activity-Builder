import { useState, type ReactNode } from 'react'
import { Button, Sheet, SheetBody, SheetContent, SheetHeader, SheetTitle, SheetTrigger, SidebarNavItem } from '@discuss-ds/ui'
import { ArrowLeft, CaretRight, ClipboardText, FolderOpen, List, PencilSimpleLine, Plus, RocketLaunch } from '@phosphor-icons/react'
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

/** A row a thumb can hit (48px); the design system's are 32px, for a mouse. */
const ROW = 'h-auto min-h-14 gap-3 rounded-none px-4 py-2 text-body-base -outline-offset-2'
/** Rows with a line between them, both from one edge of the panel to the other (Tamy, 2026-12-29). */
const LIST = 'flex flex-col divide-y divide-border'

/** A row's text: its name, an optional second line, and the arrow of a row that goes somewhere. */
function RowLabel({ name, detail, arrow }: { name: ReactNode; detail?: string; arrow?: boolean }) {
  return (
    <span className="flex items-center gap-2">
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate">{name}</span>
        {detail && <span className="truncate text-ui-caption font-normal text-secondary-muted-foreground">{detail}</span>}
      </span>
      {arrow && <CaretRight size={16} aria-hidden className="shrink-0" />}
    </span>
  )
}

/** The band between two parts of the menu. */
const Band = () => <div aria-hidden className="h-2 shrink-0 bg-background" />

/**
 * The builder's menu on a phone (Tamy, 2026-12-29), in place of the project's folder button and the bar of stages at the bottom: the open study, whose right arrow opens all the studies; the
 * builder's stages, Design and Launch, the selected one's icon filled; and Return to projects. A sheet from the left, as the project page's own menu on small screens (`NavigationSheet`).
 * Laid out as the reference Tamy gave (same day), in the design system's look: the study first, as a profile is, then captioned sections of rows with an icon, an arrow and a line between them, and the way
 * out as the last row. Picking a study closes the menu on that study's Design, also from Launch (Tamy, same day).
 */
export function PhoneMenu({ projectName, studyName, studyId, activities, onSwitch, onNew, stage, onStageChange, onBack }: Props) {
  const [open, setOpenState] = useState(false)
  // The menu's second page, all the studies; it opens on the first each time. `back` is on once the researcher came back from it, so the keyboard's place returns to the study's row.
  const [page, setPage] = useState<'menu' | 'studies' | 'back'>('menu')
  const setOpen = (next: boolean) => {
    if (next) setPage('menu')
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
          {page === 'studies' ? (
            <div className="-my-2 -ml-2 flex items-center gap-1">
              <Button autoFocus variant="ghost" size="icon" className="shrink-0" aria-label="Back to the menu" onClick={() => setPage('back')}>
                <ArrowLeft size={20} aria-hidden />
              </Button>
              <SheetTitle className="truncate">Studies</SheetTitle>
            </div>
          ) : (
            <SheetTitle>Menu</SheetTitle>
          )}
        </SheetHeader>
        {page === 'studies' ? (
          <SheetBody className="px-0 pt-0 pb-[max(1rem,env(safe-area-inset-bottom))]">
            <ul aria-label="Studies" className={LIST}>
              {activities.map((a) => (
                <SidebarNavItem
                  key={a.id}
                  className={ROW}
                  selected={a.id === studyId}
                  icon={<ClipboardText weight={a.id === studyId ? 'fill' : 'regular'} />}
                  label={<RowLabel name={a.name || 'Untitled study'} detail={RESEARCH_METHOD_LABELS[a.method]} />}
                  onClick={pick(() => {
                    if (a.id !== studyId) onSwitch(a.id)
                    onStageChange('design')
                  })}
                />
              ))}
              <SidebarNavItem className={ROW} icon={<Plus />} label="New study" onClick={pick(onNew)} />
            </ul>
          </SheetBody>
        ) : (
          <SheetBody className="gap-0 px-0 py-0 pb-[max(1rem,env(safe-area-inset-bottom))]">
            <Band />
            <nav aria-label="Study">
              <ul className={LIST}>
                <SidebarNavItem
                  autoFocus={page === 'back'}
                  aria-label={`${studyName}, show all studies`}
                  className={`${ROW} min-h-16 font-semibold text-surface-foreground`}
                  icon={<ClipboardText weight="fill" />}
                  label={<RowLabel name={studyName} detail={projectName} arrow />}
                  onClick={() => setPage('studies')}
                />
              </ul>
            </nav>
            <Band />
            {stage && (
              <nav aria-label="Builder" className="pt-4">
                <p className="px-4 pb-2 text-body-small text-secondary-muted-foreground">Builder</p>
                <ul className={LIST}>
                  <SidebarNavItem className={ROW} icon={<PencilSimpleLine weight={stage === 'design' ? 'fill' : 'regular'} />} label={<RowLabel name="Design" arrow />} selected={stage === 'design'} onClick={pick(() => onStageChange('design'))} />
                  <SidebarNavItem className={ROW} icon={<RocketLaunch weight={stage === 'launch' ? 'fill' : 'regular'} />} label={<RowLabel name="Launch" arrow />} selected={stage === 'launch'} onClick={pick(() => onStageChange('launch'))} />
                </ul>
              </nav>
            )}
            {stage && <Band />}
            <ul className={`${LIST} border-b border-border`}>
              <SidebarNavItem className={ROW} icon={<FolderOpen />} label={<RowLabel name="Return to projects" arrow />} onClick={pick(() => onBack?.())} />
            </ul>
          </SheetBody>
        )}
      </SheetContent>
    </Sheet>
  )
}
