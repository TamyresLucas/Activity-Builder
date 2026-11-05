import type { ReactElement } from 'react'
import { Tooltip, TooltipContent, TooltipTrigger } from '@discuss-ds/ui'

/** A tooltip that names what an icon-only button does, on hover or keyboard focus (Tamy, 2026-11-05). */
export function IconTip({ label, children }: { label: string; children: ReactElement }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}
