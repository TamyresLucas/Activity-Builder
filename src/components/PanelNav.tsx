import type { ReactNode } from 'react'
import { ProjectSidebar, SidebarNavItem } from '@discuss-ds/ui'
import { focusToggle } from './PanelToggle'

export interface PanelNavItem {
  label: string
  icon: ReactNode
  selected: boolean
  onClick: () => void
  /** It does something in the study instead of opening the card on a view, so the card stays as it is and the focus isn't moved to it. */
  action?: boolean
}

/** The nav's name on each side; `focusToggle` finds its Collapse or Expand by it. */
export const PANEL_NAV = { left: 'Left panel', right: 'Right panel' } as const

/** The card an open panel is in on tablet widths: its nav, then the panel, which scrolls in what is left of the window's height. */
export const FLOATING_CARD = 'pointer-events-auto relative flex max-h-full min-h-0 w-full flex-col overflow-hidden rounded-lg border border-border bg-surface [&>aside]:min-h-0 [&>aside]:w-full! [&>aside]:shrink [&>aside]:border-x-0'

/**
 * A side panel's navigation at 768 to 1023px (Tamy, 2026-12-30): the project page's own (`ProjectSidebar`, floating), so both pages work alike. Open, it is the top of the panel's card: Collapse,
 * then what the panel can show. Collapsed, it is a small card of icons, which on the left opens over the study while the mouse is on it, as on the project page (the design system's opens to the right only).
 */
export function PanelNav({ side, open, onToggle, items }: { side: 'left' | 'right'; open: boolean; onToggle: () => void; items: PanelNavItem[] }) {
  return (
    <ProjectSidebar
      aria-label={PANEL_NAV[side]}
      variant="floating"
      collapsed={!open}
      expandOnHover={side === 'left'}
      onCollapsedChange={() => {
        onToggle()
        focusToggle(PANEL_NAV[side])
      }}
      // The first part holds Collapse / Expand: on the right its icon shows a panel on the right.
      className={`${open ? 'w-full rounded-none border-0 border-b' : ''} ${side === 'right' ? '[&>:first-child_svg]:-scale-x-100' : ''}`}
    >
      {items.map(({ onClick, action, ...item }) => (
        <SidebarNavItem
          key={item.label}
          {...item}
          onClick={() => {
            onClick()
            // The collapsed card is gone once it opens: the focus goes to the open one.
            if (!open && !action) focusToggle(PANEL_NAV[side])
          }}
        />
      ))}
    </ProjectSidebar>
  )
}
