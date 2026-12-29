import { useRef, type Ref } from 'react'
import { Paperclip } from '@phosphor-icons/react'
import { AskAiInput, Button, QuoteChip } from '@discuss-ds/ui'
import { chatPlaceholder } from '../askAiQuotes'

interface Props {
  ref?: Ref<HTMLDivElement>
  draft: string
  onDraftChange: (v: string) => void
  /** The card picked with its Ask AI button, one at a time (Tamy, 2026-12-29): what the next request is about. */
  quotes: { key: string; label: string; comment: string }[]
  onRemoveQuote: (key: string) => void
  /** Opens the chat over the screen: to write in its box, or to send the draft from it. */
  onOpen: (then: 'write' | 'send') => void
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
      <div className={`flex flex-col gap-1.5 border border-border bg-popover p-1.5 shadow-md ${quotes.length ? 'rounded-3xl' : 'rounded-full'}`}>
        {quotes.map((q) => (
          <QuoteChip key={q.key} className="rounded-full" quote={q.label} hasComment={!!q.comment} removeLabel={`Remove “${q.label}”`} onRemove={() => onRemoveQuote(q.key)} />
        ))}
        {/* Attach is an icon only here (Tamy, 2026-12-29). The design system's AskAiInput has no place for it yet, so it sits over the pill's left end. */}
        <div className="relative">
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
        <Button type="button" variant="ghost" size="icon" className="absolute top-1/2 left-1.5 -translate-y-1/2 rounded-full" aria-label="Attach a file" onClick={() => picker.current?.click()}>
          <Paperclip size={20} aria-hidden />
        </Button>
        <AskAiInput
          className="pl-12 shadow-none"
          value={draft}
          onValueChange={(v) => {
            onDraftChange(v)
            onOpen('write')
          }}
          // A draft left here is sent from the chat (with a file attached there, if any), where its reply shows.
          onSubmit={() => onOpen('send')}
          onClick={() => onOpen('write')}
          placeholder={chatPlaceholder(quotes)}
          aria-label="Message the AI assistant"
        />
        </div>
      </div>
    </div>
  )
}
