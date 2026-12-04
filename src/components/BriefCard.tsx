import type { ReactNode } from 'react'
import { QuestionCard } from '@discuss-ds/ui'

/** The support line each brief card shows under its title, the same in the chat and in the builder's Summary. */
export const BRIEF_SUPPORT = {
  goal: 'What you want to learn, and why',
  audience: 'Who you want to interview',
  objectives: 'The topics you want to find out about',
} as const

/**
 * The research goal, audience profile or learning objectives as a card in a chat message, in the Summary card's design (Tamy, 2026-12-04: "replace these cards with the new card design of
 * research goal"): the title in the card heading style, a one-line support text, then the text. Read only: it is edited in the Summary. Replaces the design system's TopicCard here.
 */
export function BriefCard({ title, support, badge, className, children }: { title: string; support?: string; badge?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <QuestionCard className={`flex w-full flex-col gap-0 rounded-xl border border-border p-0 ${className ?? ''}`}>
      <div className="flex flex-col gap-2 p-4">
        <p className="flex items-center gap-2 text-body-section text-surface-foreground">
          {title}
          {badge}
        </p>
        {support && <p className="-mt-1 truncate text-body-small text-secondary-muted-foreground" title={support}>{support}</p>}
        <div className="text-body-base text-surface-foreground">{children}</div>
      </div>
    </QuestionCard>
  )
}

/** A bulleted list in a brief card, as the Summary's learning objectives show at rest. */
export function BriefBullets({ lines }: { lines: string[] }) {
  return (
    <ul className="flex flex-col gap-2">
      {lines.map((line, i) => (
        <li key={`${i}-${line}`} className="flex items-start gap-2">
          <span className="w-[18px] shrink-0 text-center" aria-hidden>•</span>
          <span className="min-w-0 flex-1">{line}</span>
        </li>
      ))}
    </ul>
  )
}

/** A bullet of the assistant's reply that says what a brief card shows ("- **Who:** …", "- **Topics:** …"). */
const CARD_BULLET = /^\s*[-*•]\s+\*\*(?:who|audience|audience profile|topics|objectives|learning objectives|goal|research goal)\s*:?\*\*:?\s.*$/i

/**
 * The reply without the bullets the brief cards under it repeat (Tamy, 2026-12-04: "with the cards, you dont need the bullet list saying who and topics"). Other bullets (the device,
 * a link) stay, and so does the rest of the text.
 */
export function withoutCardBullets(text: string): string {
  return text
    .split('\n')
    .filter((line) => !CARD_BULLET.test(line))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}
