import { useState } from 'react'
import { Button } from '@discuss-ds/ui'
import { aiNotesOn } from '../quality/aiNotes'
import { useQuality } from '../quality/QualityContext'
import type { Finding } from '../quality/types'

/**
 * The line above a card's notes when the AI left more than one of them on that card: the label "AI notes" and, at the right, Apply all, which works through that card's AI notes one at a time.
 * Nothing is shown for one note (it has its own Apply) or for none, and not while a translation is shown.
 */
export function AiNotesBar({ findings }: { findings: Finding[] }) {
  const { readOnly, applyAll } = useQuality()
  const [busy, setBusy] = useState(false)
  const notes = aiNotesOn(findings)
  if (notes.length < 2 || readOnly) return null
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
