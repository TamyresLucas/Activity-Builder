import { useEffect, useRef } from 'react'
import {
  AIMiniAvatar,
  AIResponseContainer,
  Button,
  ChatInput,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
  FileAttachment,
  QuestionTypeIcon,
  Timestamp,
  TopicCard,
  UserMessageBubble,
} from '@discuss-ds/ui'
import { CaretDown, Copy, Lightbulb, Sidebar, Target, Users, Warning, X } from '@phosphor-icons/react'
import type { ChatBlock, ChatMessage, ChatStatus, MissingInputs } from '../ai/useGeminiChat'
import { iconType } from '../types'

interface Props {
  messages: ChatMessage[]
  status: ChatStatus
  draft: string
  onDraftChange: (v: string) => void
  onSend: (text: string) => void
  /** What the AI does when a request leaves something out: ask the researcher, or fill it in. */
  missing: MissingInputs
  onMissingChange: (v: MissingInputs) => void
  /** Closes the chat and shows the outline again. */
  onClose?: () => void
  /** Collapses the right column. */
  onCollapse?: () => void
  /** Scrolls to and selects a question (by its 1-based number). */
  onSelectQuestion?: (number: number) => void
  /** Creates a suggested question in the activity. */
  /** Replaces a question's wording with the AI's suggestion (only when the researcher asks). */
  onApplySuggestion?: (messageId: string, number: number) => void
  onCreateRecommendation?: (messageId: string, item: Extract<ChatBlock, { type: 'recommendations' }>['items'][number]) => void
}

/** A row under an AI reply, styled like the question navigation rows: type icon, text and an optional action. */
function Row({ icon, text, note, onClick, action, tone }: { icon: React.ReactNode; text: string; note?: string; onClick?: () => void; action?: React.ReactNode; tone?: 'error' | 'quality' }) {
  return (
    <div className={`flex items-center gap-2 rounded-md border bg-surface py-2 pr-1 pl-2 ${tone === 'error' ? 'border-destructive-soft-border' : 'border-border'}`}>
      <button type="button" onClick={onClick} disabled={!onClick} className="flex min-w-0 flex-1 items-start gap-2 text-left text-body-small text-surface-foreground">
        <span className="mt-0.5 shrink-0">{icon}</span>
        <span className="flex min-w-0 flex-col">
          <span className={onClick ? 'line-clamp-2' : ''}>{text}</span>
          {note && <span className={`whitespace-pre-line text-ui-caption ${tone === 'error' ? 'text-destructive-foreground' : 'text-secondary-muted-foreground'}`}>{note}</span>}
        </span>
      </button>
      {action}
    </div>
  )
}

const MISSING: { value: MissingInputs; label: string; description: string }[] = [
  { value: 'ask', label: 'Ask me', description: 'When a request leaves something out, the AI asks you to define it before changing anything.' },
  { value: 'infer', label: 'Infer missing inputs', description: 'The AI fills in what is missing itself and tells you what it assumed.' },
]

/** The pill beside the send button: how the AI handles what a request leaves out. */
function MissingSelect({ value, onChange }: { value: MissingInputs; onChange: (v: MissingInputs) => void }) {
  const current = MISSING.find((m) => m.value === value) ?? MISSING[0]
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" className="rounded-full" aria-label={`Missing inputs: ${current.label}`}>
          {current.label} <CaretDown size={16} aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent side="top" align="end" className="w-72">
        <DropdownMenuRadioGroup value={value} onValueChange={(v) => onChange(v as MissingInputs)}>
          {MISSING.map((m) => (
            <DropdownMenuRadioItem key={m.value} value={m.value}>
              <span className="flex flex-col">
                <span>{m.label}</span>
                <span className="text-ui-caption text-secondary-muted-foreground">{m.description}</span>
              </span>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

const time = (d: Date) => d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })

function Blocks({
  message,
  onSelectQuestion,
  onCreate,
  onApply,
}: {
  message: ChatMessage
  onSelectQuestion?: Props['onSelectQuestion']
  onCreate?: Props['onCreateRecommendation']
  onApply?: Props['onApplySuggestion']
}) {
  const render = (block: ChatBlock, index: number) =>
    block.type === 'issues' ? (
      <div key={index} className="flex flex-col gap-2">
        {block.items.map((i) => (
          <Row
            key={i.number}
            tone={i.tone}
            icon={i.tone === 'error' ? <Warning size={16} className="text-destructive-foreground" aria-hidden /> : <Lightbulb size={16} weight="duotone" className="text-accent-foreground" aria-hidden />}
            text={`Question ${i.number}: ${i.text}`}
            note={i.suggestion ? `${i.note}\nSuggested wording: “${i.suggestion}”` : i.note}
            onClick={onSelectQuestion ? () => onSelectQuestion(i.number) : undefined}
            action={
              i.suggestion ? (
                <Button size="sm" variant="outline" disabled={i.applied} onClick={() => onApply?.(message.id, i.number)}>
                  {i.applied ? 'Applied' : 'Apply'}
                </Button>
              ) : undefined
            }
          />
        ))}
      </div>
    ) : (
      <div key={index} className="flex flex-col gap-2">
        {block.items.map((r) => (
          <Row
            key={r.id}
            icon={<QuestionTypeIcon type={iconType(r.kind)} size={16} aria-hidden />}
            text={r.text}
            action={
              <Button size="sm" disabled={r.added} onClick={() => onCreate?.(message.id, r)}>
                {r.added ? 'Added' : 'Create'}
              </Button>
            }
          />
        ))}
      </div>
    )
  return <>{message.blocks?.map(render)}</>
}

export function ChatPanel({ messages, status, draft, onDraftChange, onSend, missing, onMissingChange, onClose, onCollapse, onSelectQuestion, onApplySuggestion, onCreateRecommendation }: Props) {
  const log = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = log.current
    if (el) el.scrollTop = el.scrollHeight
  }, [messages, status])

  const copy = (text: string) => navigator.clipboard?.writeText(text).catch(() => undefined)

  return (
    <aside className="flex w-[419px] shrink-0 flex-col border-l border-border bg-background" aria-label="AI assistant">
      {(onClose || onCollapse) && (
        <div className="flex items-center justify-between px-4 pt-3">
          {onClose ? (
            <Button variant="ghost" size="icon" aria-label="Close chat" onClick={onClose}>
              <X size={18} aria-hidden />
            </Button>
          ) : (
            <span />
          )}
          {onCollapse && (
            <Button variant="ghost" size="icon" aria-label="Hide side panel" onClick={onCollapse}>
              <Sidebar size={20} mirrored aria-hidden />
            </Button>
          )}
        </div>
      )}
      <div ref={log} className="flex flex-1 flex-col gap-6 overflow-y-auto p-6" role="log" aria-live="polite">
        {messages.length === 0 && (
          <AIResponseContainer title="What would you like to change?">
            <p>
              Ask me to add or reword questions, change a question’s type, tighten the research goal, or adjust the target audience.
            </p>
          </AIResponseContainer>
        )}
        {messages.map((m) =>
          m.role === 'user' ? (
            <UserMessageBubble
              key={m.id}
              attachments={m.file && <FileAttachment name={m.file.name} type={m.file.type} />}
              footer={
                <Timestamp time={time(m.at)} timePosition="before">
                  <Button variant="ghost" size="icon-sm" aria-label="Copy message" onClick={() => copy(m.text)}><Copy size={14} /></Button>
                </Timestamp>
              }
            >
              <span className="whitespace-pre-line">{m.text}</span>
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
              {m.proposal && (
                <div className="mt-4 flex flex-col gap-3">
                  <TopicCard icon={<Target size={24} aria-hidden />} title="Research Goal" description={m.proposal.goal} />
                  <TopicCard icon={<Users size={24} aria-hidden />} title="Target Audience" description={m.proposal.audience} />
                  {m.after && <p>{m.after}</p>}
                </div>
              )}
              {m.blocks && (
                <div className="mt-4 flex flex-col gap-3">
                  <Blocks message={m} onSelectQuestion={onSelectQuestion} onCreate={onCreateRecommendation} onApply={onApplySuggestion} />
                </div>
              )}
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
          trailing={<MissingSelect value={missing} onChange={onMissingChange} />}
        />
      </div>
    </aside>
  )
}
