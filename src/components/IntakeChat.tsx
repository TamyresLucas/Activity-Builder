import { useEffect, useRef, useState } from 'react'
import {
  AIMiniAvatar,
  Button,
  ChatChoices,
  ChatInput,
  ChatOption,
  FileAttachment,
  Timestamp,
  TopicCard,
  UserMessageBubble,
} from '@discuss-ds/ui'
import { ArrowClockwise, Copy, Target, ThumbsDown, ThumbsUp } from '@phosphor-icons/react'
import { AudienceTopicCard } from './AudienceTopicCard'
import { ObjectivesTopicCard } from './ObjectivesTopicCard'
import { researchTypeOf, type ConfirmedSettings, type IntakeFile, type IntakeMode, type Proposal } from '../ai/intake'
import { researchTypeChoices, researchTypeSummary, type ResearchTypeId } from '../researchTypes'
import { readIntakeFile } from '../lib'
import { ModeSelect } from './NewActivityScreen'
import type { IntakeMessage, IntakeStatus } from '../ai/useIntake'
import { InferredTag } from './InferredTag'
import { settingsSteps } from '../intake/steps'
import { METHODS } from '../methods'
import { DEFAULT_OPTIONS, LANGUAGES } from '../options'
import type { ResearchMethod } from '../types'

interface Props {
  messages: IntakeMessage[]
  status: IntakeStatus
  /** Why the AI couldn't answer the last message (nothing is made up in its place). */
  error: string | null
  mode: IntakeMode
  onSend: (text: string, file?: IntakeFile | null, mode?: IntakeMode) => void
  onRegenerate: () => void
  /** The research method picked so far (the chat then asks to confirm settings). */
  method: ResearchMethod | null
  proposal: Proposal | null
  /** The goal and audience the AI wrote were confirmed, or the researcher is about to write what to change. */
  briefConfirmed: boolean
  adjusting: boolean
  onConfirmBrief: () => void
  onAskAdjustments: () => void
  onChooseMethod: (method: ResearchMethod) => void
  /** The researcher confirmed the high-impact settings: the activity can be built. */
  onConfirmSettings: (settings: ConfirmedSettings) => void
  /** The settings were confirmed and the activity is being built (a short pause before the builder opens). */
  building: boolean
}

/**
 * After the method is chosen and before the builder opens, the AI asks about the settings with the biggest impact (language and, for an AI interview,
 * video recording) instead of applying defaults silently: one input at a time in the message box, like the method and the scale. What the AI inferred
 * is tagged.
 */
function SettingsChoices({ method, proposal, mode, onConfirm }: { method: ResearchMethod; proposal: Proposal | null; mode: IntakeMode; onConfirm: (s: ConfirmedSettings) => void }) {
  const proposedLanguage = proposal?.settings.language
  const proposedVideo = proposal?.settings.recordVideo
  const [language, setLanguage] = useState(proposedLanguage?.value ?? DEFAULT_OPTIONS.language)
  const steps = settingsSteps(method, proposal, mode)
  const asksVideo = steps.includes('video')
  const [step, setStep] = useState(0)
  const asksType = steps.includes('researchType')
  const [researchType, setResearchType] = useState<ResearchTypeId | undefined>()
  const finish = (recordVideo?: boolean, chosenLanguage = language) => onConfirm({ language: chosenLanguage, ...(asksType ? { researchType: researchType ?? 'unknown' } : {}), ...(asksVideo ? { recordVideo: recordVideo ?? !!proposedVideo?.value } : {}), })
  const next = (recordVideo?: boolean) => (step + 1 < steps.length ? setStep(step + 1) : finish(recordVideo))
  const inferred = (setting: { stated?: boolean } | undefined) => mode === 'review' && !!setting && !setting.stated && <InferredTag />

  if (steps[step] === 'researchType') {
    // The research type is mandatory: pick one, or Not sure. What was read from the brief is offered first. Picking one confirms it, like the method.
    const suggested = proposal ? researchTypeOf(proposal) : undefined
    // The method says how well it suits each type: a type it cannot do is listed disabled with the reason, one with a caveat carries a one-line note (build-list item 13).
    const ordered = researchTypeChoices(method, suggested)
    // 14 types plus Not sure are taller than a screen, so the list scrolls inside its own box.
    return (
      <ChatChoices className="max-h-[45vh] overflow-y-auto" title="Please confirm the research type, or choose Not sure if none fits">
        {ordered.map((t) => (
          <ChatOption
            key={t.id}
            title={t.label}
            disabled={t.disabled}
            description={
              t.id === 'unknown'
                ? 'No type fits, or you would rather not choose. You can change it later in Settings.'
                : t.disabled
                  ? `Not available: ${t.reason}.`
                  : `${t.suggested ? 'Suggested from what you wrote. ' : ''}${researchTypeSummary(t.id)}${t.reason ? ` Note: ${t.reason}.` : ''}`
            }
            onClick={() => {
              setResearchType(t.id)
              if (steps.length === 1) onConfirm({ language, researchType: t.id })
              else setStep(step + 1)
            }}
          />
        ))}
      </ChatChoices>
    )
  }
  if (steps[step] === 'language') {
    // Picking a language confirms it, like the method.
    return (
      <ChatChoices title={<span className="flex items-center gap-2">{method === 'self-paced' ? 'Please confirm the default language' : 'Please confirm the default language to improve text and transcript processing'}{inferred(proposedLanguage)}</span>}>
        {LANGUAGES.map((l) => (
          <ChatOption
            key={l.value}
            title={l.label}
            onClick={() => {
              setLanguage(l.value)
              if (steps.length === 1) finish(undefined, l.value)
              else setStep(step + 1)
            }}
          />
        ))}
      </ChatChoices>
    )
  }
  if (steps[step] === 'video') {
    const last = step + 1 === steps.length
    // Picking an answer confirms it, like the method and the scale.
    return (
      <ChatChoices title={<span className="flex items-center gap-2">Confirm whether the respondent is recorded on video{inferred(proposedVideo)}</span>}>
        <ChatOption title="Yes, record video" description="The respondent will be visible on video." onClick={() => (last ? finish(true) : next(true))} />
        <ChatOption title="No, record audio only" description="Only the respondent's voice is recorded." onClick={() => (last ? finish(false) : next(false))} />
      </ChatChoices>
    )
  }
  return null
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

/** The conversation that confirms the research goal and audience profile, ending in the choice of research method. */
export function IntakeChat({ messages, status, error, mode, onSend, onRegenerate, method, proposal, briefConfirmed, adjusting, onConfirmBrief, onAskAdjustments, onChooseMethod, onConfirmSettings, building }: Props) {
  const [draft, setDraft] = useState('')
  const [rating, setRating] = useState<Record<string, 'up' | 'down' | undefined>>({})
  const log = useRef<HTMLDivElement>(null)
  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight })
  }, [messages, status, method, error, building])

  const copy = (text: string) => navigator.clipboard?.writeText(text).catch(() => undefined)
  const [file, setFile] = useState<IntakeFile | null>(null)
  const [pickedMode, setPickedMode] = useState(mode)
  const picker = useRef<HTMLInputElement>(null)
  const send = (text: string) => {
    if ((!text.trim() && !file) || status !== 'idle') return
    onSend(text, file, pickedMode)
    setDraft('')
    setFile(null)
  }
  const lastAi = [...messages].reverse().find((m) => m.role === 'ai' && m.proposal)
  /** The AI still needs details about the questions: it confirms the goal and audience, and offers the methods, only after they are answered. */
  const pending = lastAi?.proposal?.clarifications[0]
  const awaitingAnswers = !!pending
  /** Nothing is left to ask (the language was read from the researcher's own text and nothing else needs confirming): once the method is picked the activity is built. */
  const nothingToConfirm = !!proposal && !!method && !pending && !(proposal.inferredBrief && !briefConfirmed && mode !== 'review') && settingsSteps(method, proposal, mode).length === 0
  const built = useRef(false)
  useEffect(() => {
    if (!nothingToConfirm || building || status !== 'idle' || built.current || !proposal) return
    built.current = true
    // Auto mode inherits the project's settings for what wasn't said (here, recording); what was said or inferred wins.
    onConfirmSettings({
      language: proposal.settings.language?.value ?? DEFAULT_OPTIONS.language,
      ...(METHODS[method!].options.recordVideo ? { recordVideo: proposal.settings.recordVideo?.value ?? DEFAULT_OPTIONS.recordVideo } : {}),
    })
  })

  return (
    <main className="flex min-h-0 flex-1 flex-col pb-4">
      {/* The list scrolls across the full width, so its scrollbar sits at the right edge of the screen; its content stays in the centred column. */}
      <div ref={log} className="min-h-0 flex-1 overflow-y-auto" role="log" aria-live="polite">
        <div className="mx-auto flex w-full max-w-188 flex-col gap-4 px-6 py-4">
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
                {/* A question with no answers to pick from (the goal, the audience, a list of options) is part of the message; the ones with choices sit above the input. */}
                {m.proposal?.clarifications.filter((c) => !c.choices?.length).map((c) => (
                  <p key={c.question} className="text-body-base text-surface-foreground">
                    {c.question}
                  </p>
                ))}
                {m.proposal && m.proposal.clarifications.length === 0 && !(mode === 'review' && m.proposal.inferredBrief) && (
                  <>
                    <TopicCard icon={<Target size={24} aria-hidden />} title="Research Goal" description={m.proposal.goal} />
                    <AudienceTopicCard text={m.proposal.audience} selection={m.proposal.audienceSelection} />
                    <ObjectivesTopicCard objectives={m.proposal.objectives} />
                    <p className="text-body-base text-surface-foreground">{m.proposal.outro}</p>
                  </>
                )}
                <Timestamp time={time(m.at)} timePosition="after">
                  <Button variant="ghost" size="icon-sm" aria-label="Copy reply" onClick={() => copy(m.proposal ? [m.proposal.goal, m.proposal.audience, ...(m.proposal.objectives ?? []).map((o) => `- ${o}`)].join('\n') : m.text)}>
                    <Copy size={14} />
                  </Button>
                  <Button variant="ghost" size="icon-sm" aria-label="Good reply" aria-pressed={rating[m.id] === 'up'} onClick={() => setRating((r) => ({ ...r, [m.id]: r[m.id] === 'up' ? undefined : 'up' }))}>
                    <ThumbsUp size={14} weight={rating[m.id] === 'up' ? 'fill' : 'regular'} />
                  </Button>
                  <Button variant="ghost" size="icon-sm" aria-label="Bad reply" aria-pressed={rating[m.id] === 'down'} onClick={() => setRating((r) => ({ ...r, [m.id]: r[m.id] === 'down' ? undefined : 'down' }))}>
                    <ThumbsDown size={14} weight={rating[m.id] === 'down' ? 'fill' : 'regular'} />
                  </Button>
                  {m.proposal && m.id === messages[messages.length - 1]?.id && (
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
        </div>
      </div>

      <div className="mx-auto flex w-full max-w-188 flex-col gap-8 px-6 pt-8">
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
          onValueChange={setDraft}
          onSubmit={send}
          placeholder={awaitingAnswers ? 'Answer the questions above...' : adjusting ? 'Describe what to change...' : 'Add context or ask for changes...'}
          aria-label={awaitingAnswers ? 'Answer the questions' : 'Add context or ask for changes'}
          addLabel="Attach a file"
          onAdd={() => picker.current?.click()}
          disabled={status !== 'idle' || building}
          attachments={file && <FileAttachment name={file.name} type={file.type} onRemove={() => setFile(null)} removeLabel={`Remove ${file.name}`} />}
          trailing={<ModeSelect value={pickedMode} onChange={setPickedMode} />}
          choices={
            pending ? (
              !pending.choices?.length ? undefined : <ChatChoices title={pending.question}>
                {/* Picking an answer sends it, exactly as if the researcher had typed it. */}
                {pending.choices?.map((c) => (
                  <ChatOption
                    key={`${c.label}-${c.description ?? ''}`}
                    title={c.label}
                    description={c.description}
                    disabled={status !== 'idle' || building}
                    onClick={() => onSend(c.description ? `${c.label}: ${c.description}` : c.label, null, pickedMode)}
                  />
                ))}
              </ChatChoices>
            ) : proposal?.inferredBrief && !briefConfirmed && mode !== 'review' && !building && status === 'idle' ? (
              adjusting ? undefined : (
                <ChatChoices title="Are the research goal, audience profile and learning objectives correct?">
                  {/* Either answer is sent as a message; continuing moves on to the method. */}
                  <ChatOption title="Continue to method selection" description="The goal, audience and objectives are right." onClick={onConfirmBrief} />
                  <ChatOption title="Ask for adjustments" description="Tell me what to change." onClick={onAskAdjustments} />
                </ChatChoices>
              )
            ) : proposal && method && !building && status === 'idle' && !nothingToConfirm ? (
              <SettingsChoices key={`${method}-${messages.length}`} method={method} proposal={proposal} mode={mode} onConfirm={onConfirmSettings} />
            ) : proposal && !method ? (
              <ChatChoices title={briefConfirmed ? 'Choose your research method.' : 'If everything is correct, please choose your research method.'}>
                {/* Choosing a method sends it as a message and brings up the settings to confirm; confirming them opens the builder. */}
                {METHOD_CHOICES.map((c) => (
                  <ChatOption key={c.value} title={c.label} description={c.description} disabled={status !== 'idle' || building} onClick={() => onChooseMethod(c.value)} />
                ))}
              </ChatChoices>
            ) : undefined
          }
        />
      </div>
    </main>
  )
}
