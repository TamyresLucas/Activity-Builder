import { useState } from 'react'
import { Info } from '@phosphor-icons/react'
import { Button, Tooltip, TooltipContent, TooltipTrigger } from '@discuss-ds/ui'

/**
 * An info icon beside a title that says what it is for in a tooltip (Tamy, 2026-12-30: the Summary's cards and Background context, in place of a line under the title). It opens on hover and keyboard focus, and on a tap,
 * as a touch screen has no hover: a tooltip's trigger normally closes it when pressed, which `preventDefault` stops.
 */
export function InfoTip({ about, children }: { /** What it explains, for screen readers: "About the research goal". */ about: string; children: string }) {
  const [open, setOpen] = useState(false)
  return (
    <Tooltip delayDuration={0} open={open} onOpenChange={setOpen}>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          size="icon-sm"
          className="shrink-0"
          aria-label={`About the ${about}`}
          onPointerDown={(e) => e.preventDefault()}
          onClick={(e) => {
            e.preventDefault()
            setOpen(true)
          }}
        >
          <Info size={16} className="text-secondary-muted-foreground" aria-hidden />
        </Button>
      </TooltipTrigger>
      {/* 16px from the screen's edges on a phone, wrapping where it doesn't fit (iPhone Safari, 2026-12-31: it touched them). */}
      <TooltipContent collisionPadding={16} className="max-w-[calc(100vw-2rem)] whitespace-normal">{children}</TooltipContent>
    </Tooltip>
  )
}
