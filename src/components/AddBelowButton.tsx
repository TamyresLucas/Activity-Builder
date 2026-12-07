import { Plus } from '@phosphor-icons/react'
import { Button } from '@discuss-ds/ui'

/**
 * "Add question" under the hovered card, centred in the gap between it and the next card (Tamy, 2026-12-04: it was a "+" icon in the card's right-hand controls; a regular-size
 * outline button; small size since Tamy, 2026-12-07). The area covers the whole gap and is inside the card's hover group, so moving onto the button keeps the card hovered; it takes no clicks while hidden.
 * Centred on the card, not on its right-hand controls column. The canvas leaves a 40px gap between cards for it (4px above and below), so showing it moves
 * nothing (Tamy, 2026-12-07; before, the hovered card grew a bottom margin).
 */
export function AddBelowButton({ label, onAdd }: { label: string; onAdd: () => void }) {
  return (
    <div className="pointer-events-none absolute top-full right-10 left-0 z-10 flex h-10 items-center justify-center group-hover/ask:pointer-events-auto group-data-[hovered]/ask:pointer-events-auto group-focus-within/ask:pointer-events-auto">
      <Button
        type="button"
        variant="outline"
        size="sm"
        aria-label={label}
        onClick={(e) => {
          e.stopPropagation()
          onAdd()
        }}
        className="opacity-0 transition-opacity group-hover/ask:opacity-100 group-data-[hovered]/ask:opacity-100 group-focus-within/ask:opacity-100 focus-visible:opacity-100"
      >
        <Plus size={16} aria-hidden /> Add question
      </Button>
    </div>
  )
}
