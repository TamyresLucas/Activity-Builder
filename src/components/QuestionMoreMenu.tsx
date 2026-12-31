import { useRef, useState, type SyntheticEvent } from 'react'
import { flushSync } from 'react-dom'
import { Button, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger, Tooltip, TooltipContent, TooltipTrigger } from '@discuss-ds/ui'
import { ArrowDown, ArrowUp, CopySimple, DotsThreeVertical, Eye } from '@phosphor-icons/react'

/** Its clicks and keys don't reach the card, which would select the question and open its settings. */
const stop = (e: SyntheticEvent) => e.stopPropagation()

/** What scrolls the study, from a button in it. */
const scrollerOf = (el: HTMLElement) => {
  let box = el.parentElement
  while (box && !/auto|scroll/.test(getComputedStyle(box).overflowY)) box = box.parentElement
  return box
}

interface Props {
  /** 0-based position of the question. */
  index: number
  count: number
  onMove: (toIndex: number) => void
  onDuplicate: () => void
  onDelete: () => void
}

/**
 * Tablets and phones only: a question card's actions behind one icon button like the studies' More menu (Tamy, 2026-12-31). There a question is moved by dragging its tag; Move up and Move down are
 * here because dragging can't be the only way (WCAG 2.5.7). They keep the menu open, to move several places, and the study scrolls with the card so the menu stays under the finger.
 */
export function QuestionMoreMenu({ index, count, onMove, onDuplicate, onDelete }: Props) {
  const button = useRef<HTMLButtonElement>(null)
  const [moved, setMoved] = useState(false)
  const move = (e: Event, by: -1 | 1) => {
    e.preventDefault()
    const top = button.current?.getBoundingClientRect().top
    flushSync(() => {
      setMoved(true)
      onMove(index + by)
    })
    const box = button.current && scrollerOf(button.current)
    if (box && top !== undefined) box.scrollTop += button.current!.getBoundingClientRect().top - top
  }
  return (
    <DropdownMenu onOpenChange={() => setMoved(false)}>
      <Tooltip>
        <TooltipTrigger asChild>
          <DropdownMenuTrigger asChild>
            <Button ref={button} type="button" variant="ghost" size="icon-sm" aria-label={`More for question ${index + 1}`} onClick={stop} onKeyDown={stop}>
              {/* Bold: the regular dots are hard to see beside the other icons. */}
              <DotsThreeVertical size={16} weight="bold" aria-hidden />
            </Button>
          </DropdownMenuTrigger>
        </TooltipTrigger>
        <TooltipContent>More</TooltipContent>
      </Tooltip>
      <DropdownMenuContent align="end" collisionPadding={16} onClick={stop} onKeyDown={stop}>
        <DropdownMenuItem icon={<ArrowUp aria-hidden />} disabled={index === 0} onSelect={(e) => move(e, -1)}>Move up</DropdownMenuItem>
        <DropdownMenuItem icon={<ArrowDown aria-hidden />} disabled={index === count - 1} onSelect={(e) => move(e, 1)}>Move down</DropdownMenuItem>
        <span role="status" className="sr-only">{moved ? `Moved to question ${index + 1} of ${count}` : ''}</span>
        <DropdownMenuSeparator />
        {/* Does nothing yet, as the card's Preview button on desktop. */}
        <DropdownMenuItem icon={<Eye aria-hidden />} disabled>Preview (coming soon)</DropdownMenuItem>
        <DropdownMenuItem icon={<CopySimple aria-hidden />} onSelect={onDuplicate}>Duplicate</DropdownMenuItem>
        <DropdownMenuItem variant="destructive" onSelect={onDelete}>Delete</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
