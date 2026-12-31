import type { ReactNode } from 'react'
import { ProjectSidebar, SidebarNavItem } from '@discuss-ds/ui'
import { focusToggle } from './PanelToggle'

export interface PanelNavItem {
  label: string
  icon: ReactNode
  selected: boolean
  onClick: () => void
}

/** The nav's name; `focusToggle` finds its Collapse or Expand by it. */
export const PANEL_NAV = 'Right panel'

/** The card an open panel is in on tablet widths: the right one's nav, then the panel, which scrolls in what is left of the window's height. */
export const FLOATING_CARD = 'pointer-events-auto relative flex max-h-full min-h-0 w-full flex-col overflow-hidden rounded-lg border border-border bg-surface [&>aside]:min-h-0 [&>aside]:w-full! [&>aside]:shrink [&>aside]:border-x-0'

/**
 * The right panel's navigation at 768 to 1023px (Tamy, 2026-12-30): the project page's own (`ProjectSidebar`, floating), so both pages work alike. Open, it is the top of the panel's card: Collapse,
 * then what the panel can show. Collapsed, it is a small card of icons. It doesn't open under the mouse, as the project page's does: the design system's opens to the right only.
 */
export function PanelNav({ open, onToggle, items }: { open: boolean; onToggle: () => void; items: PanelNavItem[] }) {
  return (
    <ProjectSidebar
      aria-label={PANEL_NAV}
      variant="floating"
      collapsed={!open}
      expandOnHover={false}
      onCollapsedChange={() => {
        onToggle()
        focusToggle(PANEL_NAV)
      }}
      // The first part holds Collapse / Expand: its icon shows a panel on the right.
      className={`${open ? 'w-full rounded-none border-0 border-b' : ''} [&>:first-child_svg]:-scale-x-100`}
    >
      {items.map(({ onClick, ...item }) => (
        <SidebarNavItem
          key={item.label}
          {...item}
          onClick={() => {
            onClick()
            // The collapsed card is gone once it opens: the focus goes to the open one.
            if (!open) focusToggle(PANEL_NAV)
          }}
        />
      ))}
    </ProjectSidebar>
  )
}
