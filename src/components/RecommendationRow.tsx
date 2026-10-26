import type { ReactNode } from 'react'

/** One line of a recommendation or a message in a list: an icon, the text (a question the AI recommends, a thing to fix), a note under it and the action beside it (Create, Apply). Used in the chat and on the learning objectives. */
export function RecommendationRow({ icon, text, note, onClick, action, tone }: { icon: ReactNode; text: string; note?: string; onClick?: () => void; action?: ReactNode; tone?: 'error' | 'quality' }) {
  return (
    <div className={`flex items-center gap-2 rounded-md border bg-surface py-2 pr-1 pl-2 ${tone === 'error' ? 'border-destructive-soft-border' : 'border-border'}`}>
      <button type="button" onClick={onClick} disabled={!onClick} className="flex min-w-0 flex-1 items-start gap-2 text-left text-body-small text-surface-foreground">
        <span className="mt-0.5 shrink-0">{icon}</span>
        <span className="flex min-w-0 flex-col">
          <span className={onClick ? 'line-clamp-2' : ''}>{text}</span>
          {note && <span className={`whitespace-pre-line text-ui-caption ${tone === 'error' ? 'text-destructive-foreground' : 'text-secondary-muted-foreground'}`}>{note}</span>}
        </span>
      </button>
      {action}
    </div>
  )
}
