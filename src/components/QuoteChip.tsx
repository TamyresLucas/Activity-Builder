import { Badge, Button } from '@discuss-ds/ui'
import { ArrowBendUpLeft, X } from '@phosphor-icons/react'

/**
 * What the next chat message is about, above the chat box: the item picked with Ask AI or the text selected, in quotes, with "With reply" when a comment came with it, as Claude shows a quoted
 * reply (Tamy, 2026-12-02). A local component until the design system's QuoteChip is released (`/ds-change`); then this file goes.
 */
export function QuoteChip({ quote, hasComment, onRemove }: { quote: string; hasComment?: boolean; onRemove: () => void }) {
  return (
    <span className="flex max-w-full min-w-0 items-center gap-2 rounded-lg bg-background py-1 pr-1 pl-2.5 text-body-small text-surface-foreground">
      <ArrowBendUpLeft size={14} aria-hidden className="shrink-0 text-secondary-muted-foreground" />
      <span className="min-w-0 truncate">“{quote}”</span>
      {hasComment && <Badge type="secondary">With reply</Badge>}
      <Button type="button" variant="ghost" size="icon-sm" aria-label={`Remove “${quote}”`} onClick={onRemove}>
        <X size={14} aria-hidden />
      </Button>
    </span>
  )
}
