import { Button } from '@discuss-ds/ui'
import { Paperclip } from '@phosphor-icons/react'

/**
 * Attach a file, as a paperclip with the word "Attach" beside the chat's Send button (Tamy and Zolin, 2026-11-16: in the usability tests nobody clicked the design system's "+" button to
 * attach a file). The design system's ChatInput draws only a "+", so its add button is left off and this goes in its `trailing` slot. Move it into ChatInput if the design system gets an
 * attach icon option.
 */
export function AttachButton({ onClick, disabled }: { onClick: () => void; disabled?: boolean }) {
  return (
    <Button type="button" variant="ghost" size="sm" aria-label="Attach a file" onClick={onClick} disabled={disabled}>
      <Paperclip size={16} aria-hidden /> Attach
    </Button>
  )
}
