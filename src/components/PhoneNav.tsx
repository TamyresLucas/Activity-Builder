import { NavRailItem } from '@discuss-ds/ui'
import { ListNumbers, PencilSimpleLine, RocketLaunch, SlidersHorizontal, Sparkle } from '@phosphor-icons/react'

export type PhoneView = 'design' | 'outline' | 'chat' | 'details' | 'launch'

const ITEMS = [
  { view: 'design', label: 'Design', icon: <PencilSimpleLine /> },
  { view: 'outline', label: 'Outline', icon: <ListNumbers /> },
  { view: 'chat', label: 'Ask AI', icon: <Sparkle /> },
  { view: 'details', label: 'Details', icon: <SlidersHorizontal /> },
  { view: 'launch', label: 'Launch', icon: <RocketLaunch /> },
] as const

/**
 * The builder's navigation on a phone (Tamy, 2026-12-29: "mobile first patterns only for mobile"): a bar at the bottom, in the thumb's reach, with one view filling the screen at a time. It takes
 * the place of the top bar's stage tabs and panel buttons and of the left rail, whose items (the design system's NavRailItem) it is made of.
 */
export function PhoneNav({ view, onChange }: { view: PhoneView; onChange: (view: PhoneView) => void }) {
  return (
    <nav aria-label="Study views" className="relative z-20 shrink-0 border-t border-border bg-surface px-2 pt-1 pb-[max(0.25rem,env(safe-area-inset-bottom))]">
      <ul className="flex">
        {ITEMS.map((item) => (
          <NavRailItem key={item.view} icon={item.icon} label={item.label} selected={view === item.view} onClick={() => onChange(item.view)} />
        ))}
      </ul>
    </nav>
  )
}
