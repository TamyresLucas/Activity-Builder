/** A change to a text, the way the cards on highlighted words show it: what was written struck through in red, what replaces it in orchid. */
export function TextDiff({ before, after, className = '' }: { before: string; after: string; className?: string }) {
  return (
    <p className={`min-w-0 break-words whitespace-pre-line text-body-base ${className}`}>
      {before.trim() && <s className="text-destructive-foreground">{before}</s>}
      {before.trim() && ' '}
      <span className="font-semibold text-accent-foreground">{after}</span>
    </p>
  )
}
