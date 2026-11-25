import { Button } from '@discuss-ds/ui'
import { Paperclip } from '@phosphor-icons/react'

/**
 * Attach a file, as a paperclip with the word "Attach" beside the chat's Send button (Tamy and Zolin, 2026-11-16: in the usability tests nobody clicked the design system's "+" button to
 * attach a file). The design system's ChatInput draws only a "+", so its add button is left off and this goes in its `trailing` slot. Move it into ChatInput if the design system gets an
 * attach icon option. It sits at the left of the row, Send at the right (Tamy, 2026-11-16): `mr-auto` pushes it away from Send in ChatInput's right-aligned trailing row. No negative margin:
 * the button stays inside its row (Tamy, 2026-11-16).
 */
/** `label` names what to attach where the chat asks for something specific (the New study chat: "Attach a brief", Tamy, 2026-11-25); the builder's chat keeps "Attach". */
export function AttachButton({ onClick, disabled, label = 'Attach' }: { onClick: () => void; disabled?: boolean; label?: string }) {
  return (
    // As tall as Send (40px, the design system's md size), with the sm button's proportions scaled by the same 1.25 (padding 10 to 12px, gap 4 to 5px, icon 16 to 20px), and round like Send (Tamy, 2026-11-16).
    <Button type="button" variant="ghost" size="md" className="mr-auto gap-1.25 rounded-full px-3" aria-label={label === 'Attach' ? 'Attach a file' : label} onClick={onClick} disabled={disabled}>
      <Paperclip size={20} aria-hidden /> {label}
    </Button>
  )
}
