import { useState } from 'react'
import { ToastInline } from '@discuss-ds/ui'
import { formatReset, useAiLimit } from '../ai/availability'

/**
 * Shown only once every model has used its allowance for the day: the warning, with when AI is available again. It comes back every time (closing it only hides it until the page is
 * reloaded). There is no notice about the limits before that.
 */
export function UsageNotice({ className = 'px-4 py-2' }: { className?: string }) {
  const resetAt = useAiLimit()
  const [seen, setSeen] = useState(true)
  if (resetAt === null || !seen) return null
  return (
    // A click here must not deselect the card behind it on the canvas.
    <div className={className} onClick={(e) => e.stopPropagation()}>
      <ToastInline variant="warning" onClose={() => setSeen(false)} closeLabel="Close usage notice" role="alert" className="w-full">
        {`You’ve reached the daily AI limit. AI features will be available again on ${formatReset(resetAt)}.`}
      </ToastInline>
    </div>
  )
}
