import type { Ref } from 'react'
import { AskAiInput, QuoteChip } from '@discuss-ds/ui'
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
}

/**
 * Ask AI on a phone (Tamy, 2026-12-29): the one-line comment box a card's Ask AI opens on a wide window, at the bottom of the screen above the stages ("this one", not the chat's large box).
 * The design system's SelectionComment is that box only as a popover, so this is its AskAiInput, the same pill, in the popover's frame. It shares the chat's draft and selected card.
 * A tap on it, or typing in it, opens the chat over the screen with the text carried on in the chat's box. Reaching it with the keyboard doesn't, so Tab can pass it by.
 */
export function PhoneAskAi({ ref, draft, onDraftChange, quotes, onRemoveQuote, onOpen }: Props) {
  return (
    <div ref={ref} tabIndex={-1} role="group" aria-label="Ask AI" className="shrink-0 bg-background px-4 pt-2 pb-3 outline-none">
      <div className={`flex flex-col gap-1.5 border border-border bg-popover p-1.5 shadow-md ${quotes.length ? 'rounded-3xl' : 'rounded-full'}`}>
        {quotes.map((q) => (
          <QuoteChip key={q.key} className="rounded-full" quote={q.label} hasComment={!!q.comment} removeLabel={`Remove “${q.label}”`} onRemove={() => onRemoveQuote(q.key)} />
        ))}
        <AskAiInput
          className="pl-3 shadow-none"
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
  )
}
