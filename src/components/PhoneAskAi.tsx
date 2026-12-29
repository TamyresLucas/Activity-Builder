import { useRef, type Ref } from 'react'
import { ClockCounterClockwise, Paperclip } from '@phosphor-icons/react'
import { AskAiInput, Button, EditableTag } from '@discuss-ds/ui'
import { quoteName } from '../askAiQuotes'

interface Props {
  ref?: Ref<HTMLDivElement>
  draft: string
  onDraftChange: (v: string) => void
  /** The card picked with its Ask AI button, one at a time (Tamy, 2026-12-29): what the next request is about. */
  quotes: { key: string; label: string; comment: string }[]
  onRemoveQuote: (key: string) => void
  /** Opens the chat over the screen: to write in its box, to send the draft from it, or only to read the conversation. */
  onOpen: (then: 'write' | 'send' | 'read') => void
  /** A file was picked with Attach: the chat opens with it in its box. */
  onAttach: (file: File) => void
}

/**
 * Ask AI on a phone (Tamy, 2026-12-29): the one-line comment box a card's Ask AI opens on a wide window, at the bottom of the screen above the stages ("this one", not the chat's large box).
 * The design system's SelectionComment is that box only as a popover, so this is its AskAiInput, the same pill, in the popover's frame. It shares the chat's draft and selected card.
 * A tap on it, or typing in it, opens the chat over the screen with the text carried on in the chat's box. Reaching it with the keyboard doesn't, so Tab can pass it by.
 */
export function PhoneAskAi({ ref, draft, onDraftChange, quotes, onRemoveQuote, onOpen, onAttach }: Props) {
  const picker = useRef<HTMLInputElement>(null)
  return (
    <div ref={ref} tabIndex={-1} role="group" aria-label="Ask AI" className="shrink-0 bg-background px-4 pt-2 pb-3 outline-none">
      <div className="rounded-full border border-border bg-popover p-1.5 shadow-md">
        <input
          ref={picker}
          type="file"
          accept=".pdf,.doc,.docx,.txt"
          className="hidden"
          onChange={(e) => {
            const picked = e.target.files?.[0]
            e.target.value = ''
            if (picked) onAttach(picked)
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
          {quotes.map((q) => (
            // Shortened when a very small phone has no room for it. The X gets a finger-sized area around it.
            <span key={q.key} role="group" aria-label={quoteName(q.label)} title={q.label} className="ml-1 flex min-w-0">
              <EditableTag type="editable" className="min-w-0 [&>button]:relative [&>button]:shrink-0 [&>button]:after:absolute [&>button]:after:-inset-3" onRemove={() => onRemoveQuote(q.key)}>
                <span className="truncate">{quoteName(q.label)}</span>
              </EditableTag>
            </span>
          ))}
          <AskAiInput
            className="w-26 shrink-0 grow border-0 bg-transparent pl-1.5 shadow-none [&>input]:text-ellipsis"
            value={draft}
            onValueChange={(v) => {
              onDraftChange(v)
              onOpen('write')
            }}
            // A draft left here is sent from the chat (with a file attached there, if any), where its reply shows.
            onSubmit={() => onOpen('send')}
            onClick={() => onOpen('write')}
            // Short, so it fits beside the icons and the tag.
            placeholder="Ask for changes…"
            aria-label="Message the AI assistant"
          />
        </div>
      </div>
    </div>
  )
}
