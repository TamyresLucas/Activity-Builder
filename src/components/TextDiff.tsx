/**
 * A change to a text, the way the cards on highlighted words show it: what was written struck through in red, what replaces it in orchid. `tone="success"` is the Optimize card's look (Tamy,
 * 2026-11-05, after Grammarly's): the old words struck in grey, the new ones in the success colour on a soft highlight.
 */
export function TextDiff({ before, after, className = '', tone = 'accent' }: { before: string; after: string; className?: string; tone?: 'accent' | 'success' }) {
  if (tone === 'success')
    return (
      <p className={`min-w-0 break-words whitespace-pre-line text-body-base text-surface-foreground ${className}`}>
        {before.trim() && <s className="text-muted-foreground">{before}</s>}
        {before.trim() && ' '}
        <span className="rounded-xs bg-success-soft px-0.5 font-semibold text-success-soft-foreground">{after}</span>
      </p>
    )
  return (
    <p className={`min-w-0 break-words whitespace-pre-line text-body-base ${className}`}>
      {before.trim() && <s className="text-destructive-foreground">{before}</s>}
      {before.trim() && ' '}
      <span className="font-semibold text-accent-foreground">{after}</span>
    </p>
  )
}
