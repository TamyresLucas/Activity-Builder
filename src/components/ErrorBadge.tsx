import { Tag } from '@discuss-ds/ui'
import { useQuality } from '../quality/QualityContext'

/**
 * The red "N errors" badge on a question card (errors only; Tamy, 2026-11-06). Clicking it opens the question's first error in the Optimize tab. It has no pop-up on hover; on hover it takes the design system's dark overlay (Tamy, 2026-11-06).
 */
export function ErrorBadge({ count, number, target }: { count: number; number: number; target: string }) {
  const quality = useQuality()
  const word = count === 1 ? 'error' : 'errors'
  return (
    <button type="button" aria-label={`${count} ${word} on question ${number}: show in Optimize`} className="group cursor-pointer rounded-sm" onClick={() => quality.showNotes(target)}>
      <Tag variant="destructive" className="group-hover:bg-linear-to-r group-hover:from-overlay-destructive-20 group-hover:to-overlay-destructive-20">
        {count} {word}
      </Tag>
    </button>
  )
}
