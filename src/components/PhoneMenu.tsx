import { useRef, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { Button, Sheet, SheetBody, SheetClose, SheetContent, SheetHeader, SheetTitle, SheetTrigger, SidebarNavItem } from '@discuss-ds/ui'
import { ArrowLeft, CaretRight, List, PencilSimpleLine, RocketLaunch, SlidersHorizontal, X } from '@phosphor-icons/react'
import type { Stage } from './TopBar'

/** What the settings need from the menu they are in. */
export interface SettingsNav {
  /** Showing the background context, a view of its own, and how to open it. */
  background: boolean
  onOpenBackground: () => void
  closeMenu: () => void
}

/** What the panel shows: its rows, the settings, or the settings' background context. */
type View = 'menu' | 'settings' | 'background'

interface Props {
  studyName: string
  /** The stage showing; none while a study is being set up, which has no stages yet. */
  stage?: Stage
  /** The study's numbers, under its name (Tamy, 2026-12-29: moved here from the Summary, which a phone doesn't have). */
  stats?: ReactNode
  onStageChange: (stage: Stage) => void
  /** The study's settings, which take the menu's place when their row is picked (Tamy, 2026-12-29). */
  settings?: (nav: SettingsNav) => ReactNode
  onBack?: () => void
}

/**
 * The builder's menu on a phone (Tamy, 2026-12-29), in place of the project's folder button and the bar of stages at the bottom: titled with the open study's name, Design, Settings and
 * Launch, the selected one's icon filled, and Return to projects, a ghost button. A sheet from the left in the style of the project page's own menu on small screens (`NavigationSheet`).
 * No study switcher on a phone (Tamy, same day): another study is opened from its project's page.
 */
export function PhoneMenu({ studyName, stage, stats, onStageChange, settings, onBack }: Props) {
  const [open, setOpen] = useState(false)
  const [view, setView] = useState<View>('menu')
  const body = useRef<HTMLDivElement>(null)
  const back = useRef<HTMLButtonElement>(null)
  /** Where the settings were scrolled to when the background context opened. */
  const settingsTop = useRef(0)
  /** A view opens at its top with the focus on its back arrow; going back returns to the row that opened it. */
  const show = (next: View) => {
    const from = view
    if (next === 'background') settingsTop.current = body.current?.scrollTop ?? 0
    flushSync(() => setView(next))
    const returning = next === 'menu' || from === 'background'
    body.current?.scrollTo({ top: returning && next === 'settings' ? settingsTop.current : 0, behavior: 'instant' })
    ;(returning ? body.current?.querySelector<HTMLElement>(`[data-opens="${from}"]`) : back.current)?.focus({ preventScroll: true })
  }
  const pick = (then: () => void) => () => {
    setOpen(false)
    then()
  }
  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        // It opens on its rows.
        if (next) setView('menu')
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
          {view !== 'menu' && (
            <Button ref={back} variant="ghost" size="icon-sm" className="-ml-2 shrink-0" aria-label={view === 'settings' ? 'Back to menu' : 'Back to settings'} onClick={() => show(view === 'settings' ? 'menu' : 'settings')}>
              <ArrowLeft size={16} aria-hidden />
            </Button>
          )}
          <SheetTitle className={`min-w-0 flex-1 text-ui-label font-medium break-words ${view === 'menu' ? 'text-secondary-muted-foreground' : 'text-surface-foreground'}`}>{view === 'menu' ? studyName : view === 'settings' ? 'Settings' : 'AI Moderator'}</SheetTitle>
          <SheetClose asChild>
            <Button variant="ghost" size="icon-sm" className="shrink-0" aria-label="Close menu">
              <X size={16} aria-hidden />
            </Button>
          </SheetClose>
        </SheetHeader>
        <SheetBody ref={body} className={`pb-[env(safe-area-inset-bottom)] ${view === 'menu' ? 'gap-6' : 'px-0 pt-0'}`}>
          {/* The settings take the place of everything in the menu, the back arrow in the header brings it back (Tamy, 2026-12-29). */}
          {view !== 'menu' ? settings?.({ background: view === 'background', onOpenBackground: () => show('background'), closeMenu: () => setOpen(false) }) : (<>
          {stats}
          {stage && (
            <nav aria-label="Builder">
              <ul className="flex flex-col gap-0.5">
                <SidebarNavItem icon={<PencilSimpleLine weight={stage === 'design' ? 'fill' : 'regular'} />} label="Design" selected={stage === 'design'} onClick={pick(() => onStageChange('design'))} />
                <SidebarNavItem icon={<RocketLaunch weight={stage === 'launch' ? 'fill' : 'regular'} />} label="Launch" selected={stage === 'launch'} onClick={pick(() => onStageChange('launch'))} />
              </ul>
            </nav>
          )}
          {/* At the bottom of the menu, each with a line above it from edge to edge (Tamy, 2026-12-29): Settings, whose chevron says it opens another view and which is never the selected row, and Return to
              projects, whose arrow lines up with the rows' icons. */}
          <div className="-mx-2 mt-auto flex shrink-0 flex-col">
            {settings && (
              <ul className="border-t border-border p-2">
                <SidebarNavItem
                  data-opens="settings"
                  icon={<SlidersHorizontal />}
                  label={
                    <span className="flex items-center justify-between gap-2">
                      Settings
                      <CaretRight size={16} aria-hidden />
                    </span>
                  }
                  onClick={() => show('settings')}
                />
              </ul>
            )}
            <div className="border-t border-border p-2">
              <Button variant="ghost" className="px-2" onClick={pick(() => onBack?.())}>
                <ArrowLeft size={16} aria-hidden /> Return to projects
              </Button>
            </div>
          </div>
          </>)}
        </SheetBody>
      </SheetContent>
    </Sheet>
  )
}
