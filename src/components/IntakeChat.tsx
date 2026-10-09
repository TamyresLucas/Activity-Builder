import { useEffect, useRef, useState } from 'react'
import {
  AIMiniAvatar,
  Button,
  Field,
  FileAttachment,
  RadioGroup,
  RadioGroupFieldItem,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Timestamp,
  TopicCard,
  UserMessageBubble,
} from '@discuss-ds/ui'
import { ArrowClockwise, ArrowUp, Copy, Target, ThumbsDown, ThumbsUp, Users } from '@phosphor-icons/react'
import type { ConfirmedSettings, Proposal } from '../ai/intake'
import type { IntakeMessage, IntakeStatus } from '../ai/useIntake'
import { InferredTag } from './InferredTag'
import { METHODS } from '../methods'
import { DEFAULT_OPTIONS, LANGUAGES } from '../options'
import { RESEARCH_METHOD_LABELS, type ResearchMethod } from '../types'

interface Props {
  messages: IntakeMessage[]
  status: IntakeStatus
  /** Why the AI couldn't answer the last message (nothing is made up in its place). */
  error: string | null
  onSend: (text: string) => void
  onRegenerate: () => void
  /** The research method picked so far (the chat then asks to confirm settings). */
  method: ResearchMethod | null
  proposal: Proposal | null
  onChooseMethod: (method: ResearchMethod) => void
  /** The researcher confirmed the high-impact settings: the activity can be built. */
  onConfirmSettings: (settings: ConfirmedSettings) => void
  /** The settings were confirmed and the activity is being built (a short pause before the builder opens). */
  building: boolean
}

/**
 * After the method is chosen and before the builder opens, the AI asks about the settings with the biggest impact (language and,
 * for an AI interview, video recording) instead of applying defaults silently. What the AI inferred is pre-selected and tagged.
 */
function SettingsConfirmation({ method, proposal, onConfirm }: { method: ResearchMethod; proposal: Proposal | null; onConfirm: (s: ConfirmedSettings) => void }) {
  const asksVideo = METHODS[method].options.recordVideo
  const proposedLanguage = proposal?.settings.language
  const proposedVideo = proposal?.settings.recordVideo
  const [language, setLanguage] = useState(proposedLanguage?.value ?? DEFAULT_OPTIONS.language)
  const [video, setVideo] = useState<'video' | 'audio'>(proposedVideo?.value ? 'video' : 'audio')

  return (
    <div className="flex flex-col gap-4">
      <p className="text-body-base text-surface-foreground">
        Before I build your {RESEARCH_METHOD_LABELS[method]} activity, please confirm the settings that have the biggest impact on how it runs.
      </p>
      <div className="flex flex-col gap-5 rounded-xl border border-border bg-surface p-4">
        <Field
          label={<span className="flex items-center gap-2">Language{proposedLanguage && !proposedLanguage.stated && <InferredTag />}</span>}
          description="The language your activity is written in. Required for text and transcript processing."
        >
          {(control) => (
            <Select value={language} onValueChange={setLanguage}>
              <SelectTrigger {...control}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {LANGUAGES.map((l) => (
                  <SelectItem key={l.value} value={l.value}>{l.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </Field>
        {asksVideo && (
          <RadioGroup aria-label="Record video" value={video} onValueChange={(v) => setVideo(v as 'video' | 'audio')}>
            <span className="flex items-center gap-2 text-ui-label text-surface-foreground">Record video{proposedVideo && !proposedVideo.stated && <InferredTag />}</span>
            <RadioGroupFieldItem value="video" label="Yes, the respondent will be visible on video" />
            <RadioGroupFieldItem value="audio" label="No, record audio-only" />
          </RadioGroup>
        )}
        <div>
          <Button onClick={() => onConfirm({ language, ...(asksVideo ? { recordVideo: video === 'video' } : {}) })}>Confirm and continue</Button>
        </div>
      </div>
    </div>
  )
}

const METHOD_CHOICES: { value: ResearchMethod; label: string; description: string }[] = [
  {
    value: 'ai-interview',
    label: 'AI Interview',
    description:
      'An AI moderator conducts one-on-one interviews with participants in real time — asking follow-up questions, probing deeper on responses, and adapting the conversation based on your research script.',
  },
  {
    value: 'live-interview',
    label: 'Live Interview',
    description: 'Talk to respondents directly in a meeting room built especially for qualitative research. Invite Observers and save moments as they happen.',
  },
  {
    value: 'self-paced',
    label: 'Self-Paced',
    description: 'Respondents answer your questions on their own time, with text, choices, ratings and uploads. No moderator needed.',
  },
]

const time = (d: Date) => d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })

/** The conversation that confirms the research goal and target audience, ending in the choice of research method. */
export function IntakeChat({ messages, status, error, onSend, onRegenerate, method, proposal, onChooseMethod, onConfirmSettings, building }: Props) {
  const [draft, setDraft] = useState('')
  const [rating, setRating] = useState<Record<string, 'up' | 'down' | undefined>>({})
  const log = useRef<HTMLDivElement>(null)
  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight })
  }, [messages, status, method, error, building])

  const copy = (text: string) => navigator.clipboard?.writeText(text).catch(() => undefined)
  const send = () => {
    if (!draft.trim() || status !== 'idle') return
    onSend(draft)
    setDraft('')
  }
  const lastAi = [...messages].reverse().find((m) => m.role === 'ai')
  /** The AI still needs details about the questions: it confirms the goal and audience, and offers the methods, only after they are answered. */
  const pending = lastAi?.proposal?.clarifications[0]
  const awaitingAnswers = !!pending

  return (
    <main className="flex min-h-0 flex-1 justify-center px-6 py-4">
      <div className="flex min-h-0 w-full max-w-188 flex-col gap-8">
        <div ref={log} className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto py-4" role="log" aria-live="polite">
          {messages.map((m) =>
            m.role === 'user' ? (
              <div key={m.id} className="flex justify-end">
                <UserMessageBubble
                  className="max-w-125"
                  attachments={m.file && <FileAttachment name={m.file.name} type={m.file.type} />}
                  footer={
                    <Timestamp time={time(m.at)} timePosition="before">
                      <Button variant="ghost" size="icon-sm" aria-label="Copy message" onClick={() => copy(m.text)}>
                        <Copy size={14} />
                      </Button>
                    </Timestamp>
                  }
                >
                  {m.text}
                </UserMessageBubble>
              </div>
            ) : (
              <div key={m.id} className="flex flex-col gap-4">
                <p className="text-body-base text-surface-foreground">{m.proposal?.intro ?? m.text}</p>
                {m.proposal && m.proposal.clarifications.length === 0 && (
                  <>
                    <TopicCard icon={<Target size={24} aria-hidden />} title="Research Goal" description={m.proposal.goal} />
                    <TopicCard icon={<Users size={24} aria-hidden />} title="Target Audience" description={m.proposal.audience} />
                    <p className="text-body-base text-surface-foreground">{m.proposal.outro}</p>
                  </>
                )}
                <Timestamp time={time(m.at)} timePosition="after">
                  <Button variant="ghost" size="icon-sm" aria-label="Copy reply" onClick={() => copy(`${m.proposal?.goal ?? ''}\n${m.proposal?.audience ?? ''}`)}>
                    <Copy size={14} />
                  </Button>
                  <Button variant="ghost" size="icon-sm" aria-label="Good reply" aria-pressed={rating[m.id] === 'up'} onClick={() => setRating((r) => ({ ...r, [m.id]: r[m.id] === 'up' ? undefined : 'up' }))}>
                    <ThumbsUp size={14} weight={rating[m.id] === 'up' ? 'fill' : 'regular'} />
                  </Button>
                  <Button variant="ghost" size="icon-sm" aria-label="Bad reply" aria-pressed={rating[m.id] === 'down'} onClick={() => setRating((r) => ({ ...r, [m.id]: r[m.id] === 'down' ? undefined : 'down' }))}>
                    <ThumbsDown size={14} weight={rating[m.id] === 'down' ? 'fill' : 'regular'} />
                  </Button>
                  {m.id === lastAi?.id && (
                    <Button variant="ghost" size="icon-sm" aria-label="Ask again" disabled={status !== 'idle' || building} onClick={onRegenerate}>
                      <ArrowClockwise size={14} />
                    </Button>
                  )}
                </Timestamp>
              </div>
            ),
          )}
          {status !== 'idle' && <AIMiniAvatar status="thinking" />}
          {building && <AIMiniAvatar status="thinking" label="Building your activity..." />}
          {error && status === 'idle' && (
            <div role="alert" className="flex flex-col items-start gap-3 rounded-xl border border-border bg-surface p-4 text-body-base text-surface-foreground">
              <p>{error} Nothing was changed. Please try again in a moment.</p>
              <Button variant="outline" onClick={onRegenerate}>
                <ArrowClockwise size={16} aria-hidden />
                Try again
              </Button>
            </div>
          )}
          {method && !awaitingAnswers && !building && status === 'idle' && <SettingsConfirmation key={method} method={method} proposal={proposal} onConfirm={onConfirmSettings} />}
        </div>

        <div className="overflow-hidden rounded-[34px] border border-border bg-surface shadow-md">
          {pending && (
            <>
              <p className="border-b border-border px-6 pt-5 pb-4 text-body-section text-surface-foreground">{pending.question}</p>
              {/* Picking an answer sends it, exactly as if the researcher had typed it. */}
              {pending.choices?.map((c) => (
                <button
                  key={`${c.label}-${c.description ?? ''}`}
                  type="button"
                  disabled={status !== 'idle' || building}
                  onClick={() => onSend(c.description ? `${c.label}: ${c.description}` : c.label)}
                  className="flex w-full flex-col gap-1 border-b border-border px-6 pt-3 pb-4 text-left transition-colors hover:bg-accent-soft disabled:pointer-events-none disabled:opacity-50"
                >
                  <span className="text-ui-label text-surface-foreground">{c.label}</span>
                  {c.description && <span className="text-body-small text-secondary-muted-foreground">{c.description}</span>}
                </button>
              ))}
            </>
          )}
          {proposal && !awaitingAnswers && (
            <>
              <p className="border-b border-border px-6 pt-5 pb-4 text-body-section text-surface-foreground">If everything is correct, please choose your research method.</p>
              {/* Choosing a method brings up the settings to confirm; confirming them opens the builder. */}
              <RadioGroup aria-label="Research method" value={method ?? ''} onValueChange={(v) => onChooseMethod(v as ResearchMethod)} className="gap-0">
                {METHOD_CHOICES.map((c) => (
                  <div key={c.value} className="border-b border-border px-6 pt-3 pb-4">
                    <RadioGroupFieldItem value={c.value} label={c.label} description={c.description} disabled={status !== 'idle' || building} />
                  </div>
                ))}
              </RadioGroup>
            </>
          )}
          <div className="flex flex-col gap-3 px-6 py-4">
            <textarea
              rows={1}
              aria-label={awaitingAnswers ? 'Answer the questions' : 'Add context or ask for changes'}
              value={draft}
              placeholder={awaitingAnswers ? 'Answer the questions above...' : 'Add context or ask for changes...'}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault()
                  send()
                }
              }}
              className="field-sizing-content max-h-40 w-full resize-none bg-transparent text-body-base text-surface-foreground outline-none placeholder:text-muted-foreground"
            />
            <div className="flex justify-end">
              <Button variant="outline" size="icon" className="rounded-full" aria-label="Send" disabled={!draft.trim() || status !== 'idle'} onClick={send}>
                <ArrowUp size={16} aria-hidden />
              </Button>
            </div>
          </div>
        </div>
      </div>
    </main>
  )
}
