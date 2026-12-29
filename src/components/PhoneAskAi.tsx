import { useRef, type Ref } from 'react'
import { ClockCounterClockwise, Paperclip } from '@phosphor-icons/react'
import { AskAiInput, Button, EditableTag } from '@discuss-ds/ui'
import type { IntakeFile } from '../ai/intake'
import { quoteName } from '../askAiQuotes'
import { readIntakeFile } from '../lib'

interface Props {
  ref?: Ref<HTMLDivElement>
  draft: string
  onDraftChange: (v: string) => void
  /** The card picked with its Ask AI button, one at a time (Tamy, 2026-12-29): what the next request is about. */
  quotes: { key: string; label: string; comment: string }[]
  onRemoveQuote: (key: string) => void
  /** The file that goes with the message. */
  file: IntakeFile | null
  onFileChange: (file: IntakeFile | null) => void
  /** The AI is answering: nothing can be sent. */
  busy: boolean
  /** Opens the chat over the screen: to send what is in the box, or only to read the conversation. */
  onOpen: (then: 'send' | 'read') => void
}

/**
 * Ask AI on a phone (Tamy, 2026-12-29): the one-line comment box a card's Ask AI opens on a wide window, at the bottom of the screen above the stages ("this one", not the chat's large box).
 * The design system's SelectionComment is that box only as a popover, so this is its AskAiInput, the same pill, in the popover's frame. It shares the chat's draft and selected card.
 * It is written in where it is: only Send opens the chat, where the reply shows, and the history button, to read (Tamy, same day; a tap used to open it).
 */
export function PhoneAskAi({ ref, draft, onDraftChange, quotes, onRemoveQuote, file, onFileChange, busy, onOpen }: Props) {
  const picker = useRef<HTMLInputElement>(null)
  // Shortened when there is no room for it. The X gets a finger-sized area around it.
  const tag = (key: string, name: string, title: string, onRemove: () => void) => (
    <span key={key} role="group" aria-label={name} title={title} className="ml-1 flex min-w-0">
      <EditableTag type="editable" className="min-w-0 [&>button]:relative [&>button]:shrink-0 [&>button]:after:absolute [&>button]:after:-inset-3" onRemove={onRemove}>
        <span className="truncate">{name}</span>
      </EditableTag>
    </span>
  )
  return (
    <div ref={ref} tabIndex={-1} role="group" aria-label="Ask AI" className="shrink-0 bg-background px-4 pt-2 pb-3 outline-none">
      <div className={`border border-border bg-popover p-1.5 shadow-md ${file ? 'rounded-3xl' : 'rounded-full'}`}>
        {/* The file has its own row, so the text being written keeps its room. */}
        {file && <div className="flex pt-1 pb-2 pl-1">{tag('file', file.name, file.name, () => onFileChange(null))}</div>}
        <input
          ref={picker}
          type="file"
          accept=".pdf,.doc,.docx,.txt"
          className="hidden"
          onChange={(e) => {
            const picked = e.target.files?.[0]
            e.target.value = ''
            if (picked) void readIntakeFile(picked).then(onFileChange)
          }}
        />
        {/* One field: Attach and the conversation's history as icons only, the selected card as a tag with its name alone, then the text (Tamy, 2026-12-29). The design system's AskAiInput has no
            place for what comes before the text yet, so the pill's border is drawn here. */}
        <div className="flex items-center rounded-full border border-border bg-surface pl-1.5 focus-within:border-input-accent">
          <Button type="button" variant="ghost" size="icon" className="shrink-0 rounded-full" aria-label="Attach a file" onClick={() => picker.current?.click()}>
            <Paperclip size={20} aria-hidden />
          </Button>
          <Button type="button" variant="ghost" size="icon" className="shrink-0 rounded-full" aria-label="Open the conversation" onClick={() => onOpen('read')}>
            <ClockCounterClockwise size={20} aria-hidden />
          </Button>
          {quotes.map((q) => tag(q.key, quoteName(q.label), q.label, () => onRemoveQuote(q.key)))}
          <AskAiInput
            className="w-26 shrink-0 grow border-0 bg-transparent pl-1.5 shadow-none [&>input]:text-ellipsis"
            value={draft}
            onValueChange={onDraftChange}
            onSubmit={() => onOpen('send')}
            disabled={busy}
            // Short, so it fits beside the icons and the tag.
            placeholder="Ask for changes…"
            aria-label="Message the AI assistant"
          />
        </div>
      </div>
    </div>
  )
}
