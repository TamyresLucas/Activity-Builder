import { SidebarSimple } from '@phosphor-icons/react'
import { Button, Tooltip, TooltipContent, TooltipTrigger } from '@discuss-ds/ui'

const LABELS = { left: ['Hide outline', 'Show outline'], right: ['Hide side panel', 'Show side panel'] } as const

/** Focuses a side panel's toggle by what it does now: where the panel's own controls went with it, or moved. */
export const focusToggle = (label: string) => requestAnimationFrame(() => document.querySelector<HTMLElement>(`button[aria-label="${label}"]:not([inert] *)`)?.focus({ preventScroll: true }))

/** Hides or shows a side panel. In the top bar, or beside the panels once the bar has no room for the study's name (Tamy, 2026-12-30; `useBarTight`). */
export function PanelToggle({ side, open, onToggle, className, keepFocus }: { side: 'left' | 'right'; open: boolean; onToggle: () => void; className?: string; /** The button is in another place once pressed: the focus follows it. */ keepFocus?: boolean }) {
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
          onClick={() => {
            onToggle()
            if (keepFocus) focusToggle(open ? show : hide)
          }}
        >
          <SidebarSimple size={20} mirrored={side === 'right'} aria-hidden />
        </Button>
      </TooltipTrigger>
      <TooltipContent>{open ? hide : show}</TooltipContent>
    </Tooltip>
  )
}
