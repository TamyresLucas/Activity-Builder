import { useCallback, useEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react'
import { ChatStepper } from './ChatStepper'
import {
  AIMiniAvatar,
  Badge,
  Tag,
  Button,
  ChatChoices,
  ChatInput,
  Input,
  Textarea,
  ChatOption,
  FileAttachment,
  StatusTag,
  Timestamp,
  TopicCard,
  UserMessageBubble,
  QuoteChip,
  SelectionComment,
  DiffText,
  ChatMarkdown,
} from '@discuss-ds/ui'
import { useInView } from './useInView'
import { ArrowClockwise, CaretDown, CaretUp, Copy } from '@phosphor-icons/react'
import { useReplyVotes } from './ReplyVotes'
import { AudienceTopicCard } from './AudienceTopicCard'
import { BRIEF_SUPPORT, BriefCard, withoutCardBullets } from './BriefCard'
import { ObjectivesTopicCard } from './ObjectivesTopicCard'
import { briefTag } from './BriefTag'
import { StudyPlanPanel } from './StudyPlanPanel'
import { PLAN_ASK_ITEMS, anyPlanCard, planCards } from '../intake/planCards'
import { AskAiContext } from './CardAskAi'
import { BUILD_NOW } from '../intake/skip'
import { BUILD_AS_WRITTEN, BUILD_WITH_IMPROVEMENTS, cutHeading, cutLines, fitHeading, fitLines, previewClose, previewIntro, reviewItems, type PlanFit, suggestionsIntro, suggestionsOutro, type ImprovementChoice } from '../intake/improvements'
import { type ConfirmedSettings, type IntakeFile, type IntakeMode, type Proposal } from '../ai/intake'
import { briefOf } from '../intake/researchType'
import { composeReply } from '../intake/improvePlan'
import { NO_PICK_REPLY, SHOW_ALL_METHODS, SKIP_METHOD, SKIP_REPLY, methodTiers, readMethodReply, type MethodReply } from '../intake/methodReply'
import { addCustomResearchType, rankResearchTypes, researchTypeChoices, researchTypeInfo, type ResearchTypeId } from '../researchTypes'
import { readIntakeFile, readStimulus } from '../lib'
import type { ImprovementAsk, IntakeMessage, IntakeStatus, LinkAsk, TypeRanking } from '../ai/useIntake'
import { InferredTag } from './InferredTag'
import { settingsSteps, type SettingsStep } from '../intake/steps'
import { METHODS } from '../methods'
import { pasteAsFile } from './pasteAsFile'
import { BUILD_IT_AS_IS, IMPROVE_IT, readsReady, readyToChooseMode } from '../intake/modeAsk'
import { DEFAULT_OPTIONS, LANGUAGES } from '../options'
import { MIN_OBJECTIVES, type ResearchMethod, type Stimulus, type SuggestedChange } from '../types'
import { AiDisclaimer } from './AiDisclaimer'
import { OPENING_DELAY_MS, OPENING_PLACEHOLDER } from '../intake/opening'
import { isReadCheck } from '../intake/agent'
import { replyPlanCards } from '../intake/replyCards'
import { OpeningMessage } from './OpeningMessage'
import { useEditLast } from './EditLastMessage'
import { BuildSteps } from './BuildSteps'
import { currentStep, type BuildStage, type BuildStep } from '../intake/buildSteps'
import { FEATURES } from '../features'

/** Where the Study Plan's dragged width is kept for this viewer, and the narrowest it can be. */
const PLAN_WIDTH_KEY = 'activity-builder:study-plan-width'
const MIN_PLAN_WIDTH = 320


interface Props {
  /** Opened from "Share brief or idea": the chat starts with its opening message (`OPENING`) (Tamy, 2026-11-25). */
  opening?: boolean
  messages: IntakeMessage[]
  status: IntakeStatus
  typeRanking?: TypeRanking | null
  /** Why the AI couldn't answer the last message (nothing is made up in its place). */
  error: string | null
  mode: IntakeMode
  /** `ticked`: the learning objectives ticked when a message is typed while they are offered (they are taken as the pick unless the message rejects them). */
  onSend: (text: string, file?: IntakeFile | null, mode?: IntakeMode, ticked?: string[], stimuli?: Stimulus[]) => void
  onRegenerate: () => void
  /** Edits the researcher's last message and asks again with the new wording. */
  onEditLast?: (text: string) => void
  /** The research method picked so far (the chat then asks to confirm settings). */
  method: ResearchMethod | null
  proposal: Proposal | null
  /** The goal and audience the AI wrote were confirmed, or the researcher is about to write what to change. */
  briefConfirmed: boolean
  onChooseMethod: (method: ResearchMethod, automatic?: boolean) => void
  /** The researcher confirmed the high-impact settings: the activity can be built. */
  onConfirmSettings: (settings: ConfirmedSettings) => void
  /** A pick in the settings steps: it reads as the researcher's message, and the assistant replies. */
  onAnswerSetting: (picked: string, reply: string) => void
  /** The improvements suggested for what the researcher brought, waiting for their answer before the study is built (Manual). */
  improvement?: ImprovementAsk | null
  onAnswerImprovement?: (choice: ImprovementChoice, said: string) => void
  /** The first message is held while the researcher answers whether to improve what they brought or build it as written. */
  modeAsk?: unknown
  onAnswerMode?: (picked: IntakeMode, said: string) => void
  /** The link to the site or prototype a research method asks for, waiting for the researcher's answer before the study is built. */
  link?: LinkAsk | null
  onSkipLink?: () => void
  /** The settings were confirmed and the activity is being built (a short pause before the builder opens). */
  building: boolean
  /** The steps the building screen lists for this study, and the stage the build is at. */
  buildSteps?: BuildStep[]
  buildStage?: BuildStage | null
}

/** How long a picked option shows as picked, with the others fading out, before it is sent (Tamy, 2026-11-23). */
const PICK_MS = 260
/** "All of the above" waits longer, so every box can be seen turning checked before the chat moves on (Tamy, 2026-11-23: 0.38s was too quick to see). */
const ALL_PICK_MS = 900

/**
 * A pick that shows before it is sent: the option picked takes the accent background, the others fade out, and the answer is sent a moment later, so the click visibly lands before the
 * next question replaces the options (Tamy, 2026-11-23). `optionClass` gives each option its class while a pick is under way.
 */
function usePick() {
  const [picked, setPicked] = useState<string | null>(null)
  const timer = useRef<number>(undefined)
  useEffect(() => () => window.clearTimeout(timer.current), [])
  const pick = (key: string, send: () => void) => {
    if (picked) return
    setPicked(key)
    timer.current = window.setTimeout(() => {
      setPicked(null)
      send()
    }, PICK_MS)
  }
  const optionClass = (key: string) => (!picked ? '' : key === picked ? 'bg-accent-soft' : 'chat-option-leave')
  return { picked, pick, optionClass }
}

/**
 * The design system's list of options above the chat box, with a caret in its header that hides the options and shows them again (Tamy, 2026-11-05): a long list can take most of the screen,
 * and the researcher may want to read the conversation above it. The question stays in view.
 */
function Choices({ title, children, className, ...rest }: ComponentProps<typeof ChatChoices>) {
  const [open, setOpen] = useState(true)
  return (
    <ChatChoices
      {...rest}
      // A new set of options eases in (Tamy, 2026-11-23; `.chat-enter` in index.css).
      className={`chat-enter ${className ?? ''}`}
      title={
        <span className="flex items-start justify-between gap-2">
          <span className="min-w-0">{title}</span>
          <Button type="button" variant="ghost" size="icon-sm" aria-expanded={open} aria-label={open ? 'Hide the options' : 'Show the options'} onClick={() => setOpen((v) => !v)}>
            {open ? <CaretDown size={16} aria-hidden /> : <CaretUp size={16} aria-hidden />}
          </Button>
        </span>
      }
    >
      {open ? children : null}
    </ChatChoices>
  )
}

/**
 * After the data collection mode is chosen and before the builder opens, the AI asks for the research method, picked from the templates, and for the language to translate from only when what the
 * researcher wrote or attached is in more than one (see `settingsSteps`). The language otherwise is the one found in their messages or document, and the recording follows from the research method.
 */
function SettingsChoices({ method, proposal, mode, ranking, list = false, typed, onTyped, onPartial, onAnswer, onConfirm }: { method: ResearchMethod; proposal: Proposal | null; mode: IntakeMode; ranking: TypeRanking | null; /** List the methods even when the AI set one (the researcher asked to choose another). */ list?: boolean; /** What the researcher typed at the research method step and the rules read as a skip or a request to pick (`readMethodReply`). */ typed?: { kind: MethodReply; said: string } | null; /** The typed reply was handled. */ onTyped?: () => void; /** Each answer as it is given, so the study plan shows it at once. */ onPartial: (s: Partial<ConfirmedSettings>) => void; /** What the researcher picked, as their own message, and the assistant's reply that goes on to the next step. */ onAnswer: (picked: string, reply: string) => void; onConfirm: (s: ConfirmedSettings) => void }) {
  const proposedLanguage = proposal?.settings.language
  const [language, setLanguage] = useState(proposedLanguage?.value ?? DEFAULT_OPTIONS.language)
  const baseSteps = settingsSteps(method, proposal, mode)
  const [step, setStep] = useState(0)
  const asksType = baseSteps.includes('researchType')
  const [researchType, setResearchType] = useState<ResearchTypeId | undefined>()
  const stepsFor = (_type: ResearchTypeId | undefined) => baseSteps
  const steps = stepsFor(researchType)
  // The types are listed most relevant first: by rules at once, and by the AI as soon as it has answered (one small call, only when this step is shown).
  const brief = proposal ? briefOf(proposal) : ''
  // The step is shown only once the AI has ordered them (`typeRanking`); 'failed' when no model could (then the rules' order is used).
  const ranked = ranking && ranking !== 'failed' ? ranking.order : rankResearchTypes(brief, method)
  // A method the AI says plainly is the study is set without asking; the assistant's message says so and the researcher can choose another (`list`).
  const assigned = !list && asksType && !researchType && steps[step] === 'researchType' && ranking && ranking !== 'failed' ? ranking.assign : undefined
  useEffect(() => {
    if (!assigned) return
    setResearchType(assigned)
    onPartial({ researchType: assigned })
    if (steps.length === 1) onConfirm({ language, researchType: assigned })
    else setStep(step + 1)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once, when the AI's choice arrives
  }, [assigned])
  const [defining, setDefining] = useState(false)
  const [typeName, setTypeName] = useState('')
  const [typeDescription, setTypeDescription] = useState('')
  const finish = (chosenLanguage = language) => onConfirm({ language: chosenLanguage, ...(asksType ? { researchType: researchType ?? 'unknown' } : {}) })
  /** The assistant's reply to a pick: it leads to the next step, or says everything is collected. */
  const replyFor = (nextStep: SettingsStep | undefined) =>
    nextStep === 'language' ? 'I found more than one language in what you wrote. Which should the study translate from?' : 'That’s everything I need.'
  const inferred = (setting: { stated?: boolean } | undefined) => mode === 'review' && !!setting && !setting.stated && <InferredTag />

  const choose = (id: ResearchTypeId, said = researchTypeInfo(id).label, picked = false) => {
    setResearchType(id)
    onPartial({ researchType: id })
    // What they picked reads as a message they sent; when the chat picked for them it says which.
    onAnswer(said, `${picked ? `I picked ${researchTypeInfo(id).label} as the research method. ` : ''}${replyFor(stepsFor(id)[step + 1])}`)
    if (stepsFor(id).length === 1) onConfirm({ language, researchType: id })
    else setStep(step + 1)
  }
  /** Leaves the research method open: Custom, a general open-ended interview, to be picked later in Settings. */
  const skip = (said = SKIP_METHOD) => {
    setResearchType('unknown')
    onPartial({ researchType: 'unknown' })
    onAnswer(said, `${SKIP_REPLY}${steps[step + 1] === 'language' ? ' I also found more than one language in what you wrote: which should the study translate from?' : ''}`)
    if (steps.length === 1) onConfirm({ language, researchType: 'unknown' })
    else setStep(step + 1)
  }
  // Every method of the chosen data collection mode, the most relevant to what was said first (by the AI, or by rules when no model answers).
  const listed = researchTypeChoices(ranked, method).filter((t) => t.id !== 'unknown')
  const tiers = methodTiers(listed.map((t) => t.id), ranked)
  const [showAll, setShowAll] = useState(list)
  // A reply typed at this step: skip leaves the method open, pick takes the top-ranked one (rules, no model).
  const answeredTyped = useRef(false)
  useEffect(() => {
    if (!typed || answeredTyped.current || steps[step] !== 'researchType' || researchType) return
    answeredTyped.current = true
    if (typed.kind === 'skip') skip(typed.said)
    else if (tiers.recommended) choose(tiers.recommended, typed.said, true)
    else onAnswer(typed.said, NO_PICK_REPLY)
    onTyped?.()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once per typed reply
  }, [typed])

  if (assigned) return null
  if (steps[step] === 'researchType') {
    // The research type is mandatory: pick one, or Custom. Every type is available for every method, the most relevant to what was said so far first (by the AI), and the researcher can
    // define a new one. Picking one confirms it, like the method.
    if (defining)
      return (
        <Choices title="Define a new research method">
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
        </Choices>
      )
    const info = (id: ResearchTypeId) => listed.find((t) => t.id === id)!
    // Outside a clear fit the researcher sees one recommendation and three alternatives, and opens the full list only by choice (decided 2026-11-04). The reason is the AI's, for the first method it ranked.
    const reason = ranking && ranking !== 'failed' && ranking.order[0] === tiers.recommended ? ranking.reason : undefined
    if (!showAll)
      return (
        <Choices title={tiers.recommended ? 'Which research method fits your study? Pick one, or skip for now.' : 'I can’t tell which research method fits best. Show them all, or skip for now.'}>
          {/* Recommended is a tag beside the method's name, like the Create from scratch cards (Tamy, 2026-11-10), not words in the support text. */}
          {tiers.recommended && (
            <ChatOption
              title={
                <span className="flex items-center gap-2">
                  {info(tiers.recommended).label}
                  <Tag variant="neutral">Recommended</Tag>
                </span>
              }
              description={`${reason ? `${reason.replace(/[.\s]+$/, '')}. ` : ''}${info(tiers.recommended).description ?? ''}`.trim()}
              onClick={() => choose(tiers.recommended!)}
            />
          )}
          {tiers.alternatives.map((id) => (
            <ChatOption key={id} title={info(id).label} description={info(id).description} onClick={() => choose(id)} />
          ))}
          <ChatOption title={SHOW_ALL_METHODS} description="See every research method for this study." onClick={() => setShowAll(true)} />
          <ChatOption title={SKIP_METHOD} description="I’ll plan it as a general interview; you can pick a method later in Settings." onClick={() => skip()} />
        </Choices>
      )
    // The list scrolls under its header: the question stays in view.
    return (
      <Choices className="max-h-[45vh] overflow-y-auto [&>div:first-child]:sticky [&>div:first-child]:top-0 [&>div:first-child]:z-10 [&>div:first-child]:bg-surface" title="Pick the research method for your study.">
        {listed.map((t) => (
          <ChatOption
            key={t.id}
            title={t.label}
            description={`${t.suggested ? 'Most relevant to what you wrote. ' : ''}${t.description ?? ''}`.trim()}
            onClick={() => choose(t.id)}
          />
        ))}
        <ChatOption title="Define a new type…" description="Name it and say what it is: the AI reads it as context for the study, and it is offered with the others from then on." onClick={() => setDefining(true)} />
        <ChatOption title={SKIP_METHOD} description="I’ll plan it as a general interview; you can pick a method later in Settings." onClick={() => skip()} />
      </Choices>
    )
  }
  if (steps[step] === 'language') {
    // Picking a language confirms it, like the method.
    return (
      <Choices title={<span className="flex items-center gap-2">{method === 'self-paced' ? 'Confirm the language to translate from' : 'Confirm the language to translate from, to improve text and transcript processing'}{inferred(proposedLanguage)}</span>}>
        {LANGUAGES.map((l) => (
          <ChatOption
            key={l.value}
            title={l.label}
            onClick={() => {
              setLanguage(l.value)
              onPartial({ language: l.value })
              onAnswer(l.label, replyFor(steps[step + 1]))
              if (step + 1 >= steps.length) finish(l.value)
              else setStep(step + 1)
            }}
          />
        ))}
      </Choices>
    )
  }
  return null
}

/**
 * A question with several answers that may be picked together (the learning objectives): checkboxes, none ticked to start with, so the researcher picks what they want to learn, with no
 * None of the above (Tamy, 2026-11-13). "All of the above", under the last one, is a checkbox too: ticking it ticks them all and confirms them a moment later (Tamy, 2026-12-07: a
 * toggle that only ticked was tried first); it is ticked only while all are. Confirm, on its right, sends the ones ticked; the chat's send button no longer does, it turns on only for
 * a typed message or a file (Tamy, 2026-12-07). Typing their own works too. What is ticked is reported (`onTicked`), so a message typed instead of a click carries it (user, 2026-11-09).
 */
function MultiChoices({ question, choices, disabled, onTicked, onConfirm }: { question: string; choices: { label: string; description?: string }[]; disabled: boolean; onTicked: (picked: string[]) => void; /** Sends the ones ticked. */ onConfirm: (labels: string[]) => void }) {
  const [picked, setPicked] = useState<string[]>([])
  const [sending, setSending] = useState(false)
  useEffect(() => onTicked(picked), [picked, onTicked])
  const all = choices.map((c) => c.label)
  return (
    <Choices title={question}>
      {choices.map((c) => (
        <ChatOption
          key={`${c.label}-${c.description ?? ''}`}
          kind="checkbox"
          title={c.label}
          description={c.description}
          disabled={disabled}
          // While "All of the above" waits to send, the boxes take no clicks but keep their checked colour: disabled draws them at half opacity (Tamy, 2026-11-23).
          className={sending ? 'pointer-events-none' : undefined}
          checked={picked.includes(c.label)}
          onCheckedChange={(on) => !sending && setPicked((p) => (on ? [...p, c.label] : p.filter((x) => x !== c.label)))}
        />
      ))}
      {/* Confirm shares the "All of the above" row, on the right (Tamy, 2026-12-07), and is off until one is ticked. */}
      <div className="flex items-center gap-3 pr-3">
        <ChatOption
          kind="checkbox"
          title="All of the above"
          disabled={disabled}
          className={`min-w-0 flex-1 border-b-0 ${sending ? 'pointer-events-none' : ''}`}
          checked={all.every((l) => picked.includes(l))}
          onCheckedChange={(on) => {
            if (sending) return
            if (!on) return setPicked([])
            // Every box is ticked first, so the researcher sees what "All of the above" picked, and it is confirmed a moment later (Tamy, 2026-11-23; 2026-12-07).
            setPicked(all)
            setSending(true)
            window.setTimeout(() => onConfirm(all), ALL_PICK_MS)
          }}
        />
        <Button size="sm" disabled={disabled || sending || !picked.length} onClick={() => onConfirm(picked)}>
          Confirm
        </Button>
      </div>
    </Choices>
  )
}

/**
 * The review of what the researcher brought, before they choose (Tamy, 2026-11-13; 2026-11-17): how their questions fit what they told the chat first (topics none covers, questions off
 * every topic), then the changes for an AI interview (a heading per question, a bullet per change, each starting with a verb), then what each button does.
 */
function ChangesPreview({ changes, total = 0, fit }: { changes: SuggestedChange[]; total?: number; fit?: PlanFit }) {
  const { items, more, changed } = reviewItems(changes, fit)
  const fits = fitLines(fit)
  // A question kept so the interview runs long enough is listed but is not a change.
  const suggested = changed
  // The questions to remove for the length they stated come first (Tamy, 2026-11-28), as a section of the review like the others.
  const cut = fit?.cut ? cutLines(fit.cut, total) : null
  return (
    <div className="flex flex-col gap-4 text-body-base text-surface-foreground">
      <p>{previewIntro(suggested, Math.max(total, suggested), fits.length + (cut ? 1 : 0))}</p>
      {fit?.cut && cut && (
        <section className="flex flex-col gap-1">
          <h4 className="text-body-section text-surface-foreground">{cutHeading(fit.cut)}</h4>
          <p>{cut.why}</p>
          <ul className="flex list-disc flex-col gap-1 pl-5">
            {cut.lines.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
        </section>
      )}
      {fits.length > 0 && (
        <section className="flex flex-col gap-1">
          <h4 className="text-body-section text-surface-foreground">{fitHeading(fit)}</h4>
          <ul className="flex list-disc flex-col gap-1 pl-5">
            {fits.map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
        </section>
      )}
      {items.map((item) => (
        <section key={item.title} className="flex flex-col gap-1">
          <h4 className="text-body-section text-surface-foreground">{item.title}</h4>
          <ul className="flex list-disc flex-col gap-1 pl-5">
            {item.steps.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
        </section>
      ))}
      {more > 0 && <p>And {more} more.</p>}
      <p>{previewClose(suggested + fits.length + (cut ? 1 : 0) > 0)}</p>
    </div>
  )
}

/** Past this, a message of the researcher's (a pasted brief) starts collapsed to its first lines, with Show all (feedback, 2026-11-05: the long pasted brief filled the chat). */
const LONG_MESSAGE = 600

function LongText({ text }: { text: string }) {
  const [open, setOpen] = useState(false)
  if (text.length <= LONG_MESSAGE) return <>{text}</>
  return (
    <span className="flex flex-col items-start gap-1">
      <span className={open ? 'whitespace-pre-wrap' : 'line-clamp-6 whitespace-pre-wrap'}>{text}</span>
      <Button type="button" variant="link" size="sm" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        {open ? 'Show less' : 'Show all'}
      </Button>
    </span>
  )
}

const time = (d: Date) => d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })

/** The message shows the research goal, audience and objectives cards (Auto, with no questions of the researcher's own): its reply then leaves out the bullets they repeat. */
const showsBriefCards = (p: Proposal | undefined, mode: IntakeMode) => !!p && p.agentAsked === undefined && p.clarifications.length === 0 && mode === 'review' && !p.questions.length

/** An image or a video: a stimulus to show respondents, not a brief to read. */
const isStimulusFile = (f: File) => f.type.startsWith('image/') || f.type.startsWith('video/')
/** The type shown on a stimulus's attachment chip: its extension, else IMAGE or VIDEO. */
const stimulusType = (name: string, kind: Stimulus['kind']) => (name.includes('.') ? name.split('.').pop()!.toUpperCase() : kind.toUpperCase())

/** The conversation that confirms the research goal and audience profile, ending in the choice of research method. */
const STATUS_LABELS: Partial<Record<IntakeStatus, string>> = {
  'reading-document': 'Reading your document…',
  'reading-questions': 'Reading your questions…',
  'clarifying': 'Checking what I need to know…',
  'drafting-goal': 'Drafting your research goal…',
  'checking-questions': 'Checking your questions…',
}

/**
 * What the indicator says while the assistant works on a turn, in place of a bare "Thinking" (Tamy, 2026-11-30: status lines such as "I have what I need to build your study" belong here,
 * not in the reply). Read from the plan before the turn: what it will most likely be doing.
 */
export const thinkingLabel = (filled: boolean, complete: boolean): string => (complete ? 'Checking your study plan…' : filled ? 'Updating your study plan…' : 'Filling in your study plan…')

/** A quote attached to the next message in the New study chat: a Study Plan step, or text the researcher selected. */
interface IntakeQuote {
  key: string
  /** What the chip shows. */
  label: string
  /** How the message names it: "the research goal", or the selected text in quotes. */
  words: string
  comment: string
}

/** The message with its quotes in front: one without a comment reads as the old prefix ("the research goal: …"), others one per line with their comments. */
export function quotedIntakeMessage(quotes: { words: string; comment: string }[], text: string): string {
  const typed = text.trim()
  if (!quotes.length) return text
  const lines = quotes.map((q) => `${q.words}${q.comment ? `: ${q.comment}` : ''}`)
  if (quotes.length === 1 && !quotes[0].comment) return typed ? `${lines[0]}: ${typed}` : lines[0]
  return [...lines, ...(typed ? [typed] : [])].join('\n')
}

export function IntakeChat({ opening = false, messages, status, typeRanking = null, error, mode, onSend, onRegenerate, onEditLast, method, proposal, briefConfirmed, onChooseMethod, onConfirmSettings, onAnswerSetting, improvement, onAnswerImprovement, link, onSkipLink, modeAsk, onAnswerMode, building, buildSteps = [], buildStage = null }: Props) {
  // The researcher's last message can be edited and asked again, until a research method is picked (Tamy, 2026-11-20).
  const editLast = useEditLast(onEditLast)
  const lastUserId = messages.filter((x) => x.role === 'user').at(-1)?.id
  const [draft, setDraft] = useState('')
  // What the next message is about, as quotes above the chat box (Tamy, 2026-12-02): a Study Plan step picked with Ask AI, with the comment
  // written in the box that opened beside it. Sending puts them in front of the message and clears them.
  const [quotes, setQuotes] = useState<IntakeQuote[]>([])
  const [commentFor, setCommentFor] = useState<{ quote: Omit<IntakeQuote, 'comment'>; rect: DOMRect } | null>(null)
  // Sending the comment box sends the comment as a message about that step (Tamy, 2026-12-04: "just like a direct message"); while the AI is answering, it waits as a quote.
  const attach = (comment: string) => {
    if (!commentFor) return
    const quote = commentFor.quote
    setCommentFor(null)
    if (status === 'idle' && !building) return onSend(quotedIntakeMessage([{ ...quote, comment }], ''), null, pickedMode)
    setQuotes((q) => [...q.filter((x) => x.key !== quote.key), { ...quote, comment }])
  }
  const toggleAsk = (id: string, pressed: boolean) => {
    if (!pressed) return setCommentFor(null)
    const item = PLAN_ASK_ITEMS.find((i) => i.id === id)
    const anchor = document.activeElement as HTMLElement | null
    if (item) setCommentFor({ quote: { key: id, label: item.words.charAt(0).toUpperCase() + item.words.slice(1), words: item.words }, rect: anchor?.getBoundingClientRect() ?? new DOMRect() })
  }
  // Selecting text no longer opens the comment box (Tamy, 2026-12-04): only the Ask AI toggle on a Study Plan step does.
  const votes = useReplyVotes('intake')
  const log = useRef<HTMLDivElement>(null)
  const choices = useInView<HTMLDivElement>(log)
  // The data collection mode is not asked: the guided setup only builds AI interviews, and the assistant says so.
  const chosenMode = useRef(false)
  useEffect(() => {
    if (!proposal) chosenMode.current = false
    if (!readyToChooseMode(proposal, method, building, status) || chosenMode.current) return
    chosenMode.current = true
    onChooseMethod('ai-interview', true)
  }, [proposal, method, building, status, onChooseMethod])
  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight })
  }, [messages, status, method, error, building])

  const copy = (text: string) => navigator.clipboard?.writeText(text).catch(() => undefined)
  const [file, setFile] = useState<IntakeFile | null>(null)
  /** Images and videos picked to show respondents (Tamy, 2026-12-04), sent with the next message alongside a brief if there is one. */
  const [stimuli, setStimuli] = useState<Stimulus[]>([])
  // The Manual / Auto switch is hidden for now (2026-11-02): every message is sent in the mode the chat started with.
  const pickedMode = mode
  const picker = useRef<HTMLInputElement>(null)
  /** A reply typed at the research method step that the rules read (skip, or you pick): the step answers it. */
  const [typed, setTyped] = useState<{ kind: MethodReply; said: string } | null>(null)
  const choicePick = usePick()
  // Messages already there when the chat opens don't animate; each one added after that fades in and rises (Tamy, 2026-11-23; `.chat-enter`).
  const [shownAtOpen] = useState(() => new Set(messages.map((m) => m.id)))
  // The opening message arrives after a short pause, as a reply would (Tamy, 2026-11-25); it is there at once when the chat already has messages.
  const [openingArrived, setOpeningArrived] = useState(() => !opening || messages.length > 0)
  useEffect(() => {
    if (openingArrived) return
    const t = window.setTimeout(() => setOpeningArrived(true), OPENING_DELAY_MS)
    return () => window.clearTimeout(t)
  }, [openingArrived])
  const enter = (id: string) => (shownAtOpen.has(id) ? '' : 'chat-enter ')
  const lastAi = [...messages].reverse().find((m) => m.role === 'ai' && m.proposal)
  /** The AI still needs details about the questions: it confirms the goal and audience, and offers the methods, only after they are answered. */
  const pending = lastAi?.proposal?.clarifications[0]
  /** The learning objectives ticked in the checkbox list on screen (`MultiChoices`). */
  const ticked = useRef<string[]>([])
  const onTicked = useCallback((picked: string[]) => {
    ticked.current = picked
  }, [])
  /** While the AI works on an answer the options are gone and the box looks as it does when none are offered. */
  const working = status !== 'idle' || building
  const awaitingAnswers = !!pending && !working
  /** With options on the screen the box points at them (Tamy, 2026-11-06); a question about the study's focus says what to type instead. */
  const optionsShown = awaitingAnswers && !!pending?.choices?.length
  const optionsPlaceholder = pending?.multiple ? 'Select one or more of the options above or type your own answer' : /\bfocus\b/i.test(pending?.question ?? '') ? 'Select one of the options above or describe the focus of your new study' : 'Select one of the options above or type your own answer'
  /** Nothing is left to ask (the language was read from the researcher's own text and nothing else needs confirming): once the method is picked the activity is built. */
  const nothingToConfirm = !!proposal && !!method && !pending && !(proposal.inferredBrief && !briefConfirmed && mode !== 'review') && settingsSteps(method, proposal, mode).length === 0
  /** What the researcher confirmed (or, with nothing to ask, what was said or inferred), kept with its method: the study is built when they click Build study, once everything is collected. */
  const [collected, setCollected] = useState<{ method: ResearchMethod; settings: ConfirmedSettings } | null>(null)
  /** The researcher asked to choose a different method than the one the AI set: the list is shown. */
  // The Study Plan no longer shows the research method with its thumbs down (Tamy, 2026-11-17), so the list is never asked for again from there.
  const listMethods = false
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
    // Auto mode asks nothing after the method: it inherits the project's settings for what wasn't said (here, recording), and what was said or inferred wins. The study plan is then shown and the study is built when the researcher clicks Build study.
    setCollected({
      method: method!,
      settings: {
        language: proposal.settings.language?.value ?? DEFAULT_OPTIONS.language,
        ...(METHODS[method!].options.recordVideo ? { recordVideo: proposal.settings.recordVideo?.value ?? DEFAULT_OPTIONS.recordVideo } : {}),
      },
    })
  })
  /** The research method step is on screen, waiting for the researcher. */
  const awaitingMethod = !!proposal && !!method && !working && !settings && !pending && !modeAsk && !(link && !link.answered) && !(improvement && !improvement.choice) && settingsSteps(method, proposal, mode)[0] === 'researchType' && !confirmed.researchType
  const send = (text: string) => {
    if ((!text.trim() && !file && !quotes.length && !stimuli.length) || status !== 'idle') return
    // A short yes to "Ready for me to build the study?" builds it, as the button does (Tamy, 2026-11-17); anything longer is a change for the assistant.
    if (readyToBuild && !file && !stimuli.length && readsReady(text)) {
      setDraft('')
      draftNow()
      return
    }
    // At the research method step "skip" and "you pick" are read by rules, with no model (decided 2026-11-04); anything else goes to the assistant.
    const reply = awaitingMethod && !file && !stimuli.length ? readMethodReply(text) : null
    if (reply) {
      setTyped({ kind: reply, said: text.trim() })
      setDraft('')
      return
    }
    onSend(quotedIntakeMessage(quotes, text), file, pickedMode, pending?.multiple ? ticked.current : undefined, stimuli)
    setDraft('')
    setQuotes([])
    setFile(null)
    setStimuli([])
  }
  /** The intake assistant fills the plan as the conversation goes: it is shown as soon as anything is in it, also while the assistant asks something. */
  const agentPlan = proposal?.agentAsked !== undefined
  // The rules flow in review mode fills the plan only once the method is set; the assistant fills it as the conversation goes.
  const planPath = agentPlan || mode !== 'review' || !!method
  // Each card shows as soon as the chat has collected what it holds (Tamy, 2026-11-27; `planCards`): the plan opens with the first one and stays after that, also while the chat works on a
  // change the researcher asked for. It used to wait until everything was collected (Tamy, 2026-11-06).
  const cards = planCards(proposal)
  // The plan opens with the research goal (Tamy, 2026-12-08: when the AI could not infer the goal, audience or objectives, "the study plan should not be displayed until AI has asked the
  // picks questions to inform research goal"): an audience or study details alone don't open it.
  const planBase = !!proposal && planPath && anyPlanCard(cards) && !!proposal.goal.trim()
  /** Everything the plan is built from is collected: the goal and the learning objectives (the audience is written with them). Build study waits for it. */
  const planComplete = !!proposal && planPath && !!proposal.goal.trim() && (proposal.objectives?.length ?? 0) >= MIN_OBJECTIVES
  const canBuild = !working && !modeAsk && !(link && !link.answered) && !pending && !!proposal && !!method && !!settings && !improvement && status === 'idle'
  const [planSeen, setPlanSeen] = useState(false)
  if (!proposal && planSeen) setPlanSeen(false)
  // The plan shows the goal, objectives and audience only (Jilleun, Zolin and Amy, 2026-11-17): the questions are drafted when the researcher says they are ready.
  // While "Build with improvements / Build it as written" waits, the plan shows beside the review, with no questions and no button (Tamy, 2026-11-17): one of the two answers builds it.
  // Never an empty panel: only cards with content are shown (Tamy, 2026-11-27), so with none (the goal held back again while the chat asks about the focus) the panel waits too.
  // Until the researcher confirms the reading of what they shared ("Did I get that right? Is there anything else…"), the plan waits (Tamy, 2026-12-08: "until user confirms, it's only when Study plan should be displayed").
  const confirming = !!proposal?.clarifications?.some((c) => isReadCheck(c.question))
  // The first time, the plan also waits while the chat asks a pick question that settles the research goal (its focus or the decision it serves), so its steps show complete only once
  // the goal follows best practice; a goal that already does gets no such question, and the plan opens right after the confirmation (Tamy, 2026-12-08: "just display the steps complete
  // after AI has asked the relevant pick questions", "just about the goal"). Once shown, it stays while later questions are asked.
  const askingGoal = !!pending?.about && !!pending.choices?.length
  const showBrief = !!proposal && !confirming && (planSeen ? anyPlanCard(cards) : planBase && !askingGoal)
  if (showBrief && !planSeen) setPlanSeen(true)
  const readyToBuild = canBuild && planComplete && showBrief && !!settings
  /**
   * "Improve it, or build it as written?" was the researcher's one question before drafting (Jilleun, Zolin and Amy, 2026-11-17): once they answer it, the interview is drafted without
   * asking again whether they are ready.
   */
  /** Improve my questions, beside Build study while the review of what they brought waits: on builds with the improvements, off builds as written (Tamy, 2026-11-28). */
  const [improveOn, setImproveOn] = useState(true)
  const buildBrought = () => (improveOn ? onAnswerMode?.('review', IMPROVE_IT) : onAnswerMode?.('as-written', BUILD_IT_AS_IS))
  const [sawModeAsk, setSawModeAsk] = useState(false)
  if (modeAsk && !sawModeAsk) setSawModeAsk(true)
  if (!proposal && sawModeAsk) setSawModeAsk(false)
  const drafted = useRef(false)
  const draftNow = () => {
    if (drafted.current || !settings) return
    drafted.current = true
    onConfirmSettings(settings)
  }
  useEffect(() => {
    if (!proposal) drafted.current = false
  }, [proposal])
  useEffect(() => {
    if (readyToBuild && sawModeAsk && !modeAsk) draftNow()
  })
  /**
   * Build study clicked before the plan was ready (Tamy, 2026-11-27): the chat is asked to stop the questions and fill in the rest itself (the skip path, `skipsQuestions` and
   * `SKIP_ASKED`), and the study is built as soon as the plan is complete, with no click more.
   */
  const [buildWhenReady, setBuildWhenReady] = useState(false)
  if (!proposal && buildWhenReady) setBuildWhenReady(false)
  useEffect(() => {
    if (buildWhenReady && readyToBuild && !modeAsk) draftNow()
  })
  const buildEarly = () => {
    setBuildWhenReady(true)
    onSend(BUILD_NOW, null, pickedMode)
  }
  const mainRef = useRef<HTMLElement>(null)
  // The Study Plan's width: the divider between the chat and the plan is dragged (or moved with the arrow keys) to make the chat wider or narrower, kept for this viewer (Tamy,
  // 2026-11-18), as the builder's side panel does. Undefined until dragged: the plan keeps its widths by screen size.
  const [planWidth, setPlanWidth] = useState<number | undefined>(() => {
    try {
      const saved = Number(localStorage.getItem(PLAN_WIDTH_KEY))
      return saved >= MIN_PLAN_WIDTH ? saved : undefined
    } catch {
      return undefined
    }
  })
  const [resizingPlan, setResizingPlan] = useState(false)
  const resizePlan = (width: number) => {
    const main = mainRef.current
    // The chat keeps at least 400px: the main's width less its side padding (24 + 16), the divider (24) and the chat.
    const max = main ? main.clientWidth - 24 - 16 - 24 - 400 : width
    const next = Math.round(Math.max(MIN_PLAN_WIDTH, Math.min(max, width)))
    setPlanWidth(next)
    try {
      localStorage.setItem(PLAN_WIDTH_KEY, String(next))
    } catch {
      // The width is only a convenience.
    }
  }
  const startPlanResize = (e: React.PointerEvent) => {
    e.preventDefault()
    setResizingPlan(true)
    // The divider's line (at its left edge) follows the pointer: the plan is the main's right edge, less its right padding (16) and the divider (24).
    const move = (ev: PointerEvent) => {
      const right = mainRef.current?.getBoundingClientRect().right ?? window.innerWidth
      resizePlan(right - 16 - ev.clientX - 24)
    }
    const up = () => {
      setResizingPlan(false)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }
  // The options to answer with sit in the chat, under the reply that asks, as Claude shows them, not in the chat box (Tamy, 2026-12-02). A "Needs your input" pill above the box
  // scrolls back to them when they are out of view.
  const choicesNode: ReactNode =
            // How to treat what the researcher brought is chosen on the Study Plan (Improve my questions and Build study, Tamy 2026-11-28), not with options here; a typed answer still works.
            working || modeAsk ? undefined : link && !link.answered ? (
              <Choices title="Paste the link to the site or prototype, or skip it for now.">
                <ChatOption title="Skip" description="You can add the link later, on the screen recording questions." onClick={() => onSkipLink?.()} />
              </Choices>
            ) : improvement && !improvement.choice ? (
              improvement.changes.length > 1 ? (
                // Several suggestions: answered one at a time in the stepper, built on Done (2026-11-13). Typing "only 1 and 3" still works.
                <ChatStepper
                  title="Which improvements should I make?"
                  doneLabel="Build study"
                  disabled={status !== 'idle' || building}
                  items={improvement.changes.map((c, i) => ({
                    id: c.id,
                    label: `${i + 1}. ${c.label}${c.size === 'minor' ? ' (small fix)' : ''}`,
                    title: c.improved,
                    detail: `Now: ${c.original}${c.reason ? `\n${c.reason}` : ''}`,
                    choices: [
                      { value: 'accept', title: 'Make this change' },
                      { value: 'dismiss', title: 'Keep what I wrote' },
                    ],
                  }))}
                  onDone={(answers) => {
                    const numbers = improvement.changes.flatMap((c, i) => (answers[c.id] === 'accept' ? [i + 1] : []))
                    if (!numbers.length) onAnswerImprovement?.({ kind: 'asWritten' }, BUILD_AS_WRITTEN)
                    else if (numbers.length === improvement.changes.length) onAnswerImprovement?.({ kind: 'all' }, BUILD_WITH_IMPROVEMENTS)
                    else onAnswerImprovement?.({ kind: 'some', numbers }, `Build with improvements ${numbers.join(', ')}`)
                  }}
                />
              ) : (
              <Choices title="Shall I build your study as written, or with these improvements?">
                <ChatOption title={BUILD_AS_WRITTEN} description="Your goal, questions and messages stay exactly as you wrote them." onClick={() => onAnswerImprovement?.({ kind: 'asWritten' }, BUILD_AS_WRITTEN)} />
                <ChatOption title={BUILD_WITH_IMPROVEMENTS} description="Applies the suggestions above. You can also say which ones, for example “only 1 and 3”." onClick={() => onAnswerImprovement?.({ kind: 'all' }, BUILD_WITH_IMPROVEMENTS)} />
              </Choices>
              )
            ) : pending ? (
              !pending.choices?.length ? undefined : pending.multiple ? <MultiChoices key={`${pending.question}-${pending.choices.map((c) => c.label).join('|')}`} question={pending.question} choices={pending.choices} disabled={status !== 'idle' || building} onTicked={onTicked} onConfirm={(labels) => onSend(labels.join('\n'), null, pickedMode, labels)} /> : <Choices key={`${pending.question}-${pending.choices.map((c) => c.label).join('|')}`} title={pending.question}>
                {/* Picking an answer sends it, exactly as if the researcher had typed it, a moment after it shows as picked (`usePick`). */}
                {pending.choices?.map((c) => {
                  const key = `${c.label}-${c.description ?? ''}`
                  return (
                    <ChatOption
                      key={key}
                      title={c.label}
                      description={c.description}
                      className={choicePick.optionClass(key)}
                      disabled={status !== 'idle' || building || (!!choicePick.picked && choicePick.picked !== key)}
                      onClick={() => choicePick.pick(key, () => onSend(c.description ? `${c.label}: ${c.description}` : c.label, null, pickedMode))}
                    />
                  )
                })}
              </Choices>
            ) : proposal && method && !building && status === 'idle' && !nothingToConfirm && !settings ? (
              <SettingsChoices key={`${method}-${listMethods}`} method={method} proposal={proposal} mode={mode} ranking={typeRanking} list={listMethods} typed={typed} onTyped={() => setTyped(null)} onAnswer={onAnswerSetting} onPartial={(values) => setPartial((p) => ({ method, values: { ...(p?.method === method ? p.values : {}), ...values } }))} onConfirm={(confirmed) => setCollected({ method, settings: confirmed })} />
            ) : undefined
  /**
   * Without the Study Plan panel (first release, `FEATURES.studyPlanPanel` off; Tamy, 2026-12-15): Build study sits above the chat box from the moment the panel would have shown, and does
   * what the panel's Build study did. While the review of the questions they brought waits (where the panel showed the Improve my questions switch), Build study builds them as written and
   * an Improve my questions button on its right builds with the review's changes, as the switch on and Build study did.
   */
  const buildAbove = modeAsk && !working ? () => onAnswerMode?.('as-written', BUILD_IT_AS_IS) : readyToBuild && !sawModeAsk && !working ? draftNow : !sawModeAsk && !modeAsk && !working && !buildWhenReady ? buildEarly : undefined
  const showBuildAbove = !FEATURES.studyPlanPanel && showBrief && !!proposal && (!!buildAbove || !!modeAsk || !sawModeAsk)
  const planDone = cards.goal && cards.audience && cards.objectives
  const cardsByReply = FEATURES.studyPlanPanel ? null : replyPlanCards(messages)
  const planShownWidth = () => document.querySelector<HTMLElement>('aside[aria-label="Study plan"]')?.offsetWidth ?? MIN_PLAN_WIDTH
  return (
    <main ref={mainRef} className="relative flex min-h-0 flex-1 pb-4 pl-6 pr-4">
      {/* Build study: a screen of its own while the study is set up, so the click visibly did something (Zolin, 2026-11-16: "it just says building"). The questions are drafted and
          checked here now, not while the plan shows (2026-11-17), which took about 75 seconds in a live test, so it says how long to expect. */}
      {building && (
        <div role="status" aria-live="polite" className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-4 bg-background px-6 py-4 text-center">
          {/* The heading and a checklist of the build's steps, one done at a time (Tamy, 2026-11-17). */}
          {/* Leaving is safe: the build goes on and a toast says when it's ready (Kirsten's walkthrough, Tamy 2026-12-02). Under the heading, above the steps (Tamy, 2026-12-04). */}
          <div className="flex flex-col items-center gap-1">
            <p className="text-heading-h3 text-surface-foreground">Building your study…</p>
            <p className="text-body-small text-secondary-muted-foreground">You can leave this page. We’ll let you know when your study is ready.</p>
          </div>
          <BuildSteps steps={buildSteps} current={currentStep(buildSteps, buildStage)} />
        </div>
      )}
      {/* With the plan beside it the conversation takes the room the plan leaves, up to its usual width (Tamy, 2026-11-17: the plan holds only text cards now, so it keeps a steady width). */}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      {/* The list scrolls across the full width, so its scrollbar sits at the right edge of the screen; its content stays in the centred column. */}
      <div ref={log} className="min-h-0 flex-1 overflow-y-auto" role="log" aria-live="polite">
        {/* The messages keep the chat box's reading width (752px at most), with or without the Study Plan (Tamy, 2026-11-18). They are centred in the log's height while they
            fit, so each reply moves them up, and scroll as usual once there are more (Tamy, 2026-12-07; at the bottom, above the chat box, was tried first). */}
        <div className="mx-auto flex min-h-full w-full max-w-188 flex-col justify-center gap-4 px-6 py-4">
          {opening && openingArrived && (
            // What the AI needs, said before it asks anything (fixed text, no model call); the four labels match the plan checklist. It arrives after a short pause, with no
            // loading animation, so it reads as a message just sent (Tamy, 2026-11-25).
            <OpeningMessage large className={messages.length ? undefined : 'chat-enter'} />
          )}
          {messages.map((m) =>
            m.role === 'user' ? (
              <div key={m.id} className={`${enter(m.id)}flex justify-end`}>
                <UserMessageBubble
                  className="max-w-125"
                  attachments={
                    (m.file || m.stimuli?.length) && (
                      <>
                        {m.file && <FileAttachment name={m.file.name} type={m.file.type} />}
                        {m.stimuli?.map((s) => <FileAttachment key={s.name} name={s.name} type={stimulusType(s.name, s.kind)} />)}
                      </>
                    )
                  }
                  footer={
                    <Timestamp time={time(m.at)} timePosition="before">
                      <Button variant="ghost" size="icon-sm" aria-label="Copy message" onClick={() => copy(m.text)}>
                        <Copy size={14} />
                      </Button>
                      {editLast.button(m.id, m.text, m.id === lastUserId && status === 'idle' && !building && !method)}
                    </Timestamp>
                  }
                >
                  {editLast.editor(m.id) ?? <LongText text={m.text} />}
                </UserMessageBubble>
              </div>
            ) : (
              <div key={m.id} className={`${enter(m.id)}flex flex-col gap-4`}>
                {m.changes?.length ? (
                  // The suggested improvements: one card each, numbered as the researcher can name them ("only 1 and 3"), with the change struck and bold and why (Tamy, 2026-11-05).
                  <>
                    <p className="text-body-base text-surface-foreground">{suggestionsIntro(m.changes.length)}</p>
                    <ol className="flex flex-col gap-2">
                      {m.changes.map((c, i) => (
                        <li key={c.id}>
                          <TopicCard
                            title={`${i + 1}. ${c.label}`}
                            badge={c.size === 'minor' ? <Badge type="secondary">Small fix</Badge> : undefined}
                            description={
                              <span className="flex flex-col gap-1">
                                <DiffText mode="whole" className="text-body-base" before={c.original} after={c.improved} />
                                {c.probe ? <span className="text-body-small text-secondary-muted-foreground">The moderator also asks: {c.probe}</span> : null}
                                <span className="text-body-small text-secondary-muted-foreground">{c.reason}</span>
                              </span>
                            }
                          />
                        </li>
                      ))}
                    </ol>
                    <p className="text-body-base text-surface-foreground">{suggestionsOutro(m.changes.length)}</p>
                  </>
                ) : (
                  (m.proposal?.intro ?? m.text) && <ChatMarkdown text={((t) => (showsBriefCards(m.proposal, mode) ? withoutCardBullets(t) : t))(composeReply(m.proposal?.intro ?? m.text, m.improvedNote))} />
                )}
                {/* Without the Study Plan panel, each part of the plan this reply wrote or changed shows as a read-only card under its text (first release; Tamy, 2026-12-15). Not where
                    the rules flow already shows all three below. */}
                {m.proposal && !showsBriefCards(m.proposal, mode) && cardsByReply?.get(m.id)?.map((key) =>
                  key === 'goal' ? (
                    <BriefCard key={key} title="Research goal" support={BRIEF_SUPPORT.goal}>{m.proposal!.goal}</BriefCard>
                  ) : key === 'audience' ? (
                    <AudienceTopicCard key={key} text={m.proposal!.audience} selection={m.proposal!.audienceSelection} />
                  ) : (
                    <ObjectivesTopicCard key={key} objectives={m.proposal!.objectives} />
                  ),
                )}
                {/* The message ends with the question it asks, unless the reply already says it. While its choices are open above the input, the card's title asks it, so the message
                    doesn't say it twice (Tamy, 2026-11-30, UX writing review; it showed in both from 2026-11-13); once answered the card goes and the message keeps the question. */}
                {m.proposal?.clarifications.filter((c) => !(m.proposal?.intro ?? '').includes(c.question.trim()) && !(optionsShown && m === lastAi && c.question === pending?.question)).map((c) => (
                  <p key={c.question} className="text-body-base text-surface-foreground">
                    {c.question}
                  </p>
                ))}
                {m.proposal && m.proposal.agentAsked === undefined && m.proposal.clarifications.length === 0 && (mode !== 'review' || !m.proposal.questions.length) && (
                  <>
                    {/* Auto shows what it drafted in the message; Manual shows it in the study plan beside the chat. */}
                    {mode === 'review' && (
                      <>
                        <BriefCard title="Research goal" support={BRIEF_SUPPORT.goal} badge={briefTag(m.proposal, 'goal', m.proposal.goal, 'research goal', kept, (key) => setKept((k) => [...k, key]), (request) => onSend(request, null, pickedMode))}>{m.proposal.goal}</BriefCard>
                        <AudienceTopicCard text={m.proposal.audience} selection={m.proposal.audienceSelection} badge={briefTag(m.proposal, 'audience', m.proposal.audience, 'audience profile', kept, (key) => setKept((k) => [...k, key]), (request) => onSend(request, null, pickedMode))} />
                        <ObjectivesTopicCard objectives={m.proposal.objectives} badge={briefTag(m.proposal, 'objectives', (m.proposal.objectives ?? []).join('\n'), 'learning objectives', kept, (key) => setKept((k) => [...k, key]), (request) => onSend(request, null, pickedMode))} />
                      </>
                    )}
                    {m.proposal.outro && <p className="text-body-base text-surface-foreground">{m.proposal.outro}</p>}
                  </>
                )}
                {/* What Improve it would change, before "Make these improvements, or build it as written?": a heading per question that says what the changes do, and the changes as steps. */}
                {m.preview && <ChangesPreview changes={m.preview} total={m.previewTotal} fit={m.previewFit} />}
                {/* What the chat said next when it moved on by itself (the research method step): part of the same reply. */}
                {m.followUp && <ChatMarkdown text={m.followUp} />}
                <Timestamp time={time(m.at)} timePosition="after">
                  <Button variant="ghost" size="icon-sm" aria-label="Copy reply" onClick={() => copy(m.proposal ? [m.proposal.goal, m.proposal.audience, ...(m.proposal.objectives ?? []).map((o) => `- ${o}`)].join('\n') : m.text)}>
                    <Copy size={14} />
                  </Button>
                  {votes.buttons(m.id, m.logId)}
                  {/* Ask again redoes the last turn, a way back like undo, so it is off with it for the first release (Tamy, 2026-11-17). */}
                  {FEATURES.chatUndo && m.proposal && m.id === messages[messages.length - 1]?.id && (
                    <Button variant="ghost" size="icon-sm" aria-label="Ask again" disabled={status !== 'idle' || building} onClick={onRegenerate}>
                      <ArrowClockwise size={14} />
                    </Button>
                  )}
                </Timestamp>
                {votes.panel(m.id, m.logId)}
              </div>
            ),
          )}
          {choicesNode && (
            <div ref={choices.ref} className="chat-enter overflow-hidden rounded-2xl border border-border bg-surface">
              {choicesNode}
            </div>
          )}
          {status !== 'idle' && <AIMiniAvatar status="thinking" label={STATUS_LABELS[status] ?? thinkingLabel(!!proposal && anyPlanCard(cards), planComplete)} />}
          {error && status === 'idle' && (
            <div role="alert" className="flex flex-col items-start gap-3 rounded-xl border border-border bg-surface p-4 text-body-base text-surface-foreground">
              <p>{error} Nothing was changed, so you can try again in a moment.</p>
              <Button variant="outline" onClick={onRegenerate}>
                <ArrowClockwise size={16} aria-hidden />
                Try again
              </Button>
            </div>
          )}
        </div>
      </div>

      {/* The chat box: 752px at most, centred, like the messages (Tamy, 2026-11-18). */}
      <div className="mx-auto flex w-full max-w-188 flex-col gap-8 px-6 pt-8">
        <input
          ref={picker}
          type="file"
          // Images and videos too, as stimuli to show respondents (Tamy, 2026-12-04); several at once.
          accept=".pdf,.doc,.docx,.txt,image/*,video/*"
          multiple
          className="sr-only"
          tabIndex={-1}
          aria-label="Attach a file"
          onChange={(e) => {
            const picked = [...(e.target.files ?? [])]
            e.target.value = ''
            const media = picked.filter(isStimulusFile)
            const doc = picked.find((f) => !isStimulusFile(f))
            if (doc) void readIntakeFile(doc).then(setFile)
            if (media.length) void Promise.all(media.map(readStimulus)).then((read) => setStimuli((all) => [...all.filter((s) => !read.some((r) => r.name === s.name)), ...read]))
          }}
        />
        {/* The disclaimer sits 4px under the chat box (Tamy, 2026-11-17). */}
        <div className="flex flex-col gap-1">
        {choicesNode && !choices.inView && (
          <button
            type="button"
            // Centred over the chat box, with a down caret: it takes them to the question waiting for them (Tamy, 2026-12-02).
            className="self-center rounded-sm focus-visible:outline-2 focus-visible:outline-ring"
            onClick={() => {
              const box = log.current
              const target = choices.el
              if (box && target) box.scrollTo({ top: box.scrollTop + target.getBoundingClientRect().top - box.getBoundingClientRect().top - 16, behavior: "smooth" })
            }}
          >
            <StatusTag status="pending">
              Needs your input
              <CaretDown size={12} aria-hidden />
            </StatusTag>
          </button>
        )}
        {showBuildAbove && (
          // Above the chat box, as Review study is in the builder's chat (Tamy, 2026-12-15): Build study, outline until the plan is complete; with the review of their questions waiting,
          // Improve my questions on its right, the primary action. Both wait while the chat works.
          <div className="mb-2 flex gap-2">
            <Button variant={planDone && !modeAsk ? 'default' : 'outline'} disabled={!buildAbove || building} onClick={buildAbove}>
              Build study
            </Button>
            {!!modeAsk && (
              <Button disabled={working || building} onClick={() => onAnswerMode?.('review', IMPROVE_IT)}>
                Improve my questions
              </Button>
            )}
          </div>
        )}
        <span className="sr-only" aria-live="polite">{showBuildAbove && modeAsk ? 'Improve my questions is available' : ''}</span>
        <ChatInput
          value={draft}
          onValueChange={setDraft}
          onSubmit={send}
          onPaste={(e) => pasteAsFile(e, file, setFile)}
          placeholder={opening && messages.length === 0 ? OPENING_PLACEHOLDER : optionsShown ? optionsPlaceholder : awaitingAnswers ? 'Answer the question above, or ask me anything…' : proposal ? 'Add context, ask for changes, or ask me anything…' : 'Describe what you want to learn, or ask me anything…'}
          aria-label={awaitingAnswers ? 'Answer the question, or ask me anything' : 'Add context, ask for changes, or ask me anything'}
          onAttach={() => picker.current?.click()}
          attachLabel="Attach a brief"
          disabled={status !== 'idle' || building}
          quotes={quotes.map((q) => (
            <QuoteChip key={q.key} quote={q.label} hasComment={!!q.comment} removeLabel={`Remove “${q.label}”`} onRemove={() => setQuotes((all) => all.filter((x) => x.key !== q.key))} />
          ))}
          attachments={
            file || stimuli.length ? (
              <>
                {file && <FileAttachment name={file.name} type={file.type} onRemove={() => setFile(null)} removeLabel={`Remove ${file.name}`} />}
                {stimuli.map((s) => (
                  <FileAttachment key={s.name} name={s.name} type={stimulusType(s.name, s.kind)} onRemove={() => setStimuli((all) => all.filter((x) => x.name !== s.name))} removeLabel={`Remove ${s.name}`} />
                ))}
              </>
            ) : undefined
          }
        />
        <AiDisclaimer />
        </div>
      </div>
      </div>
      {FEATURES.studyPlanPanel && showBrief && proposal && (
        // The divider between the chat and the plan: drag it, or focus it and use the arrow keys, to make the chat wider or narrower. Its line sits right against the chat's scrollbar (Tamy, 2026-11-18).
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize the chat and the study plan"
          aria-valuemin={MIN_PLAN_WIDTH}
          aria-valuenow={planWidth}
          tabIndex={0}
          onPointerDown={startPlanResize}
          onKeyDown={(e) => {
            if (e.key === 'ArrowLeft') resizePlan((planWidth ?? planShownWidth()) + 16)
            if (e.key === 'ArrowRight') resizePlan((planWidth ?? planShownWidth()) - 16)
          }}
          className="group mt-4 flex w-6 shrink-0 cursor-col-resize justify-start focus-visible:outline-none"
        >
          <span className={`w-0.5 rounded-full transition-colors group-hover:bg-border group-focus-visible:bg-accent-foreground ${resizingPlan ? 'bg-accent-foreground' : ''}`} />
        </div>
      )}
      {commentFor && (
        <SelectionComment
          open
          requireComment
          anchorRect={commentFor.rect}
          align="start"
          aria-label={`Comment on ${commentFor.quote.label}`}
          placeholder="Add a comment"
          sendLabel="Send"
          onOpenChange={(open) => !open && setCommentFor(null)}
          onSubmit={attach}
        />
      )}
      {FEATURES.studyPlanPanel && showBrief && proposal && <div className="contents"><AskAiContext.Provider value={{ ids: commentFor ? [commentFor.quote.key] : [], toggle: toggleAsk }}><StudyPlanPanel proposal={proposal} cards={cards} working={working} onBuild={modeAsk && !working ? buildBrought : readyToBuild && !sawModeAsk && !working ? draftNow : !sawModeAsk && !modeAsk && !working && !buildWhenReady ? buildEarly : undefined} showBuild={!!modeAsk || !sawModeAsk} improve={modeAsk ? { on: improveOn, onChange: setImproveOn } : undefined} building={building} width={planWidth} /></AskAiContext.Provider></div>}
    </main>
  )
}
