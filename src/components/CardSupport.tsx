import type { ReactNode } from 'react'

/**
 * A topic card's body with a short support line above it, saying in the chat's plain words what the card holds (Tamy, 2026-11-17: the card titles keep the research terms, and the
 * line ties each one to what the researcher answered). The design system's TopicCard has no support slot and wraps its description in a paragraph, so this is made of spans.
 */
export function withSupport(support: string | undefined, body: ReactNode): ReactNode {
  if (!support) return body
  return (
    <span className="flex flex-col gap-2">
      <span className="text-body-small text-secondary-muted-foreground">{support}</span>
      {body}
    </span>
  )
}
