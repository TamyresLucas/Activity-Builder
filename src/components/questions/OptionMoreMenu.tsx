import { useRef, useState, type SyntheticEvent } from 'react'
import { ArrowDown, ArrowUp, DotsThreeVertical, Plus } from '@phosphor-icons/react'
import { Button, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@discuss-ds/ui'
import { moveInPlace } from '../../moveInPlace'

const stop = (e: SyntheticEvent) => e.stopPropagation()

interface Props {
  /** 1-based place in the list. */
  position: number
  count: number
  onMove: (by: -1 | 1) => void
  onAdd: () => void
  addDisabled?: boolean
  onRemove: () => void
  removeDisabled?: boolean
}

/**
 * Tablets and phones: an answer option's actions behind one ⋮, in place of the design system's Remove and Add buttons, which it always draws (hidden in index.css; Tamy, 2026-12-31). Move up and Move down
 * are here because dragging the option can't be the only way to move it (WCAG 2.5.7); as on a question's menu, they keep it open.
 */
export function OptionMoreMenu({ position, count, onMove, onAdd, addDisabled, onRemove, removeDisabled }: Props) {
  const button = useRef<HTMLButtonElement>(null)
  const [moved, setMoved] = useState(false)
  const move = (e: Event, by: -1 | 1) => {
    e.preventDefault()
    moveInPlace(button.current, () => {
      setMoved(true)
      onMove(by)
    })
  }
  return (
    <DropdownMenu onOpenChange={() => setMoved(false)}>
      <DropdownMenuTrigger asChild>
        <Button ref={button} type="button" variant="ghost" size="icon-sm" aria-label={`More for option ${position}`} onClick={stop} onKeyDown={stop}>
          <DotsThreeVertical size={16} weight="bold" aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" collisionPadding={16} onClick={stop} onKeyDown={stop}>
        <DropdownMenuItem icon={<ArrowUp aria-hidden />} disabled={position === 1} onSelect={(e) => move(e, -1)}>Move up</DropdownMenuItem>
        <DropdownMenuItem icon={<ArrowDown aria-hidden />} disabled={position === count} onSelect={(e) => move(e, 1)}>Move down</DropdownMenuItem>
        <span role="status" className="sr-only">{moved ? `Moved to option ${position} of ${count}` : ''}</span>
        <DropdownMenuSeparator />
        <DropdownMenuItem icon={<Plus aria-hidden />} disabled={addDisabled} onSelect={onAdd}>Add option below</DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" disabled={removeDisabled} onSelect={onRemove}>Delete option</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
