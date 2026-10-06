import { useEffect, useRef } from 'react'
import { AIMiniAvatar, AIResponseContainer, Button, ChatInput, Timestamp, UserMessageBubble } from '@discuss-ds/ui'
import { Copy } from '@phosphor-icons/react'
import { aiConfigured, type ChatMessage, type ChatStatus } from '../ai/useGeminiChat'

interface Props {
  messages: ChatMessage[]
  status: ChatStatus
  draft: string
  onDraftChange: (v: string) => void
  onSend: (text: string) => void
}

const time = (d: Date) => d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })

export function ChatPanel({ messages, status, draft, onDraftChange, onSend }: Props) {
  const log = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = log.current
    if (el) el.scrollTop = el.scrollHeight
  }, [messages, status])

  const copy = (text: string) => navigator.clipboard?.writeText(text).catch(() => undefined)

  return (
    <aside className="flex w-[580px] shrink-0 flex-col border-r border-border bg-background" aria-label="AI assistant">
      <div ref={log} className="flex flex-1 flex-col gap-6 overflow-y-auto p-6" role="log" aria-live="polite">
        {messages.length === 0 && (
          <AIResponseContainer title="What would you like to change?">
            <p>
              Ask me to add or reword questions, change a question’s type, tighten the research goal, or adjust the target audience.
            </p>
            {!aiConfigured && <p className="mt-2 text-muted-foreground">Set VITE_GEMINI_API_KEY in .env.local to enable the assistant.</p>}
          </AIResponseContainer>
        )}
        {messages.map((m) =>
          m.role === 'user' ? (
            <UserMessageBubble
              key={m.id}
              footer={
                <Timestamp time={time(m.at)} timePosition="before">
                  <Button variant="ghost" size="icon-sm" aria-label="Copy message" onClick={() => copy(m.text)}><Copy size={14} /></Button>
                </Timestamp>
              }
            >
              {m.text}
            </UserMessageBubble>
          ) : (
            <AIResponseContainer
              key={m.id}
              actions={
                <Timestamp time={time(m.at)} timePosition="after">
                  <Button variant="ghost" size="icon-sm" aria-label="Copy reply" onClick={() => copy(m.text)}><Copy size={14} /></Button>
                </Timestamp>
              }
            >
              <p className="whitespace-pre-line">{m.text}</p>
            </AIResponseContainer>
          ),
        )}
        {status !== 'idle' && <AIMiniAvatar status={status} />}
      </div>
      <div className="p-6 pt-0">
        <ChatInput
          value={draft}
          onValueChange={onDraftChange}
          onSubmit={(v) => {
            onSend(v)
            onDraftChange('')
          }}
          placeholder="Add context or ask for changes…"
          aria-label="Message the AI assistant"
          disabled={status !== 'idle'}
        />
      </div>
    </aside>
  )
}
