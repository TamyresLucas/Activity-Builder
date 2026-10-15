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

/** Where each component sits on its card, top to bottom: a message's header comes before its paragraph, a question's text before its options and its settings. */
const POSITION: Record<string, number> = { title: 0, body: 1, text: 0, welcome: 1, goodbye: 1, kind: 2, options: 3, scale: 4, probes: 5, context: 6, structure: 7 }
const positionOf = (g: Group) => (POSITION[g.findings[0].part ?? g.findings[0].fix] ?? 9) + (g.findings[0].option !== undefined ? (g.findings[0].option + 1) / 100 : 0)

/** The first sentence of a message: the finding's own summary when it is alone, otherwise one that sums up the component (a poorly written title, question, option list …). */
const ISSUE_SUMMARY: Record<string, string> = {
  title: 'Problems with the title.',
  body: 'Problems with the message.',
  text: 'Problems with the question.',
  options: 'Problems with the answer options.',
  context: 'Problems with the Context for AI.',
}
/** A recommendation is framed as something to improve; an issue as something that is wrong. */
const RECOMMENDATION_SUMMARY: Record<string, string> = {
  title: 'Improve title wording.',
  body: 'Improve message wording.',
  text: 'Improve question wording.',
  options: 'Improve answer options.',
  context: 'Improve the Context for AI.',
}
const summaryOf = (g: Group) => {
  if (g.findings.length === 1) return g.findings[0].summary
  const part = g.findings[0].part ?? g.findings[0].fix
  return (g.variant === 'destructive' ? ISSUE_SUMMARY : RECOMMENDATION_SUMMARY)[part] ?? (g.variant === 'destructive' ? 'Several problems to fix.' : 'Several things to improve.')
}

/** Within one message the broader best-practice recommendations come first, then the specific fixes to the wording (placeholders, scripted lead-ins, formatting slips). */
const SPECIFIC_FIXES = new Set(['CNT-2', 'CNT-6', 'CNT-7'])

/** One group per component: the card's parts are told apart by where the fix is (text, options, scale …) and, for welcome and goodbye, header or paragraph. Errors never mix with suggestions. */
const groupByComponent = (findings: Finding[]): Group[] => {
  const groups = new Map<string, Group>()
  for (const f of findings) {
    const variant = variantOf(f)
    // Each answer option has its own message.
    const key = `${f.target}|${f.part ?? f.fix}|${variant}|${f.option ?? ''}`
    const group = groups.get(key) ?? { key, variant, findings: [] }
    group.findings.push(f)
    groups.set(key, group)
  }
  // Messages follow the order of what they are about; within one component the more serious come first (the findings arrive sorted that way).
  for (const g of groups.values()) g.findings.sort((a, b) => Number(SPECIFIC_FIXES.has(a.rule)) - Number(SPECIFIC_FIXES.has(b.rule)))
  return [...groups.values()].sort((a, b) => positionOf(a) - positionOf(b))
}

/** The open findings on a card, one Persistent Message per component: what is wrong in the exact words and why it matters, with Dismiss (never on an error) and Fix. */
export function FeedbackList({ findings }: { findings: Finding[] }) {
  const { readOnly, dismiss, fix } = useQuality()
  const [all, setAll] = useState(false)
  // The message the AI is working on (it takes a few seconds).
  const [busy, setBusy] = useState<string | null>(null)
  if (!findings.length) return null
  const groups = groupByComponent(findings)
  const shown = all ? groups : groups.slice(0, SHOWN)
  return (
    // The card behind selects on click; the buttons here are the only thing a click in this list should do.
    <div className="flex flex-col gap-2 px-2" onClick={(e) => e.stopPropagation()}>
      {shown.map((g) => {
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
                  {/* An error is fixed; a recommendation is applied (or, when there is no ready rewording, edited). */}
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy !== null}
                    aria-busy={busy === g.key}
                    onClick={() => {
                      setBusy(g.key)
                      void fix(g.findings).finally(() => setBusy(null))
                    }}
                  >
                    {busy === g.key ? (g.variant === 'destructive' ? 'Fixing…' : 'Applying…') : g.variant === 'destructive' ? 'Fix' : 'Apply'}
                  </Button>
                </>
              )
            }
          >
            {/* One very short first sentence in the label style and the foreground colour, then what is wrong, finding by finding. */}
            <span className="text-ui-label text-surface-foreground">{summaryOf(g)} </span>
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
