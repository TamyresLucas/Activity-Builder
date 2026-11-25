import type { ReactElement } from 'react'
import { Tooltip, TooltipContent, TooltipTrigger } from '@discuss-ds/ui'

/**
 * A tooltip that names what an icon-only button does, on hover or keyboard focus (Tamy, 2026-11-05). `wrap` puts the button in a span that is the tooltip's trigger: a toggle needs it, since
 * the trigger sets its own `data-state` ("closed") on the element and would hide the toggle's "on" state (2026-11-25: switched-on Ask AI toggles showed as off).
 */
export function IconTip({ label, children, wrap = false }: { label: string; children: ReactElement; wrap?: boolean }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>{wrap ? <span className="inline-flex">{children}</span> : children}</TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}
