import { useState } from 'react'
import { ToastInline } from '@discuss-ds/ui'
import { formatReset, useAiLimit } from '../ai/availability'

const KEY = 'activity-builder:usage-notice:dismissed:v1'

const wasDismissed = () => {
  try {
    return localStorage.getItem(KEY) === '1'
  } catch {
    return false
  }
}

/**
 * AI features run on daily usage limits (the usual wording of AI tools: what is limited and that it resets), so reaching one is expected and not a fault. The
 * Info Persistent Message of the design system; closing it is remembered in this browser. Once every model has used its allowance for the day it becomes the
 * warning, with when AI is available again; that one comes back every time (closing it only hides it until the page is reloaded).
 */
export function UsageNotice({ className = 'px-4 py-2' }: { className?: string }) {
  const resetAt = useAiLimit()
  const [open, setOpen] = useState(() => !wasDismissed())
  const [limitSeen, setLimitSeen] = useState(true)
  const limited = resetAt !== null
  if (limited ? !limitSeen : !open) return null
  const close = () => {
    if (limited) return setLimitSeen(false)
    setOpen(false)
    try {
      localStorage.setItem(KEY, '1')
    } catch {
      /* storage can be blocked: the notice just comes back next time */
    }
  }
  return (
    // A click here must not deselect the card behind it on the canvas.
    <div className={className} onClick={(e) => e.stopPropagation()}>
      <ToastInline variant={limited ? 'warning' : 'info'} onClose={close} closeLabel="Close usage notice" role={limited ? 'alert' : 'note'} className="w-full">
        {limited
          ? `You’ve reached the daily AI limit. AI features will be available again on ${formatReset(resetAt)}.`
          : 'AI features, including the chat and quality checks, have daily usage limits. If you reach the limit, they pause until it resets.'}
      </ToastInline>
    </div>
  )
}
