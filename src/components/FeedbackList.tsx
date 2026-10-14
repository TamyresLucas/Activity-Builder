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

/** What a card shows for one part of itself (its question text, its options, its header …) at one level of seriousness: findings about the same part are read together. */
interface Group {
  key: string
  variant: ReturnType<typeof variantOf>
  findings: Finding[]
}

/** One group per component: the card's parts are told apart by where the fix is (text, options, scale …) and, for welcome and goodbye, header or paragraph. Errors never mix with suggestions. */
const groupByComponent = (findings: Finding[]): Group[] => {
  const groups = new Map<string, Group>()
  for (const f of findings) {
    const variant = variantOf(f)
    const key = `${f.target}|${f.part ?? f.fix}|${variant}`
    const group = groups.get(key) ?? { key, variant, findings: [] }
    group.findings.push(f)
    groups.set(key, group)
  }
  return [...groups.values()]
}

/** The open findings on a card, one Persistent Message per component: what is wrong in the exact words and why it matters, with Dismiss (never on an error) and Fix. */
export function FeedbackList({ findings }: { findings: Finding[] }) {
  const { readOnly, dismiss, apply, edit } = useQuality()
  const [all, setAll] = useState(false)
  if (!findings.length) return null
  const groups = groupByComponent(findings)
  const shown = all ? groups : groups.slice(0, SHOWN)
  return (
    // The card behind selects on click; the buttons here are the only thing a click in this list should do.
    <div className="flex flex-col gap-2 px-2" onClick={(e) => e.stopPropagation()}>
      {shown.map((g) => {
        // A suggestion is applied by Fix; without one, Fix opens the field to edit. When several suggestions rewrite the same text, the first is applied and the rest are offered again.
        const fixable = g.findings.find((f) => f.suggestion)
        return (
          <ToastInline
            key={g.key}
            variant={g.variant}
            data-rule={g.findings.map((f) => f.rule).join(' ')}
            actions={
              !readOnly && (
                <>
                  {g.variant !== 'destructive' && (
                    <Button size="sm" variant="ghost" onClick={() => g.findings.forEach(dismiss)}>
                      Dismiss
                    </Button>
                  )}
                  <Button size="sm" variant="outline" aria-label={fixable?.suggestion ? `Fix: ${fixable.suggestion.label}` : undefined} onClick={() => (fixable ? apply(fixable) : edit(g.findings[0]))}>
                    Fix
                  </Button>
                </>
              )
            }
          >
            {g.findings.map((f) => `${f.headline}${f.detail ? ` ${f.detail}` : ''}`).join(' ')}
          </ToastInline>
        )
      })}
      {groups.length > SHOWN && (
        <div>
          <Button size="sm" variant="ghost" onClick={() => setAll((v) => !v)}>
            {all ? 'Show fewer' : `Show ${groups.length - SHOWN} more`}
          </Button>
        </div>
      )}
    </div>
  )
}
