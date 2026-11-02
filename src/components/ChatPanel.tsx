import { useEffect, useRef, useState } from 'react'
import {
  AIMiniAvatar,
  AIResponseContainer,
  Button,
  ChatChoices,
  ChatInput,
  ChatOption,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
  FileAttachment,
  QuestionTypeIcon,
  Timestamp,
  Toggle,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
  TopicCard,
  UserMessageBubble,
} from '@discuss-ds/ui'
import { CaretDown, Copy, Lightbulb, Minus, Plus, Target, Warning } from '@phosphor-icons/react'
import type { ChatBlock, ChatMessage, ChatStatus, MissingInputs } from '../ai/useGeminiChat'
import type { IntakeFile } from '../ai/intake'
import { PANEL_WIDTH } from './SlidePanel'
import { readIntakeFile } from '../lib'
import { iconType, type SuggestedChange } from '../types'
import { AutoManualSelect } from './AutoManualSelect'
import { AudienceTopicCard } from './AudienceTopicCard'
import { ObjectivesTopicCard } from './ObjectivesTopicCard'
import { RecommendationRow as Row } from './RecommendationRow'

export type ChatLayout = 'floating' | 'sidebar' | 'full'

const LAYOUTS: { value: ChatLayout; label: string }[] = [
  { value: 'floating', label: 'Floating' },
  { value: 'sidebar', label: 'Sidebar' },
  { value: 'full', label: 'Full screen' },
]

/** The view-switcher glyph: a window with the chat's place filled in (a corner, the right half, or all of it). */
function LayoutGlyph({ layout }: { layout: ChatLayout }) {
  return (
    <span className="flex h-4 w-[19px] shrink-0 gap-px rounded-[2px] border border-current p-px" aria-hidden>
      {layout === 'sidebar' && <span className="h-full min-w-px flex-1" />}
      <span className={layout === 'floating' ? 'mt-auto ml-auto h-1.5 w-2 rounded-[1px] bg-current' : layout === 'sidebar' ? 'h-full min-w-px flex-1 rounded-[1.5px] bg-current' : 'h-full w-full rounded-[1px] bg-current'} />
    </span>
  )
}

interface Props {
  messages: ChatMessage[]
  status: ChatStatus
  draft: string
  onDraftChange: (v: string) => void
  onSend: (text: string, file?: IntakeFile | null) => void
  /** Things the AI can do for the researcher right away, shown one per line in a new chat (Fix all issues …). */
  starters?: { title: string; description?: string; onClick: () => void }[]
  /** What the AI does when a request leaves something out: ask the researcher, or fill it in. */
  missing: MissingInputs
  onMissingChange: (v: MissingInputs) => void
  /** The conversations (named after the first request), the one shown, and how to start or switch. */
  conversations: { id: string; title: string }[]
  activeId: string
  onNewConversation: () => void
  onSelectConversation: (id: string) => void
  /** How the chat is shown (floating over the page, as the right side panel, or full screen) and how to change it. */
  layout: ChatLayout
  onLayoutChange: (layout: ChatLayout) => void
  /** Hides the chat (back to the tabs, or a closed column if it was closed before). */
  onCollapse: () => void
  /** Scrolls to and selects a question (by its 1-based number). */
  onSelectQuestion?: (number: number) => void
  /** Creates a suggested question in the activity. */
  /** Replaces a question's wording with the AI's suggestion (only when the researcher asks). */
  onApplySuggestion?: (messageId: string, number: number) => void
  /** The id of the open activity, and the restore of the version before a request the researcher sent (a message with a snapshot of this activity). */
  activityId?: string
  onRestore?: (messageId: string) => void
  onCreateRecommendation?: (messageId: string, item: Extract<ChatBlock, { type: 'recommendations' }>['items'][number]) => void
  /** The improvements the AI suggested for what the researcher wrote, waiting for their answer: listed at the end of the conversation, with the two answers as buttons (they can also say it in the chat). */
  suggestions?: SuggestedChange[]
  onApplySuggestions?: () => void
  onDismissSuggestions?: () => void
}

/** The suggested improvements waiting for an answer: what each changes, how it reads now, the suggestion and why. Nothing is changed until the researcher answers. */
function SuggestionsCard({ changes, busy, onApply, onDismiss }: { changes: SuggestedChange[]; busy: boolean; onApply?: () => void; onDismiss?: () => void }) {
  return (
    <div className="flex flex-col gap-3">
      <TopicCard
        icon={<Lightbulb size={24} aria-hidden />}
        title={`Suggested improvements (${changes.length})`}
        description={
          <span className="flex flex-col gap-3">
            {changes.map((c, i) => (
              <span key={c.id} className="flex flex-col gap-1">
                <span>
                  {i + 1}. {c.label}
                  {c.size === 'minor' ? ' (small fix)' : ''}
                </span>
                <span className="text-muted-foreground">Now: {c.original.replace(/\n/g, ' / ')}</span>
                <span>Suggested: {c.improved.replace(/\n/g, ' / ')}</span>
                <span className="text-muted-foreground">{c.reason}</span>
              </span>
            ))}
          </span>
        }
      />
      <div className="flex flex-wrap gap-2">
        <Button size="sm" disabled={busy} onClick={onApply}>
          Apply all
        </Button>
        <Button size="sm" variant="outline" disabled={busy} onClick={onDismiss}>
          Keep as I wrote it
        </Button>
      </div>
    </div>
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
            note={r.note}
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

export function ChatPanel({ suggestions, onApplySuggestions, onDismissSuggestions, messages, status, draft, onDraftChange, onSend, missing, onMissingChange, conversations, activeId, onNewConversation, onSelectConversation, layout, onLayoutChange, onCollapse, onSelectQuestion, onApplySuggestion, onCreateRecommendation, starters, activityId, onRestore }: Props) {
  const activeTitle = conversations.find((c) => c.id === activeId)?.title ?? 'New AI chat'
  const log = useRef<HTMLDivElement>(null)
  const picker = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<IntakeFile | null>(null)
  useEffect(() => {
    const el = log.current
    if (el) el.scrollTop = el.scrollHeight
  }, [messages, status])

  // Switching or starting a conversation while the AI is working would send its reply to the wrong one.
  const busy = status !== 'idle'
  const copy = (text: string) => navigator.clipboard?.writeText(text).catch(() => undefined)

  return (
    <aside
      className={
        layout === 'sidebar'
          ? 'flex shrink-0 flex-col border-l border-border bg-background'
          : layout === 'floating'
            ? 'absolute right-4 bottom-4 z-20 flex h-[min(640px,calc(100%-2rem))] w-105 max-w-[calc(100%-2rem)] flex-col overflow-hidden rounded-xl border border-border bg-background shadow-lg'
            : 'absolute inset-0 z-20 flex flex-col bg-background'
      }
      style={layout === 'sidebar' ? { width: PANEL_WIDTH } : undefined}
      aria-label="AI assistant"
    >
      <div className={`mx-auto flex min-h-0 w-full flex-1 flex-col ${layout === 'full' ? 'max-w-188' : ''}`}>
      <div className="flex min-w-0 items-center justify-between gap-2 px-4 pt-3">
        {/* The conversation's name takes all the room the controls on the right leave; a name that is too long ends in an ellipsis and shows in full on hover. */}
        <DropdownMenu>
          <Tooltip>
            <TooltipTrigger asChild>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" className="min-w-0 shrink flex-1 justify-between" aria-label={`Switch conversation: ${activeTitle}`}>
                  <span className="min-w-0 flex-1 truncate text-left">{activeTitle}</span>
                  <CaretDown size={16} className="shrink-0" aria-hidden />
                </Button>
              </DropdownMenuTrigger>
            </TooltipTrigger>
            <TooltipContent className="max-w-80 break-words">{activeTitle}</TooltipContent>
          </Tooltip>
          <DropdownMenuContent align="start" className="w-72">
            <DropdownMenuLabel>Conversations</DropdownMenuLabel>
            <DropdownMenuRadioGroup value={activeId} onValueChange={onSelectConversation}>
              {conversations.map((c) => (
                <DropdownMenuRadioItem key={c.id} value={c.id} disabled={busy} title={c.title}>
                  <span className="truncate">{c.title}</span>
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>
        <div className="flex shrink-0 items-center">
          {/* The design system's view-switcher tab as a menu: the glyph shows the current layout. */}
          <DropdownMenu>
            <Tooltip>
              <TooltipTrigger asChild>
                <DropdownMenuTrigger asChild>
                  <Toggle
                    pressed={false}
                    aria-label={`Chat layout: ${LAYOUTS.find((l) => l.value === layout)?.label}`}
                    className="mr-1 h-8 w-[45px] rounded-sm bg-secondary bg-linear-to-r from-overlay-dark-5 to-overlay-dark-5 hover:bg-accent-soft hover:text-accent-soft-foreground data-[state=open]:bg-accent-soft data-[state=open]:text-accent-soft-foreground"
                  >
                    <LayoutGlyph layout={layout} />
                  </Toggle>
                </DropdownMenuTrigger>
              </TooltipTrigger>
              <TooltipContent>Chat layout</TooltipContent>
            </Tooltip>
            <DropdownMenuContent align="end" className="w-48">
              <DropdownMenuLabel>Layout</DropdownMenuLabel>
              <DropdownMenuRadioGroup value={layout} onValueChange={(v) => onLayoutChange(v as ChatLayout)}>
                {LAYOUTS.map((l) => (
                  <DropdownMenuRadioItem key={l.value} value={l.value}>
                    <span className="flex items-center gap-2">
                      <LayoutGlyph layout={l.value} />
                      {l.label}
                    </span>
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="ghost" size="icon-sm" aria-label="New chat" disabled={busy} onClick={onNewConversation}>
                <Plus size={16} aria-hidden />
              </Button>
            </TooltipTrigger>
            <TooltipContent>New chat</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="ghost" size="icon-sm" aria-label="Hide chat" onClick={onCollapse}>
                <Minus size={16} aria-hidden />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Hide chat</TooltipContent>
          </Tooltip>
        </div>
      </div>
      <div ref={log} className="flex flex-1 flex-col gap-6 overflow-y-auto p-6" role="log" aria-live="polite">
        {messages.length === 0 && (
          // A new chat: the greeting and the options sit at the bottom left, one option per line.
          <div className="mt-auto flex flex-col items-start">
            <ChatChoices title="How can I help you today?" className="w-full">
              {(starters ?? []).map((s) => (
                <ChatOption key={s.title} title={s.title} description={s.description} disabled={busy} onClick={s.onClick} />
              ))}
            </ChatChoices>
          </div>
        )}
        {messages.map((m) =>
          m.role === 'user' ? (
            <UserMessageBubble
              key={m.id}
              attachments={m.file && <FileAttachment name={m.file.name} type={m.file.type} />}
              footer={
                <span className="flex items-center gap-2">
                  {/* A request that changed the activity: the version from before it comes back with this button. */}
                  {m.snapshot && onRestore && (
                    <Button variant="ghost" size="sm" disabled={status !== 'idle' || m.snapshot.id !== activityId} onClick={() => onRestore(m.id)}>
                      Restore this version
                    </Button>
                  )}
                  <Timestamp time={time(m.at)} timePosition="before">
                    <Button variant="ghost" size="icon-sm" aria-label="Copy message" onClick={() => copy(m.text)}><Copy size={14} /></Button>
                  </Timestamp>
                </span>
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
                  <AudienceTopicCard text={m.proposal.audience} selection={m.proposal.audienceSelection} />
                  <ObjectivesTopicCard objectives={m.proposal.objectives} />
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
        {suggestions?.length ? <SuggestionsCard changes={suggestions} busy={busy} onApply={onApplySuggestions} onDismiss={onDismissSuggestions} /> : null}
        {status !== 'idle' && <AIMiniAvatar status={status} />}
      </div>
      <div className="p-6 pt-0">
        <input
          ref={picker}
          type="file"
          accept=".pdf,.doc,.docx,.txt"
          className="sr-only"
          tabIndex={-1}
          aria-label="Attach a file"
          onChange={(e) => {
            const picked = e.target.files?.[0]
            e.target.value = ''
            if (picked) void readIntakeFile(picked).then(setFile)
          }}
        />
        <ChatInput
          value={draft}
          onValueChange={onDraftChange}
          onSubmit={(v) => {
            onSend(v, file)
            onDraftChange('')
            setFile(null)
          }}
          addLabel="Attach a file"
          onAdd={() => picker.current?.click()}
          attachments={file && <FileAttachment name={file.name} type={file.type} onRemove={() => setFile(null)} removeLabel={`Remove ${file.name}`} />}
          placeholder="Add context or ask for changes…"
          aria-label="Message the AI assistant"
          disabled={status !== 'idle'}
          trailing={
            <AutoManualSelect
              value={missing}
              onChange={onMissingChange}
              descriptions={{
                manual: 'Asks you about anything missing',
                auto: 'Fills in what is missing and tells you',
              }}
            />
          }
        />
      </div>
      </div>
    </aside>
  )
}
