import { useState } from 'react'
import { ToastInline } from '@discuss-ds/ui'

const KEY = 'activity-builder:usage-notice:dismissed:v1'

const wasDismissed = () => {
  try {
    return localStorage.getItem(KEY) === '1'
  } catch {
    return false
  }
}

/**
 * On the New activity screen (under the top bar) and at the top of the activity canvas: AI features run on daily usage limits (the usual wording of AI tools: what is limited and that it resets), so reaching one is expected and not a fault. The Info Persistent Message of the design system; closing it is remembered in this browser.
 */
export function UsageNotice({ className = 'px-4 py-2' }: { className?: string }) {
  const [open, setOpen] = useState(() => !wasDismissed())
  if (!open) return null
  const close = () => {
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
      <ToastInline variant="info" onClose={close} closeLabel="Close usage notice" role="note" className="w-full">
        AI features, including the chat and quality checks, have daily usage limits. If you reach the limit, they pause until it resets.
      </ToastInline>
    </div>
  )
}
