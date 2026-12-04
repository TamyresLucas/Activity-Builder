import { Plus } from '@phosphor-icons/react'
import { Button } from '@discuss-ds/ui'

/**
 * "Add question" under the hovered card, centred in the 24px gap between it and the next card (Tamy, 2026-12-04: it was a "+" icon in the card's right-hand controls). It sits over
 * the gap, so the cards never move; it is inside the card's hover group, so moving onto it keeps the card hovered. Centred on the card, not on its right-hand controls column.
 */
export function AddBelowButton({ label, onAdd }: { label: string; onAdd: () => void }) {
  return (
    <div className="pointer-events-none absolute top-full right-10 left-0 z-10 mt-3 flex -translate-y-1/2 justify-center">
      <Button
        type="button"
        variant="outline"
        size="sm"
        aria-label={label}
        onClick={(e) => {
          e.stopPropagation()
          onAdd()
        }}
        className="pointer-events-auto opacity-0 transition-opacity group-hover/ask:opacity-100 group-data-[hovered]/ask:opacity-100 group-focus-within/ask:opacity-100 focus-visible:opacity-100"
      >
        <Plus size={16} aria-hidden /> Add question
      </Button>
    </div>
  )
}
