import { useState } from 'react'
import { Button } from '@discuss-ds/ui'
import { Check } from '@phosphor-icons/react'
import { fixableOn } from '../quality/aiNotes'
import { inlineMarks } from '../quality/inline'
import { groupByComponent } from './FeedbackList'
import { useQuality } from '../quality/QualityContext'
import type { Finding } from '../quality/types'

/**
 * How many notes a card shows, as the researcher sees them: each card in its list (notes about the same part are one card) and each highlight on its text (notes on the same words are one
 * popup), whether the AI wrote them or a built-in check did. The line above the notes is only for two or more of these.
 */
export function noteUnits(listed: Finding[], findings: Finding[], texts: { text: string; pick: (f: Finding) => boolean }[]): number {
  const marks = texts.reduce((n, t) => n + inlineMarks(findings, t.text, t.pick).length, 0)
  return groupByComponent(listed).length + marks
}

/**
 * The line above a card's notes when it has more than one: the label "Quality check" (the same word as the Run quality check button and the Quality stat: the notes are what the check found, from
 * the AI and from the built-in checks) and, at the right, Fix all, which works through them one at a time (not the ones that remove the card itself). Nothing is shown for one note (it has its own
 * button) or for none, and not while a translation is shown.
 */
export function QualityCheckBar({ findings, units }: { findings: Finding[]; units?: number }) {
  const { readOnly, applyAll } = useQuality()
  const [busy, setBusy] = useState(false)
  const fixable = fixableOn(findings)
  if ((units ?? findings.length) < 2 || !fixable.length || readOnly) return null
  return (
    // The card behind selects on click; this line only does what its button says.
    <div className="flex items-center justify-between gap-2 px-2 pb-1" onClick={(e) => e.stopPropagation()}>
      <span className="text-ui-label text-surface-foreground">Quality check</span>
      <Button
        size="sm"
        variant="outline"
        disabled={busy}
        aria-busy={busy}
        onClick={() => {
          setBusy(true)
          void applyAll(fixable[0].target).finally(() => setBusy(false))
        }}
      >
        <Check size={16} aria-hidden />
        {busy ? 'Applying…' : 'Apply all'}
      </Button>
    </div>
  )
}
