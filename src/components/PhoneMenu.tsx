import { useRef, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { Button, Sheet, SheetBody, SheetClose, SheetContent, SheetHeader, SheetTitle, SheetTrigger, SidebarNavItem } from '@discuss-ds/ui'
import { ArrowLeft, CaretRight, List, PencilSimpleLine, RocketLaunch, SlidersHorizontal, X } from '@phosphor-icons/react'
import type { Stage } from './TopBar'

/** What the settings need from the menu they are in. */
export interface SettingsNav {
  /** The view of the settings showing (a section, or the list of voices); none is the list of sections. */
  view?: string
  /** Opens one of them in place of what shows; the row that opens it has `data-opens` with the same id. */
  onOpen: (id: string, title: string) => void
  closeMenu: () => void
}

/** A view that took the menu's place, and where the one under it was scrolled to. */
interface View {
  id: string
  title: string
  top: number
}

/**
 * A view comes in with a short slide and a fade, from the right when it opens and from the left going back, and its title fades with it (Tamy, 2026-12-29: "smooth transition"), as the New study
 * steps do (`step-slide-*` in index.css), quicker for a menu. Reduced motion only fades. Played on the elements, not with a key, so the settings keep their state from one view to the next.
 */
function slideIn(content: HTMLElement | null, title: HTMLElement | null, from: 'right' | 'left') {
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const timing = { duration: still ? 150 : 280, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
  for (const el of [content, title]) el?.getAnimations().forEach((a) => a.cancel())
  content?.animate([{ opacity: 0, transform: still ? 'none' : `translateX(${from === 'right' ? 48 : -48}px)` }, { opacity: 1, transform: 'none' }], timing)
  title?.animate([{ opacity: 0 }, { opacity: 1 }], timing)
}

/** A row that opens another view: the menu's own row with a chevron, under a line from edge to edge. */
export function OpensRow({ id, icon, label, onOpen }: { id: string; icon: ReactNode; label: string; onOpen: (id: string, title: string) => void }) {
  return (
    <SidebarNavItem
      data-opens={id}
      icon={icon}
      label={
        <span className="flex items-center justify-between gap-2">
          {label}
          <CaretRight size={16} aria-hidden />
        </span>
      }
      onClick={() => onOpen(id, label)}
    />
  )
}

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
 * The builder's menu on a phone (Tamy, 2026-12-29), and on a tablet (Tamy, 2026-12-30), in place of the project's button and the bar of stages at the bottom: titled with the open study's name, Design, Settings and
 * Launch, the selected one's icon filled, and Return to projects, a ghost button. A sheet from the left in the style of the project page's own menu on small screens (`NavigationSheet`).
 * No study switcher on a phone (Tamy, same day): another study is opened from its project's page.
 */
export function PhoneMenu({ studyName, stage, stats, onStageChange, settings, onBack }: Props) {
  const [open, setOpen] = useState(false)
  /** The views opened over the menu's rows, the last one showing: Settings, a section of it, the voices. */
  const [views, setViews] = useState<View[]>([])
  const view = views.at(-1)
  const body = useRef<HTMLDivElement>(null)
  const back = useRef<HTMLButtonElement>(null)
  const content = useRef<HTMLDivElement>(null)
  const title = useRef<HTMLSpanElement>(null)
  /** A view opens at its top with the focus on its back arrow; going back returns to the row that opened it, where it was. */
  const show = (id: string, name: string) => {
    const top = body.current?.scrollTop ?? 0
    flushSync(() => setViews([...views, { id, title: name, top }]))
    body.current?.scrollTo({ top: 0, behavior: 'instant' })
    back.current?.focus({ preventScroll: true })
    slideIn(content.current, title.current, 'right')
  }
  const goBack = () => {
    if (!view) return
    flushSync(() => setViews(views.slice(0, -1)))
    body.current?.scrollTo({ top: view.top, behavior: 'instant' })
    body.current?.querySelector<HTMLElement>(`[data-opens="${view.id}"]`)?.focus({ preventScroll: true })
    slideIn(content.current, title.current, 'left')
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
        if (next) setViews([])
      }}
    >
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon" className="shrink-0 max-md:order-2 max-md:-ml-1" aria-label="Open menu">
          <List size={20} aria-hidden />
        </Button>
      </SheetTrigger>
      <SheetContent side="left" hideClose className="w-80 max-w-[85vw]" aria-describedby={undefined}>
        <SheetHeader className="flex-row items-start gap-2 py-3 pt-[max(0.75rem,env(safe-area-inset-top))] pr-3">
          {/* Smaller and lighter than a sheet's title, and centred on the X, which is in the same row for that (Tamy, 2026-12-29). It wraps: the top bar cuts a long name. */}
          {view && (
            <Button ref={back} variant="ghost" size="icon-sm" className="-ml-2 shrink-0" aria-label={`Back to ${views.at(-2)?.title ?? 'menu'}`} onClick={goBack}>
              <ArrowLeft size={16} aria-hidden />
            </Button>
          )}
          <SheetTitle className={`min-w-0 flex-1 text-ui-label font-medium break-words ${view ? 'text-surface-foreground' : 'text-secondary-muted-foreground'}`}><span ref={title} className="block">{view ? view.title : studyName}</span></SheetTitle>
          <SheetClose asChild>
            <Button variant="ghost" size="icon-sm" className="shrink-0" aria-label="Close menu">
              <X size={16} aria-hidden />
            </Button>
          </SheetClose>
        </SheetHeader>
        <SheetBody ref={body} className={`overflow-x-hidden pb-[env(safe-area-inset-bottom)] ${view ? 'px-0 pt-0' : ''}`}>
          <div ref={content} className={`flex shrink-0 grow flex-col ${view ? '' : 'gap-6'}`}>
          {/* The settings take the place of everything in the menu, the back arrow in the header brings it back (Tamy, 2026-12-29). */}
          {view ? settings?.({ view: views.length > 1 ? view.id : undefined, onOpen: show, closeMenu: () => setOpen(false) }) : (<>
          {stats}
          {stage && (
            <nav aria-label="Builder">
              <ul className="flex flex-col gap-0.5">
                <SidebarNavItem icon={<PencilSimpleLine weight={stage === 'design' ? 'fill' : 'regular'} />} label="Design" selected={stage === 'design'} onClick={pick(() => onStageChange('design'))} />
                <SidebarNavItem icon={<RocketLaunch weight={stage === 'launch' ? 'fill' : 'regular'} />} label="Launch" selected={stage === 'launch'} onClick={pick(() => onStageChange('launch'))} />
              </ul>
            </nav>
          )}
          {/* At the bottom of the menu, each with a line above it from edge to edge (Tamy, 2026-12-29): Return to projects, whose arrow lines up with the rows' icons, and under it (Tamy, 2026-12-30)
              Settings, whose chevron says it opens another view and which is never the selected row. */}
          <div className="-mx-2 mt-auto flex shrink-0 flex-col">
            <div className="border-t border-border p-2">
              <Button variant="ghost" className="px-2" onClick={pick(() => onBack?.())}>
                <ArrowLeft size={16} aria-hidden /> Return to projects
              </Button>
            </div>
            {settings && (
              <ul className="border-t border-border p-2">
                <OpensRow id="settings" icon={<SlidersHorizontal />} label="Settings" onOpen={show} />
              </ul>
            )}
          </div>
          </>)}
          </div>
        </SheetBody>
      </SheetContent>
    </Sheet>
  )
}
