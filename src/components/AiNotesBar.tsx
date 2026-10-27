import { useState } from 'react'
import { Button } from '@discuss-ds/ui'
import { aiNotesOn, isAiNote } from '../quality/aiNotes'
import { inlineMarks } from '../quality/inline'
import { groupByComponent } from './FeedbackList'
import { useQuality } from '../quality/QualityContext'
import type { Finding } from '../quality/types'

/**
 * The line above a card's notes when the AI left more than one of them on that card: the label "AI notes" and, at the right, Apply all, which works through that card's AI notes one at a time.
 * Nothing is shown for one note (it has its own Apply) or for none, and not while a translation is shown.
 */
/**
 * How many AI notes a card shows, as the researcher sees them: each card in its list (notes about the same part are one card) and each highlight on its text (notes on the same words are one
 * popup). The line above the notes is only for two or more of these.
 */
export function aiNoteUnits(listed: Finding[], findings: Finding[], texts: { text: string; pick: (f: Finding) => boolean }[]): number {
  const marks = texts.reduce((n, t) => n + inlineMarks(findings, t.text, t.pick).filter((m) => m.findings.some(isAiNote)).length, 0)
  return groupByComponent(aiNotesOn(listed)).length + marks
}

export function AiNotesBar({ findings, units }: { findings: Finding[]; units?: number }) {
  const { readOnly, applyAll } = useQuality()
  const [busy, setBusy] = useState(false)
  const notes = aiNotesOn(findings)
  if ((units ?? notes.length) < 2 || readOnly) return null
  return (
    // The card behind selects on click; this line only does what its button says.
    <div className="flex items-center justify-between gap-2 px-2 pb-1" onClick={(e) => e.stopPropagation()}>
      <span className="text-ui-label text-surface-foreground">AI notes</span>
      <Button
        size="sm"
        variant="outline"
        disabled={busy}
        aria-busy={busy}
        onClick={() => {
          setBusy(true)
          void applyAll(notes[0].target).finally(() => setBusy(false))
        }}
      >
        {busy ? 'Applying…' : 'Apply all'}
      </Button>
    </div>
  )
}
