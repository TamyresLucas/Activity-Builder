import type { SyntheticEvent } from 'react'
import { Button, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, Tooltip, TooltipContent, TooltipTrigger } from '@discuss-ds/ui'
import { CopySimple, DotsThreeVertical, Eye } from '@phosphor-icons/react'

/** Its clicks and keys don't reach the card, which would select the question and open its settings. */
const stop = (e: SyntheticEvent) => e.stopPropagation()

/** Tablets and phones only: a question card's Preview, Duplicate and Delete, behind one icon button like the studies' More menu (Tamy, 2026-12-31). */
export function QuestionMoreMenu({ name, onDuplicate, onDelete }: { /** For a screen reader: "question 2". */ name: string; onDuplicate: () => void; onDelete: () => void }) {
  return (
    <DropdownMenu>
      <Tooltip>
        <TooltipTrigger asChild>
          <DropdownMenuTrigger asChild>
            <Button type="button" variant="ghost" size="icon-sm" aria-label={`More for ${name}`} onClick={stop} onKeyDown={stop}>
              {/* Bold: the regular dots are hard to see beside the other icons. */}
              <DotsThreeVertical size={16} weight="bold" aria-hidden />
            </Button>
          </DropdownMenuTrigger>
        </TooltipTrigger>
        <TooltipContent>More</TooltipContent>
      </Tooltip>
      <DropdownMenuContent align="end" collisionPadding={16} onClick={stop} onKeyDown={stop}>
        {/* Does nothing yet, as the card's Preview button on desktop. */}
        <DropdownMenuItem icon={<Eye aria-hidden />} disabled>Preview (coming soon)</DropdownMenuItem>
        <DropdownMenuItem icon={<CopySimple aria-hidden />} onSelect={onDuplicate}>Duplicate</DropdownMenuItem>
        <DropdownMenuItem variant="destructive" onSelect={onDelete}>Delete</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
