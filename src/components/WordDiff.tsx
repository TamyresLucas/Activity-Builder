import { wordDiff } from '../wordDiff'

/**
 * A rewording read inline (Tamy, 2026-12-01): removed words crossed out in the destructive foreground, added words in the success foreground, kept words as they are. Shown on the card that
 * holds the text while a review step proposes it, in place of the text, until Apply.
 */
export function WordDiff({ before, after, className }: { before: string; after: string; className?: string }) {
  const parts = wordDiff(before, after)
  return (
    <span className={`block whitespace-pre-line ${className ?? ''}`} aria-label={`Proposed: ${after}. Now: ${before}.`}>
      {parts.map((p, i) => {
        const gap = i > 0 && !p.text.startsWith('\n') && !parts[i - 1].text.endsWith('\n') ? ' ' : ''
        return (
          <span key={i}>
            {gap}
            {p.kind === 'del' ? <del className="text-destructive-foreground">{p.text}</del> : p.kind === 'ins' ? <ins className="text-success-foreground no-underline">{p.text}</ins> : p.text}
          </span>
        )
      })}
    </span>
  )
}
