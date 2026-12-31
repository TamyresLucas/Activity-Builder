import { useLayoutEffect, useRef, useState, type Ref } from 'react'
import { ArrowUp, ClockCounterClockwise, Paperclip } from '@phosphor-icons/react'
import { Button, EditableTag, Textarea } from '@discuss-ds/ui'
import type { IntakeFile } from '../ai/intake'
import { quoteName } from '../askAiQuotes'
import { readIntakeFile } from '../lib'

interface Props {
  ref?: Ref<HTMLDivElement>
  draft: string
  onDraftChange: (v: string) => void
  /** The card picked with a tap (a question, the welcome or the goodbye; Tamy, 2026-12-31) or its Ask AI button, one at a time (Tamy, 2026-12-29): what the next request is about. */
  quotes: { key: string; label: string; comment: string }[]
  onRemoveQuote: (key: string) => void
  /** The file that goes with the message. */
  file: IntakeFile | null
  onFileChange: (file: IntakeFile | null) => void
  /** The AI is answering: nothing can be sent. */
  busy: boolean
  /** Opens the chat, over the screen or on a tablet beside the study: to send what is in the box, or only to read the conversation. */
  onOpen: (then: 'send' | 'read') => void
}

/**
 * Ask AI on a phone (Tamy, 2026-12-29), and at the bottom of the study's column on a tablet (Tamy, 2026-12-30): the one-line comment box a card's Ask AI opens on a wide window, at the bottom of the screen ("this one", not the chat's large box).
 * The design system's SelectionComment is that box only as a popover, whose outer frame is left out here to save space (Tamy, same day), so this is its look, the AskAiInput pill, made of the system's Textarea and Buttons: AskAiInput has one line and no place for the icons and the tag. It shares the chat's draft and selected card.
 * It is written in where it is: only Send opens the chat, where the reply shows, and the history button, to read (Tamy, same day; a tap used to open it).
 * It floats over the study, which scrolls under it, with a shadow rising from the bottom of the screen between the two (Tamy, same day; it used to cut the study off).
 * With a card selected or a file attached, or once the text outgrows its line, the text goes above and the icons, the tag and Send in a row below it (Tamy, same day).
 */
export function PhoneAskAi({ ref, draft, onDraftChange, quotes, onRemoveQuote, file, onFileChange, busy, onOpen }: Props) {
  const picker = useRef<HTMLInputElement>(null)
  const box = useRef<HTMLFormElement>(null)
  const field = useRef<HTMLTextAreaElement>(null)
  // The length at which the text outgrew the one line: shorter than that, it goes back to one line and is measured again.
  const [longAt, setLongAt] = useState<number | null>(null)
  const stacked = quotes.length > 0 || !!file || (longAt !== null && draft.length >= longAt)
  useLayoutEffect(() => {
    const el = field.current
    if (!el || stacked) return
    if (draft && el.scrollHeight > el.clientHeight + 1) setLongAt(draft.length)
  }, [draft, stacked])
  // Notices and toasts sit above the box, however tall it is (`--phone-ask-ai`, read in App.tsx); what scrolls under it ends with room for it (`--phone-ask-ai-room`).
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const root = document.documentElement
    const observer = new ResizeObserver(() => {
      root.style.setProperty('--phone-ask-ai', `${el.offsetHeight}px`)
      // Its height and the space below it, plus 8px, so the last card doesn't touch it. Not its place on the screen, which moves while the page eases in.
      root.style.setProperty('--phone-ask-ai-room', `${el.offsetHeight + parseFloat(getComputedStyle(el.parentElement!).paddingBottom) + 8}px`)
    })
    observer.observe(el)
    return () => {
      observer.disconnect()
      root.style.removeProperty('--phone-ask-ai')
      root.style.removeProperty('--phone-ask-ai-room')
    }
  }, [])
  const filled = draft.trim() !== ''
  const send = () => {
    if (filled && !busy) onOpen('send')
  }
  // Shortened when there is no room for it. The X gets a finger-sized area around it.
  const tag = (key: string, name: string, title: string, onRemove: () => void) => (
    <span key={key} role="group" aria-label={name} title={title} className="ml-1 flex min-w-0">
      <EditableTag type="editable" className="min-w-0 [&>button]:relative [&>button]:shrink-0 [&>button]:after:absolute [&>button]:after:-inset-3" onRemove={onRemove}>
        <span className="truncate">{name}</span>
      </EditableTag>
    </span>
  )
  return (
    <div ref={ref} tabIndex={-1} role="group" aria-label="Ask AI" className="phone-ask-ai pointer-events-none absolute inset-x-0 bottom-0 z-30 px-4 pt-10 pb-[max(0.75rem,env(safe-area-inset-bottom))] outline-none">
      <span role="status" className="sr-only">{quotes.length > 0 ? `Asking about ${quotes.map((q) => quoteName(q.label)).join(', ')}` : ''}</span>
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
      {/* The text, Attach and history as icons only, the selected card as a tag with its name alone, then Send (Tamy, 2026-12-29). One line, or stacked: the text above, the rest in a row below.
          The same text area in both, so the on-screen keyboard stays open when the box changes. */}
      <form
        ref={box}
        className={`pointer-events-auto grid items-center border border-border bg-surface p-1.5 shadow-md focus-within:border-input-accent ${stacked ? 'grid-cols-[minmax(0,1fr)_auto] rounded-2xl' : 'grid-cols-[auto_minmax(0,1fr)_auto] rounded-full'}`}
        onSubmit={(e) => {
          e.preventDefault()
          send()
        }}
      >
        {/* The file has its own row, so the text being written keeps its room. */}
        {file && <div className="col-span-2 flex pt-0.5 pb-1.5">{tag('file', file.name, file.name, () => onFileChange(null))}</div>}
        <Textarea
          ref={field}
          rows={1}
          className={`resize-none rounded-none border-0 bg-transparent shadow-none outline-none focus:ring-0 focus-visible:ring-0 focus-visible:outline-none ${
            stacked ? 'col-span-2 mb-1 max-h-32 min-h-9 px-1.5 py-1' : 'order-2 h-7 min-h-7 overflow-hidden py-0 pr-0 pl-1'
          } ${stacked || draft ? '' : 'text-nowrap text-ellipsis'}`}
          value={draft}
          onChange={(e) => onDraftChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return
            e.preventDefault()
            send()
          }}
          enterKeyHint="send"
          disabled={busy}
          placeholder="Ask for changes…"
          aria-label="Message the AI assistant"
        />
        <div className={`flex min-w-0 items-center ${stacked ? '' : 'order-1'}`}>
          <Button type="button" variant="ghost" size="icon" className="shrink-0 rounded-full" aria-label="Attach a file" onClick={() => picker.current?.click()}>
            <Paperclip size={20} aria-hidden />
          </Button>
          <Button type="button" variant="ghost" size="icon" className="shrink-0 rounded-full" aria-label="Open the conversation" onClick={() => onOpen('read')}>
            <ClockCounterClockwise size={20} aria-hidden />
          </Button>
          {quotes.map((q) => tag(q.key, quoteName(q.label), q.label, () => onRemoveQuote(q.key)))}
        </div>
        <Button
          type="submit"
          variant={filled ? 'default' : 'outline'}
          size="icon"
          className={`order-3 ml-1.5 shrink-0 rounded-full ${filled ? '' : 'disabled:border-border disabled:text-muted-foreground disabled:opacity-100'}`}
          aria-label="Send"
          disabled={busy || !filled}
        >
          <ArrowUp size={16} aria-hidden />
        </Button>
      </form>
    </div>
  )
}
