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
 * Under the top bar on every screen: AI features run on daily usage limits (the usual wording of AI tools: what is limited, that it resets, what keeps
 * working), so reaching one is expected and not a fault. The Info Persistent Message of the design system; closing it is remembered in this browser.
 */
export function UsageNotice() {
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
    <div className="px-4 py-2">
      <ToastInline variant="info" onClose={close} closeLabel="Close usage notice" role="note" className="w-full">
        AI features have daily usage limits. If you reach the limit, they pause until it resets. Editing and checks keep working.
      </ToastInline>
    </div>
  )
}
