import { useState } from 'react'
import { Button, Tag } from '@discuss-ds/ui'
import { useQuality } from '../quality/QualityContext'
import type { Finding, Impact } from '../quality/types'

/** The label on a finding: how seriously to take it (the spec's "Must fix", "Check this" and "Could improve"). */
export function FindingTag({ finding }: { finding: Finding }) {
  if (finding.category === 'error') return <Tag variant="destructive">Must fix</Tag>
  if (finding.category === 'content') return <Tag variant="warning">Check this</Tag>
  return <Tag variant="default">Could improve</Tag>
}

const IMPACT_LABEL: Record<Exclude<Impact, 'none'>, string> = { high: 'High impact', medium: 'Medium impact', low: 'Low impact' }

/** The tag in a card's header: its worst open issue. */
export function WorstTag({ worst }: { worst: 'error' | Exclude<Impact, 'none'> | null }) {
  if (!worst) return null
  if (worst === 'error') return <Tag variant="destructive">Must fix</Tag>
  return <Tag variant={worst === 'high' ? 'warning' : 'default'}>{IMPACT_LABEL[worst]}</Tag>
}

const SHOWN = 3

/** The open findings on a card: what is wrong in the exact words, why it matters, and one clear action. Errors can't be dismissed. */
export function FeedbackList({ findings }: { findings: Finding[] }) {
  const { readOnly, dismiss, apply, edit } = useQuality()
  const [all, setAll] = useState(false)
  if (!findings.length) return null
  const shown = all ? findings : findings.slice(0, SHOWN)
  return (
    // The card behind selects on click; the buttons here are the only thing a click in this list should do.
    <div className="flex flex-col gap-3 px-2" onClick={(e) => e.stopPropagation()}>
      {shown.map((f) => (
        <div key={f.key} className="flex flex-col gap-1.5" data-rule={f.rule}>
          <div className="flex items-start gap-2">
            <span className="shrink-0">
              <FindingTag finding={f} />
            </span>
            <p className="min-w-0 text-body-small text-surface-foreground">{f.headline}</p>
          </div>
          {f.detail && <p className="text-ui-caption text-secondary-muted-foreground">{f.detail}</p>}
          {!readOnly && (
            <div className="flex flex-wrap items-center gap-1">
              {f.suggestion && (
                <Button size="sm" variant="outline" onClick={() => apply(f)}>
                  {f.suggestion.label}
                </Button>
              )}
              <Button size="sm" variant="ghost" onClick={() => edit(f)}>
                Edit
              </Button>
              {f.category !== 'error' && (
                <Button size="sm" variant="ghost" onClick={() => dismiss(f)}>
                  Dismiss
                </Button>
              )}
            </div>
          )}
        </div>
      ))}
      {findings.length > SHOWN && (
        <div>
          <Button size="sm" variant="ghost" onClick={() => setAll((v) => !v)}>
            {all ? 'Show fewer' : `Show ${findings.length - SHOWN} more`}
          </Button>
        </div>
      )}
    </div>
  )
}
