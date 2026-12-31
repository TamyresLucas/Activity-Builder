import { useState, type ReactNode } from 'react'
import { Button, Textarea } from '@discuss-ds/ui'
import { PaperPlaneTilt, PencilSimple } from '@phosphor-icons/react'

/**
 * Editing the researcher's last message in a chat (Fiamma's usability test, 2026-11-17; Tamy, 2026-11-20: "yes, allow this", the last message only): a pencil beside Copy opens the message
 * in a box; Send asks again with the new wording (the old reply goes), Cancel leaves it as it was. Shared by the New study chat and the builder chat.
 */
export function useEditLast(onEdit?: (text: string) => void) {
  const [editing, setEditing] = useState<string | null>(null)
  const [text, setText] = useState('')
  const close = () => setEditing(null)
  const send = () => {
    if (!onEdit || !text.trim()) return
    onEdit(text.trim())
    close()
  }
  /** The pencil, for the message that can be edited. */
  const button = (id: string, current: string, enabled: boolean): ReactNode =>
    onEdit && enabled && editing !== id ? (
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="Edit message"
        onClick={() => {
          setEditing(id)
          setText(current)
        }}
      >
        <PencilSimple size={14} />
      </Button>
    ) : null
  /** The box in place of the message while it is edited, or null. */
  const editor = (id: string): ReactNode =>
    editing === id ? (
      <div className="flex w-full min-w-72 flex-col gap-2">
        <Textarea
          autoFocus
          aria-label="Edit your message"
          value={text}
          rows={3}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') close()
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) send()
          }}
        />
        <div className="flex justify-end gap-2">
          <Button size="sm" variant="ghost" onClick={close}>
            Cancel
          </Button>
          <Button size="sm" disabled={!text.trim()} onClick={send}>
            <PaperPlaneTilt size={16} aria-hidden />
            Send
          </Button>
        </div>
      </div>
    ) : null
  return { button, editor }
}
