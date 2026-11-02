import { useEffect, useRef, useState } from 'react'
import {
  AIMiniAvatar,
  Button,
  ChatChoices,
  ChatInput,
  Input,
  Textarea,
  ChatOption,
  FileAttachment,
  Timestamp,
  TopicCard,
  UserMessageBubble,
} from '@discuss-ds/ui'
import { ArrowClockwise, Copy, Target, ThumbsDown, ThumbsUp } from '@phosphor-icons/react'
import { AudienceTopicCard } from './AudienceTopicCard'
import { ObjectivesTopicCard } from './ObjectivesTopicCard'
import { briefTag } from './BriefTag'
import { StudyPlanPanel } from './StudyPlanPanel'
import { BUILD_AS_WRITTEN, BUILD_WITH_IMPROVEMENTS, type ImprovementChoice } from '../intake/improvements'
import { type ConfirmedSettings, type IntakeFile, type IntakeMode, type Proposal } from '../ai/intake'
import { briefOf } from '../intake/researchType'
import { settingsSummary } from '../intake/settingsSummary'
import { addCustomResearchType, rankResearchTypes, researchTypeChoices, researchTypeInfo, setsVideo, type ResearchTypeId } from '../researchTypes'
import { readIntakeFile } from '../lib'
import type { ImprovementAsk, IntakeMessage, IntakeStatus, LinkAsk, TypeRanking } from '../ai/useIntake'
import { InferredTag } from './InferredTag'
import { settingsSteps, type SettingsStep } from '../intake/steps'
import { METHODS } from '../methods'
import { DEFAULT_OPTIONS, LANGUAGES } from '../options'
import type { ResearchMethod } from '../types'

interface Props {
  messages: IntakeMessage[]
  status: IntakeStatus
  typeRanking?: TypeRanking | null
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
  onChooseMethod: (method: ResearchMethod) => void
  /** The researcher confirmed the high-impact settings: the activity can be built. */
  onConfirmSettings: (settings: ConfirmedSettings) => void
  /** A pick in the settings steps: it reads as the researcher's message, and the assistant replies. */
  onAnswerSetting: (picked: string, reply: string) => void
  /** The improvements suggested for what the researcher brought, waiting for their answer before the study is built (Manual). */
  improvement?: ImprovementAsk | null
  onAnswerImprovement?: (choice: ImprovementChoice, said: string) => void
  /** The link to the site or prototype a research method asks for, waiting for the researcher's answer before the study is built. */
  link?: LinkAsk | null
  onSkipLink?: () => void
  /** The researcher backed out of the study plan: back to the first intake screen. */
  onCancel: () => void
  /** The settings were confirmed and the activity is being built (a short pause before the builder opens). */
  building: boolean
}

/**
 * After the method is chosen and before the builder opens, the AI asks about the settings with the biggest impact (language and, for an AI interview,
 * video recording) instead of applying defaults silently: one input at a time in the message box, like the method and the scale. What the AI inferred
 * is tagged.
 */
function SettingsChoices({ method, proposal, mode, ranking, onPartial, onAnswer, onConfirm }: { method: ResearchMethod; proposal: Proposal | null; mode: IntakeMode; ranking: TypeRanking | null; /** Each answer as it is given, so the study plan shows it at once. */ onPartial: (s: Partial<ConfirmedSettings>) => void; /** What the researcher picked, as their own message, and the assistant's reply that goes on to the next step. */ onAnswer: (picked: string, reply: string) => void; onConfirm: (s: ConfirmedSettings) => void }) {
  const proposedLanguage = proposal?.settings.language
  const proposedVideo = proposal?.settings.recordVideo
  const [language, setLanguage] = useState(proposedLanguage?.value ?? DEFAULT_OPTIONS.language)
  const baseSteps = settingsSteps(method, proposal, mode)
  const [step, setStep] = useState(0)
  const asksType = baseSteps.includes('researchType')
  const [researchType, setResearchType] = useState<ResearchTypeId | undefined>()
  // A research method that sets the recording itself (see `METHOD_SETTINGS`) leaves the video question out.
  const stepsFor = (type: ResearchTypeId | undefined) => baseSteps.filter((s) => !(s === 'video' && type && setsVideo(type, method)))
  const steps = stepsFor(researchType)
  const asksVideo = steps.includes('video')
  // The types are listed most relevant first: by rules at once, and by the AI as soon as it has answered (one small call, only when this step is shown).
  const brief = proposal ? briefOf(proposal) : ''
  // The step is shown only once the AI has ordered them (`typeRanking`); 'failed' when no model could (then the rules' order is used).
  const ranked = ranking && ranking !== 'failed' ? ranking.order : rankResearchTypes(brief, method)
  // When no built-in type fits, the AI proposes a new one, offered first.
  const suggested = ranking && ranking !== 'failed' ? ranking.suggestion : undefined
  const [defining, setDefining] = useState(false)
  const [typeName, setTypeName] = useState('')
  const [typeDescription, setTypeDescription] = useState('')
  const finish = (recordVideo?: boolean, chosenLanguage = language) => onConfirm({ language: chosenLanguage, ...(asksType ? { researchType: researchType ?? 'unknown' } : {}), ...(asksVideo ? { recordVideo: recordVideo ?? !!proposedVideo?.value } : {}), })
  const next = (recordVideo?: boolean) => (step + 1 < steps.length ? setStep(step + 1) : finish(recordVideo))
  /** The assistant's reply to a pick: it leads to the next step, or says everything is collected. */
  const replyFor = (nextStep: SettingsStep | undefined) =>
    nextStep === 'language' ? 'Thanks. Which language should the study translate from?' : nextStep === 'video' ? 'Got it. Should the respondent be recorded on video?' : 'Thanks, that’s everything I need.'
  const inferred = (setting: { stated?: boolean } | undefined) => mode === 'review' && !!setting && !setting.stated && <InferredTag />

  // One message first, when the setup can be offered whole: OK confirms it, Change goes through each setting as before.
  const [summaryDone, setSummaryDone] = useState(false)
  const summary = !summaryDone && step === 0 ? settingsSummary(method, proposal, mode, ranked) : null
  if (summary) {
    return (
      <ChatChoices title={<span className="flex flex-col gap-1"><span>Here is how I will set up your study. Check it, then confirm or change it.</span>{summary.lines.map((l) => <span key={l} className="text-body-small text-secondary-muted-foreground">{l}</span>)}</span>}>
        <ChatOption
          title="OK, use these settings"
          description="Confirms all of them and goes on to the study plan."
          onClick={() => {
            setResearchType(summary.researchType)
            setLanguage(summary.language)
            onPartial({ researchType: summary.researchType, language: summary.language, ...(summary.recordVideo === undefined ? {} : { recordVideo: summary.recordVideo }) })
            onAnswer(`OK, use these settings: ${summary.said}`, replyFor(undefined))
            onConfirm({ language: summary.language, researchType: summary.researchType, ...(summary.recordVideo === undefined ? {} : { recordVideo: summary.recordVideo }) })
          }}
        />
        <ChatOption title="Change a setting" description="Go through the research method, the language and the recording one at a time." onClick={() => setSummaryDone(true)} />
      </ChatChoices>
    )
  }

  if (steps[step] === 'researchType') {
    // The research type is mandatory: pick one, or Custom. Every type is available for every method, the most relevant to what was said so far first (by the AI), and the researcher can
    // define a new one. Picking one confirms it, like the method.
    const choose = (id: ResearchTypeId, skipped = false) => {
      setResearchType(id)
      onPartial({ researchType: id })
      // What they picked reads as a message they sent; skipping the step says nothing.
      if (!skipped) onAnswer(researchTypeInfo(id).label, replyFor(stepsFor(id)[step + 1]))
      if (stepsFor(id).length === 1) onConfirm({ language, researchType: id })
      else setStep(step + 1)
    }
    if (defining)
      return (
        <ChatChoices title="Define a new research method">
          <div className="flex flex-col gap-3 p-3">
            <Input aria-label="Research method name" value={typeName} onChange={(e) => setTypeName(e.target.value)} placeholder="Name, for example “Gift unwrapping”" />
            <Textarea aria-label="What the research method is" value={typeDescription} onChange={(e) => setTypeDescription(e.target.value)} placeholder="What respondents do and what you want to learn (optional): the AI reads this as context" />
            <div className="flex justify-end gap-2">
              <Button size="sm" variant="ghost" onClick={() => setDefining(false)}>
                Back to the list
              </Button>
              <Button size="sm" disabled={typeName.trim().length < 3} onClick={() => choose(addCustomResearchType(typeName, typeDescription).id)}>
                Add and use
              </Button>
            </div>
          </div>
        </ChatChoices>
      )
    // Every method of the chosen data collection mode is listed, the most relevant to what was said first (by the AI, or by rules when no model answers), then Define a new type and Custom.
    const listed = researchTypeChoices(ranked, method).filter((t) => t.id !== 'unknown')
    // The list scrolls under its header: the question stays in view.
    return (
      <ChatChoices className="max-h-[45vh] overflow-y-auto [&>div:first-child]:sticky [&>div:first-child]:top-0 [&>div:first-child]:z-10 [&>div:first-child]:bg-surface" title="Please confirm the research method, or skip if none fits">
        {suggested && <ChatOption title={suggested.label} description={`${suggested.description} New type, suggested for your study.`} onClick={() => choose(addCustomResearchType(suggested.label, suggested.description).id)} />}
        {listed.map((t) => (
          <ChatOption
            key={t.id}
            title={t.label}
            description={`${t.suggested ? 'Most relevant to what you wrote. ' : ''}${t.description ?? ''}`.trim()}
            onClick={() => choose(t.id)}
          />
        ))}
        <ChatOption title="Define a new type…" description="Name it and say what it is: the AI reads it as context for the study, and it is offered with the others from then on." onClick={() => setDefining(true)} />
        <ChatOption title="Skip to language selection" description="None of these fits. The study starts with the default settings, and you can pick a method later in Settings." onClick={() => choose('unknown', true)} />
      </ChatChoices>
    )
  }
  if (steps[step] === 'language') {
    // Picking a language confirms it, like the method.
    return (
      <ChatChoices title={<span className="flex items-center gap-2">{method === 'self-paced' ? 'Please confirm the language to translate from' : 'Please confirm the language to translate from, to improve text and transcript processing'}{inferred(proposedLanguage)}</span>}>
        {LANGUAGES.map((l) => (
          <ChatOption
            key={l.value}
            title={l.label}
            onClick={() => {
              setLanguage(l.value)
              onPartial({ language: l.value })
              onAnswer(l.label, replyFor(steps[step + 1]))
              if (step + 1 >= steps.length) finish(undefined, l.value)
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
        <ChatOption title="Yes, record video" description="The respondent will be visible on video." onClick={() => {
            onPartial({ recordVideo: true })
            onAnswer('Yes, record video', replyFor(steps[step + 1]))
            return last ? finish(true) : next(true)
          }} />
        <ChatOption title="No, record audio only" description="Only the respondent's voice is recorded." onClick={() => {
            onPartial({ recordVideo: false })
            onAnswer('No, record audio only', replyFor(steps[step + 1]))
            return last ? finish(false) : next(false)
          }} />
      </ChatChoices>
    )
  }
  return null
}

const METHOD_CHOICES: { value: ResearchMethod; label: string; description: string }[] = [
  {
    value: 'ai-interview',
    label: 'AI-led interview',
    description:
      'An AI moderator conducts one-on-one interviews with participants in real time — asking follow-up questions, probing deeper on responses, and adapting the conversation based on your research script.',
  },
  {
    value: 'live-interview',
    label: 'Live interview',
    description: 'Talk to respondents directly in a meeting room built especially for qualitative research. Invite Observers and save moments as they happen.',
  },
  {
    value: 'self-paced',
    label: 'Self-paced activity',
    description: 'Respondents answer your questions on their own time, with text, choices, ratings and uploads. No moderator needed.',
  },
]

const time = (d: Date) => d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })

/** The conversation that confirms the research goal and audience profile, ending in the choice of research method. */
const STATUS_LABELS: Partial<Record<IntakeStatus, string>> = {
  'reading-document': 'Reading your document...',
  'reading-questions': 'Reading your questions...',
  'drafting-goal': 'Drafting your research goal...',
}

export function IntakeChat({ messages, status, typeRanking = null, error, mode, onSend, onRegenerate, method, proposal, briefConfirmed, onChooseMethod, onConfirmSettings, onAnswerSetting, improvement, onAnswerImprovement, link, onSkipLink, onCancel, building }: Props) {
  const [draft, setDraft] = useState('')
  const [rating, setRating] = useState<Record<string, 'up' | 'down' | undefined>>({})
  const log = useRef<HTMLDivElement>(null)
  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight })
  }, [messages, status, method, error, building])

  const copy = (text: string) => navigator.clipboard?.writeText(text).catch(() => undefined)
  const [file, setFile] = useState<IntakeFile | null>(null)
  // The Manual / Auto switch is hidden for now (2026-11-02): every message is sent in the mode the chat started with.
  const pickedMode = mode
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
  /** While the AI works on an answer the options are gone and the box looks as it does when none are offered. */
  const working = status !== 'idle' || building
  const awaitingAnswers = !!pending && !working
  /** Nothing is left to ask (the language was read from the researcher's own text and nothing else needs confirming): once the method is picked the activity is built. */
  const nothingToConfirm = !!proposal && !!method && !pending && !(proposal.inferredBrief && !briefConfirmed && mode !== 'review') && settingsSteps(method, proposal, mode).length === 0
  /** What the researcher confirmed (or, with nothing to ask, what was said or inferred), kept with its method: the study is built when they click Build study, once everything is collected. */
  const [collected, setCollected] = useState<{ method: ResearchMethod; settings: ConfirmedSettings } | null>(null)
  const settings = collected && collected.method === method ? collected.settings : null
  /** The answers given so far in the settings steps, shown in the plan as they are confirmed. */
  const [partial, setPartial] = useState<{ method: ResearchMethod; values: Partial<ConfirmedSettings> } | null>(null)
  const confirmed: Partial<ConfirmedSettings> = settings ?? (partial && partial.method === method ? partial.values : {})
  /** What the researcher already confirmed (a thumbs up on the goal or the objectives): their tag is gone. */
  const [kept, setKept] = useState<string[]>([])
  const built = useRef(false)
  useEffect(() => {
    if (!nothingToConfirm || building || status !== 'idle' || built.current || !proposal) return
    built.current = true
    // Auto mode asks nothing after the method: it inherits the project's settings for what wasn't said (here, recording), what was said or inferred wins, and the study is built.
    onConfirmSettings({
      language: proposal.settings.language?.value ?? DEFAULT_OPTIONS.language,
      ...(METHODS[method!].options.recordVideo ? { recordVideo: proposal.settings.recordVideo?.value ?? DEFAULT_OPTIONS.recordVideo } : {}),
    })
  })
  /** The study plan is shown beside the chat once the AI has written the brief (and nothing about the questions is still being asked). */
  const showBrief = !!proposal && proposal.clarifications.length === 0 && mode !== 'review' && !pending

  return (
    <main className="flex min-h-0 flex-1 pb-4 pl-6 pr-4">
      {/* With the plan beside it the conversation keeps its width, and the plan takes the rest of the screen, at least 80px away from it (16px from the right edge). */}
      <div className={`flex min-h-0 min-w-0 flex-col ${showBrief ? 'flex-none shrink basis-188' : 'flex-1'}`}>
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
                {(m.proposal?.intro ?? m.text) && <p className="whitespace-pre-line text-body-base text-surface-foreground">{m.proposal?.intro ?? m.text}</p>}
                {/* A question with no answers to pick from (the goal, the audience, a list of options) is part of the message; the ones with choices sit above the input. */}
                {m.proposal?.clarifications.filter((c) => !c.choices?.length).map((c) => (
                  <p key={c.question} className="text-body-base text-surface-foreground">
                    {c.question}
                  </p>
                ))}
                {m.proposal && m.proposal.clarifications.length === 0 && (mode !== 'review' || !m.proposal.questions.length) && (
                  <>
                    {/* Auto shows what it drafted in the message; Manual shows it in the study plan beside the chat. */}
                    {mode === 'review' && (
                      <>
                        <TopicCard icon={<Target size={24} aria-hidden />} title="Research Goal" badge={briefTag(m.proposal, 'goal', m.proposal.goal, 'research goal', kept, (key) => setKept((k) => [...k, key]), (request) => onSend(request, null, pickedMode))} description={m.proposal.goal} />
                        <AudienceTopicCard text={m.proposal.audience} selection={m.proposal.audienceSelection} badge={briefTag(m.proposal, 'audience', m.proposal.audience, 'audience profile', kept, (key) => setKept((k) => [...k, key]), (request) => onSend(request, null, pickedMode))} />
                        <ObjectivesTopicCard objectives={m.proposal.objectives} badge={briefTag(m.proposal, 'objectives', (m.proposal.objectives ?? []).join('\n'), 'learning objectives', kept, (key) => setKept((k) => [...k, key]), (request) => onSend(request, null, pickedMode))} />
                      </>
                    )}
                    {m.proposal.outro && <p className="text-body-base text-surface-foreground">{m.proposal.outro}</p>}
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
          {status !== 'idle' && <AIMiniAvatar status="thinking" label={STATUS_LABELS[status]} />}
          {building && <AIMiniAvatar status="thinking" label="Building your study..." />}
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
          placeholder={awaitingAnswers ? 'Answer the questions above...' : 'Add context or ask for changes...'}
          aria-label={awaitingAnswers ? 'Answer the questions' : 'Add context or ask for changes'}
          addLabel="Attach a file"
          onAdd={() => picker.current?.click()}
          disabled={status !== 'idle' || building}
          attachments={file && <FileAttachment name={file.name} type={file.type} onRemove={() => setFile(null)} removeLabel={`Remove ${file.name}`} />}
          choices={
            working ? undefined : link && !link.answered ? (
              <ChatChoices title="Paste the link to the site or prototype, or skip it for now.">
                <ChatOption title="Skip" description="You can add the link later, on the screen recording questions." onClick={() => onSkipLink?.()} />
              </ChatChoices>
            ) : improvement && !improvement.choice ? (
              <ChatChoices title="Shall I build your study as written, or with these improvements?">
                <ChatOption title={BUILD_AS_WRITTEN} description="Your goal, questions and messages stay exactly as you wrote them." onClick={() => onAnswerImprovement?.({ kind: 'asWritten' }, BUILD_AS_WRITTEN)} />
                <ChatOption title={BUILD_WITH_IMPROVEMENTS} description="Applies the suggestions above. You can also say which ones, for example “only 1 and 3”." onClick={() => onAnswerImprovement?.({ kind: 'all' }, BUILD_WITH_IMPROVEMENTS)} />
              </ChatChoices>
            ) : pending ? (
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
            ) : proposal && method && !building && status === 'idle' && !nothingToConfirm && !settings ? (
              <SettingsChoices key={method} method={method} proposal={proposal} mode={mode} ranking={typeRanking} onAnswer={onAnswerSetting} onPartial={(values) => setPartial((p) => ({ method, values: { ...(p?.method === method ? p.values : {}), ...values } }))} onConfirm={(confirmed) => setCollected({ method, settings: confirmed })} />
            ) : proposal && !method ? (
              <ChatChoices title="Please choose your data collection mode.">
                {/* Choosing a method confirms the brief, sends the method as a message and brings up the settings to confirm; confirming them opens the builder. Changes are asked for with the thumbs down on the Inferred tag, or in the message box. */}
                {METHOD_CHOICES.map((c) => (
                  <ChatOption key={c.value} title={c.label} description={c.description} disabled={status !== 'idle' || building} onClick={() => onChooseMethod(c.value)} />
                ))}
              </ChatChoices>
            ) : proposal && method && settings && showBrief && !nothingToConfirm && !improvement && !(link && !link.answered) ? (
              // Everything is collected: building the study is an option like the others, with the instruction that leads to it in the header.
              <ChatChoices title="Review the study plan on the right, then build your study when you’re ready.">
                <ChatOption title="Build study" description="Creates the study from this plan and opens it in the builder." disabled={status !== 'idle' || building} onClick={() => onConfirmSettings(settings)} />
              </ChatChoices>
            ) : undefined
          }
        />
      </div>
      </div>
      {showBrief && proposal && <StudyPlanPanel proposal={proposal} method={method} confirmed={confirmed} building={building} kept={kept} onKeep={(key) => setKept((k) => [...k, key])} onAdjust={(request) => onSend(request, null, pickedMode)} onCancel={onCancel} />}
    </main>
  )
}
