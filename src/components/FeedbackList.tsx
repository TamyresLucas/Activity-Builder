import { useState } from 'react'
import { Button, Tag, ToastInline } from '@discuss-ds/ui'
import { QuestionTypeIcon } from '@discuss-ds/ui'
import { useQuality } from '../quality/QualityContext'
import { RecommendationRow } from './RecommendationRow'
import type { Finding, Impact } from '../quality/types'

/** How a finding looks (the Persistent Message variants), by severity: Blocking red, Warning amber, Advisory the quiet grey. */
const variantOf = (f: Finding) => (f.severity === 'blocking' ? 'destructive' : f.severity === 'warning' ? 'warning' : 'neutral')

/** The tag in a card's header: its worst open issue. Only an error (Must fix) or a high-impact issue is tagged; medium and low impact are not. */
export function WorstTag({ worst }: { worst: 'error' | Exclude<Impact, 'none'> | null }) {
  if (worst === 'error') return <Tag variant="destructive">Must fix</Tag>
  if (worst === 'high') return <Tag variant="warning">High impact</Tag>
  return null
}

const SHOWN = 3

/** What a card shows for one part of itself (its question text, its options, its header …) at one level of seriousness: findings about the same part are read together. */
export interface Group {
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

/** Within one message the broader best-practice recommendations come first, then the specific fixes to the wording (scripted lead-ins). */
const SPECIFIC_FIXES = new Set(['CNT-6'])

/** One group per component: the card's parts are told apart by where the fix is (text, options, scale …) and, for welcome and goodbye, header or paragraph. Errors never mix with suggestions. The learning objectives are the exception: one message per recommendation. */
export const groupByComponent = (findings: Finding[]): Group[] => {
  const groups = new Map<string, Group>()
  for (const f of findings) {
    const variant = variantOf(f)
    // Each answer option has its own message, and so does each recommendation on the learning objectives (a topic with no question, two questions to combine, questions not linked): they are about different things.
    const key = f.target === 'objectives' ? `objectives|${f.key}` : `${f.target}|${f.part ?? f.fix}|${variant}|${f.option ?? ''}`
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
        // A question the AI recommends adding (for a learning objective no question covers) is shown the way the recommendations in the chat are: the question, what it is for, and Create.
        const recommended = g.findings.length === 1 ? g.findings[0].addQuestion : undefined
        if (recommended)
          return (
            <RecommendationRow
              key={g.key}
              actionsPlacement="bottom"
              icon={<QuestionTypeIcon type="open-end" size={16} aria-hidden />}
              text={recommended.text}
              // Why the AI recommends it, then the learning objective it is for.
              note={[g.findings[0].headline, g.findings[0].detail].filter(Boolean).join('\n')}
              action={
                !readOnly && (
                  <div className="flex shrink-0 gap-1">
                    <Button size="sm" variant="ghost" onClick={() => dismiss(g.findings[0])}>
                      Dismiss
                    </Button>
                    <Button
                      size="sm"
                      disabled={busy !== null}
                      aria-busy={busy === g.key}
                      onClick={() => {
                        setBusy(g.key)
                        void fix(g.findings).finally(() => setBusy(null))
                      }}
                    >
                      {busy === g.key ? 'Creating…' : 'Create'}
                    </Button>
                  </div>
                )
              }
            />
          )
        return (
          <ToastInline
            key={g.key}
            variant={g.variant}
            // Dismiss, Apply and Fix sit under the text: the messages are long and wrap, and a row of buttons beside them squeezes the words.
            actionsPlacement="bottom"
            // Recommendations go without the info icon for now.
            className={g.variant === 'neutral' ? '[&>svg:first-child]:hidden' : undefined}
            data-rule={g.findings.map((f) => f.rule).join(' ')}
            actions={
              !readOnly && (
                // Under the text, at its right edge.
                <div className="flex w-full justify-end gap-2">
                  {g.variant !== 'destructive' && (
                    <Button size="sm" variant="ghost" onClick={() => g.findings.forEach(dismiss)}>
                      Dismiss
                    </Button>
                  )}
                  {/* An error is fixed; a recommendation is applied (or, when there is no ready rewording, edited). A finding about the interview as a whole (its completion time) has no card to fix or rewording to apply: only Dismiss. */}
                  {g.findings.some((f) => f.target !== 'interview') && (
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
                  )}
                </div>
              )
            }
          >
            {/* One very short first sentence in the label style and the foreground colour, then what is wrong, finding by finding. */}
            {/* Severity is shown by colour (red Blocking, amber Warning, grey Advisory) and by the card's header tag (Must fix, High impact), not by a label here. */}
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
