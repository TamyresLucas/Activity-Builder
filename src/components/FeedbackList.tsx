import { useState } from 'react'
import { Button, Tag, ToastInline } from '@discuss-ds/ui'
import { useQuality } from '../quality/QualityContext'
import type { Finding, Impact } from '../quality/types'

/** How a finding looks (the Persistent Message variants): errors red, content mistakes that make the activity wrong for respondents (high impact, like text about the wrong topic) amber, and the quiet grey for everything else: suggestions and text slips (typos, formatting, placeholders, scripted lead-ins). */
const variantOf = (f: Finding) => (f.category === 'error' ? 'destructive' : f.category === 'content' && f.impact === 'high' ? 'warning' : 'neutral')

const IMPACT_LABEL: Record<Exclude<Impact, 'none'>, string> = { high: 'High impact', medium: 'Medium impact', low: 'Low impact' }

/** The tag in a card's header: its worst open issue. */
export function WorstTag({ worst }: { worst: 'error' | Exclude<Impact, 'none'> | null }) {
  if (!worst) return null
  if (worst === 'error') return <Tag variant="destructive">Must fix</Tag>
  return <Tag variant={worst === 'high' ? 'warning' : 'default'}>{IMPACT_LABEL[worst]}</Tag>
}

const SHOWN = 3

/** The open findings on a card, one Persistent Message each: what is wrong in the exact words and why it matters, with Dismiss (never on an error) and Fix. */
export function FeedbackList({ findings }: { findings: Finding[] }) {
  const { readOnly, dismiss, apply, edit } = useQuality()
  const [all, setAll] = useState(false)
  if (!findings.length) return null
  const shown = all ? findings : findings.slice(0, SHOWN)
  return (
    // The card behind selects on click; the buttons here are the only thing a click in this list should do.
    <div className="flex flex-col gap-2 px-2" onClick={(e) => e.stopPropagation()}>
      {shown.map((f) => (
        <ToastInline
          key={f.key}
          variant={variantOf(f)}
          data-rule={f.rule}
          actions={
            !readOnly && (
              <>
                {f.category !== 'error' && (
                  <Button size="sm" variant="ghost" onClick={() => dismiss(f)}>
                    Dismiss
                  </Button>
                )}
                {/* A suggestion is applied by Fix; without one, Fix opens the field to edit. */}
                <Button size="sm" variant="outline" aria-label={f.suggestion ? `Fix: ${f.suggestion.label}` : undefined} onClick={() => (f.suggestion ? apply(f) : edit(f))}>
                  Fix
                </Button>
              </>
            )
          }
        >
          {f.headline}
          {f.detail ? ` ${f.detail}` : ''}
        </ToastInline>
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
