import { IconBase, type IconProps, type IconWeight } from '@phosphor-icons/react'
import { Button, Tooltip, TooltipContent, TooltipTrigger } from '@discuss-ds/ui'

/** Phosphor's SidebarSimple as a perfect square (Tamy, 2026-12-30): theirs is wider than tall, and they have no square one. Same frame as their Square, same line width. */
const outline = <path d="M200,40H56A16,16,0,0,0,40,56V200a16,16,0,0,0,16,16H200a16,16,0,0,0,16-16V56A16,16,0,0,0,200,40ZM56,56H88V200H56ZM200,200H104V56h96Z" />
const WEIGHTS = new Map<IconWeight, React.ReactElement>((['thin', 'light', 'regular', 'bold', 'fill', 'duotone'] as const).map((w) => [w, outline]))
const SidebarSquare = (props: IconProps) => <IconBase {...props} weights={WEIGHTS} />

const LABELS = { left: ['Hide outline', 'Show outline'], right: ['Hide side panel', 'Show side panel'] } as const

/** Focuses a side panel's toggle, where the panel's own controls went with it: a button by its label, or the first one of a nav by its name (`PanelNav`'s Collapse or Expand). */
export const focusToggle = (label: string) => requestAnimationFrame(() => document.querySelector<HTMLElement>(`:is(button[aria-label="${label}"], nav[aria-label="${label}"] button):not([inert], [inert] *)`)?.focus({ preventScroll: true }))

/** Hides or shows a side panel, from the top bar. At 768 to 1023px the panels have their own (`PanelNav`). */
export function PanelToggle({ side, open, onToggle, className }: { side: 'left' | 'right'; open: boolean; onToggle: () => void; className?: string }) {
  const [hide, show] = LABELS[side]
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          className={className}
          variant="ghost"
          size="icon"
          aria-label={open ? hide : show}
          aria-pressed={open}
          onClick={onToggle}
        >
          <SidebarSquare size={20} mirrored={side === 'right'} aria-hidden />
        </Button>
      </TooltipTrigger>
      <TooltipContent>{open ? hide : show}</TooltipContent>
    </Tooltip>
  )
}
