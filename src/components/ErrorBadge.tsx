import { Tag } from '@discuss-ds/ui'
import { FEATURES } from '../features'
import { useQuality } from '../quality/QualityContext'
import { IconTip } from './IconTip'

/**
 * The red "N errors" badge on a question card (errors only; Tamy, 2026-11-06). Clicking it opens the question's first error in the Optimize tab. It has no pop-up on hover; on hover it takes the design system's dark overlay (Tamy, 2026-11-06).
 */
export function ErrorBadge({ count, number, target, messages = [] }: { count: number; number: number; target: string; /** What each error says: shown on hover while Optimize is off. */ messages?: string[] }) {
  const quality = useQuality()
  const word = count === 1 ? 'error' : 'errors'
  // With Optimize off (`FEATURES.qualityCheck`, 2026-11-13) there is nowhere to open: hovering the badge says what is wrong.
  if (!FEATURES.qualityCheck)
    return (
      <IconTip label={messages.join(' ') || `${count} ${word}`}>
        <span tabIndex={0} aria-label={`${count} ${word} on question ${number}: ${messages.join(' ')}`} className="rounded-sm">
          <Tag variant="destructive">
            {count} {word}
          </Tag>
        </span>
      </IconTip>
    )
  return (
    <button type="button" aria-label={`${count} ${word} on question ${number}: show in Optimize`} className="group cursor-pointer rounded-sm" onClick={() => quality.showNotes(target)}>
      <Tag variant="destructive" className="group-hover:bg-linear-to-r group-hover:from-overlay-destructive-20 group-hover:to-overlay-destructive-20">
        {count} {word}
      </Tag>
    </button>
  )
}
