import { OpeningMessage, isOpeningText } from './OpeningMessage'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { chatPlaceholder } from '../askAiQuotes'
import { probeNote } from '../suggestions'
import { AskAiInput,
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
  Timestamp,
  Toggle,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
  UserMessageBubble,
  QuoteChip,
  ChatMarkdown,
} from '@discuss-ds/ui'
import { ChatCircle, CheckCircle, Copy, Lightbulb, Minus, Warning, X } from '@phosphor-icons/react'
import { BRIEF_STEP_LABELS, type BriefStepField, type ChatBlock, type ChatMessage, type ChatStatus, type MissingInputs } from '../ai/useGeminiChat'
import type { IntakeFile } from '../ai/intake'
import { ASK_AI_WIDTH } from './SlidePanel'
import { useReplyVotes } from './ReplyVotes'
import { readIntakeFile } from '../lib'
import { type QuestionKind, type SuggestedChange } from '../types'
import { KindIcon } from './QuestionTypeMenu'
import { AudienceTopicCard } from './AudienceTopicCard'
import { BRIEF_SUPPORT, BriefCard, withoutCardBullets } from './BriefCard'
import { ObjectivesTopicCard } from './ObjectivesTopicCard'
import { RecommendationRow as Row } from './RecommendationRow'
import { ANSWER_PAUSE_MS, ChatStepper, type StepperItem } from './ChatStepper'
import { AiDisclaimer } from './AiDisclaimer'
import { useEditLast } from './EditLastMessage'
import { actionFirst } from '../actionFirst'
import { FEATURES } from '../features'


export type ChatLayout = 'floating' | 'sidebar' | 'full'

const LAYOUTS: { value: ChatLayout; label: string }[] = [
  { value: 'floating', label: 'Floating' },
  { value: 'sidebar', label: 'Sidebar' },
  { value: 'full', label: 'Full screen' },
]

/** The view-switcher glyph: a window with the chat's place filled in (a corner, the left half since the sidebar chat moved to the left panel on 2026-11-25, or all of it). */
function LayoutGlyph({ layout }: { layout: ChatLayout }) {
  return (
    <span className="flex h-4 w-[19px] shrink-0 gap-px rounded-[2px] border border-current p-px" aria-hidden>
      <span className={layout === 'floating' ? 'mt-auto ml-auto h-1.5 w-2 rounded-[1px] bg-current' : layout === 'sidebar' ? 'h-full min-w-px flex-1 rounded-[1.5px] bg-current' : 'h-full w-full rounded-[1px] bg-current'} />
      {layout === 'sidebar' && <span className="h-full min-w-px flex-1" />}
    </span>
  )
}

interface Props {
  messages: ChatMessage[]
  status: ChatStatus
  draft: string
  onDraftChange: (v: string) => void
  /** `step`: the review step shown when the message was sent (Tamy, 2026-12-04): the message is a reply to it. */
  onSend: (text: string, file?: IntakeFile | null, step?: { messageId: string; stepId: string }) => void
  /** The items attached with Ask AI, shown as quotes above the chat box (Tamy, 2026-12-02). */
  quotes?: { key: string; label: string; comment: string }[]
  onRemoveQuote?: (key: string) => void
  /** Things the AI can do for the researcher right away, shown one per line in a new chat (Fix all issues …). */
  starters?: { title: string; description?: string; onClick: () => void }[]
  /** Review study, always above the chat box (Jilleun, 2026-11-18 and 2026-11-20: a quick action so researchers know they can ask for a review). Unset while there is nothing to review. */
  onReviewStudy?: () => void
  /** Edits the researcher's last typed request and asks again (what its reply changed is undone unless the study was edited since). */
  onEditLast?: (text: string) => void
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
  /** On a phone, where the chat opens over the screen: its X (Tamy, 2026-12-29). */
  onClose?: () => void
  /** On a phone during a review the chat has half the screen (Tamy, 2026-12-29): no header, as the review's card has its own title and X. */
  half?: boolean
  /** A file picked outside the chat (a phone's Ask AI box): attached here once, then `onPickedFileRead` clears it. */
  pickedFile?: File | null
  onPickedFileRead?: () => void
  /** Phones: the message box shows only once the researcher taps to write, and goes once the message is sent (Tamy, 2026-12-29). Not given on wider windows, where it always shows. */
  writing?: boolean
  onWritingChange?: (writing: boolean) => void
  /** Scrolls to and selects a question (by its 1-based number). */
  onSelectQuestion?: (number: number) => void
  /** Scrolls to a question without selecting it, so the chat stays open (the stepper's steps). */
  /** Shows a question on the canvas while a review step is about it (null: no question, the highlight goes). */
  /** With the new wording a step proposes for that question, shown on its canvas card. */
  onShowQuestion?: (number: number | null, proposed?: { text?: string; options?: string[]; context?: string; remove?: boolean; add?: { kind: QuestionKind; text: string; options?: string[] }; convert?: { to: QuestionKind; text: string; options: string[] }; followUps?: number }, field?: BriefStepField) => void
  /** The researcher skipped the open review: it closes with nothing changed. */
  onSkipReview?: (messageId: string) => void
  /** Creates a suggested question in the activity. */
  /** Replaces a question's wording with the AI's suggestion (only when the researcher asks). */
  onApplySuggestion?: (messageId: string, number: number) => void
  /** The id of the open activity, and the restore of the version before a request the researcher sent (a message with a snapshot of this activity). */
  activityId?: string
  onRestore?: (messageId: string) => void
  onCreateRecommendation?: (messageId: string, item: Extract<ChatBlock, { type: 'recommendations' }>['items'][number]) => void
  /** Done on a review's stepper: the answer to each finding (`accept` or `dismiss`, by step id: `issue:<number>` or `rec:<id>`). */
  onResolveReview?: (messageId: string, answers: Record<string, string>) => void
  /** One finding answered on the review's stepper, acting at once (Tamy, 2026-12-01): `improve` or `accept` changes the study now, `dismiss` leaves it. */
  onAnswerReview?: (messageId: string, stepId: string, value: string) => void
  /** The improvements the AI suggested for what the researcher wrote, waiting for their answer: listed at the end of the conversation, with the two answers as buttons (they can also say it in the chat). */
  suggestions?: SuggestedChange[]
  /** Applies the suggestions with these ids (all of them without ids), and dismisses the others. */
  onApplySuggestions?: (ids?: string[]) => void
  onDismissSuggestions?: () => void
  /** Review study was clicked while suggestions wait: they show, one at a time, in the chat box (Tamy, 2026-12-01: only in review mode, in the card the review uses). */
  reviewingSuggestions?: boolean
  /** The step showing is about this suggestion (its key): the canvas selects what it changes. */
  /** With the suggestion's new text, shown on the card that holds it when it is one text (a question's, the welcome, goodbye or goal). */
  onShowSuggestion?: (key: string, improved?: string) => void
  /** What the status line says while the AI works: what it is doing, or nothing (the design system's own word) while it is thinking (Tamy, 2026-12-01). */
  statusText?: string
  /** Apply or Dismiss on one suggestion, acting at once. */
  onAnswerSuggestion?: (id: string, apply: boolean) => void
  /** The X of the suggestions in review mode: leaves review mode (any not answered keep waiting). */
  onCloseSuggestions?: () => void
}

/**
 * The suggested improvements waiting for an answer, one at a time (the chat stepper, Tamy and Zolin 2026-11-13): what each changes, how it reads now, the suggestion and why. Nothing is
 * changed until the researcher clicks Done; then the accepted ones are applied and the others dismissed.
 */
/** A suggestion that rewords one text shown on a card: a question's text, the welcome, goodbye or research goal. */
const onCard = (key: string) => /^q:[^:]+:text$/.test(key) || key === 'welcome' || key === 'goodbye' || key === 'goal'

function SuggestionsCard({ changes: waiting, busy, onApply, onAnswer, onShow, onClose, action }: { action?: ReactNode; changes: SuggestedChange[]; busy: boolean; onApply?: (ids: string[]) => void; onAnswer?: (id: string, apply: boolean) => void; onShow?: (key: string, improved?: string) => void; onClose?: () => void }) {
  // The suggestions as they were when the review opened: an applied one stays, showing "Applied" (Tamy, 2026-12-01), though it is no longer waiting.
  const [changes] = useState(waiting)
  const [answered, setAnswered] = useState<Record<string, string>>({})
  const items: StepperItem[] = changes.map((c) => ({
    id: c.id,
    // The canvas selects what this step changes, as a review step does (Tamy, 2026-12-01).
    onShow: onShow ? () => onShow(c.key, c.improved) : undefined,
    label: `${c.label}${c.size === 'minor' ? ' (small fix)' : ''}`,
    // Why, as the title; then the current text crossed out and the suggestion (Tamy, 2026-12-01).
    title: c.reason || 'Suggested rewording',
    // One text's rewording shows on its card (Tamy, 2026-12-01); answer options, splits and merges stay here.
    ...(onCard(c.key) ? {} : { rewording: { current: c.original, recommended: <>{c.improved}{probeNote(c)}</> } }),
    choices: [
      // Always Dismiss and Accept, as the review (Tamy, 2026-12-01).
      { value: 'accept', title: 'Apply', doneTitle: 'Applied' },
      { value: 'dismiss', title: 'Dismiss', doneTitle: 'Dismissed' },
    ],
  }))
  return (
    <ChatStepper
      title={`Suggested improvements (${changes.length})`}
      items={items}
      disabled={busy}
      onDone={(answers) => onApply?.(changes.filter((c) => answers[c.id] === 'accept').map((c) => c.id))}
      // Apply applies and Dismiss drops each one at once (Tamy, 2026-12-01: "when I click apply, AI is not applying": it only marked it until Done).
      onPick={
        onAnswer
          ? (id, value) => {
              if (answered[id]) return
              const next = { ...answered, [id]: value }
              setAnswered(next)
              onAnswer(id, value === 'accept')
              // Every suggestion answered: review mode ends by itself (Tamy, 2026-12-01).
              if (changes.every((c) => c.id in next)) window.setTimeout(() => onClose?.(), ANSWER_PAUSE_MS)
            }
          : undefined
      }
      picked={answered}
      onSkip={onClose}
      action={action}
      skipLabel="Close review"
    />
  )
}

/** A review is waiting for the researcher's answers: it has findings to answer and was not resolved yet. */
export const isOpenReview = (m: ChatMessage) => m.role === 'ai' && !m.resolved && !!m.blocks?.some((b) => b.type === 'recommendations' || b.type === 'brief' || b.type === 'study' || b.items.some((i) => 'tone' in i && i.tone === 'quality'))

/**
 * A review's findings as steps (Tamy, 2026-11-16): one step per question, however many notes it has, with one recommendation that covers them all (the notes joined), and one per question to
 * add. A question is named by its number only, and is shown and highlighted on the canvas while its step is open. The answers are Apply (Tamy, 2026-12-01; it was Accept, Zolin 2026-11-17) or Dismiss, and an applied step shows "Applied".
 */
function ReviewStepper({ message, busy, onShowQuestion, onResolve, onAnswer, onSkip, onStep, action }: { action?: ReactNode; message: ChatMessage; busy: boolean; onShowQuestion?: Props['onShowQuestion']; onAnswer?: Props['onAnswerReview']; onResolve?: Props['onResolveReview']; onSkip?: Props['onSkipReview']; /** The step now shown, so a message typed meanwhile is a reply to it. */ onStep?: (id: string) => void }) {
  /** The findings answered so far (each acted on when answered). */
  const [answered, setAnswered] = useState<Record<string, string>>({})
  /** The step on screen. */
  const [shown, setShown] = useState<string | null>(null)
  const items: StepperItem[] = []
  // The research goal and the audience profile first, as the study's foundation (Tamy, 2026-12-01): the note, and the rewording when the review wrote one.
  for (const block of message.blocks ?? [])
    if (block.type === 'brief')
      for (const b of block.items)
        items.push({
          id: `brief:${b.field}`,
          label: BRIEF_STEP_LABELS[b.field],
          // The action first, then why (Tamy, 2026-12-01), as every step.
          title: actionFirst(/[.!?]$/.test(b.note) ? b.note : `${b.note}.`),
          // Its rewording shows on its card: the Summary's, or the AI Moderator tab's for the background context (Tamy, 2026-12-01, 2026-12-04).
          onShow: onShowQuestion ? () => onShowQuestion(null, b.suggestion ? { text: b.suggestion } : undefined, b.field) : undefined,
          choices: [
            { value: 'improve', title: 'Apply', doneTitle: 'Applied' },
            { value: 'dismiss', title: 'Dismiss' },
          ],
        })
  // Then the notes on the study as a whole (Tamy, 2026-12-01: they were under the Summary's numbers).
  for (const block of message.blocks ?? [])
    if (block.type === 'study')
      for (const s of block.items)
        items.push({
          id: `study:${s.rule}`,
          label: 'Study',
          title: actionFirst(s.note),
          onShow: onShowQuestion ? () => onShowQuestion(null) : undefined,
          choices: [
            { value: 'improve', title: 'Apply', doneTitle: 'Applied' },
            { value: 'dismiss', title: 'Dismiss' },
          ],
        })
  const notesBy = new Map<number, string[]>()
  // The Context for AI recommended for a question whose probes have none (shown under its recommendation, filled in by Accept).
  const contextBy = new Map<number, string>()
  // The question's better wording, when the review wrote one: shown against its current text.
  const rewordBy = new Map<number, { text?: string; options?: string[]; remove?: boolean; add?: { kind: QuestionKind; text: string }; convert?: { to: QuestionKind; text: string; options: string[] }; followUps?: number }>()
  const plainBy = new Map<number, { text: string; kind: QuestionKind; suggestion?: string; options?: string[]; remove?: boolean; split?: { first: string; second: string }; convert?: { to: QuestionKind; text: string; options: string[] }; followUps?: number }[]>()
  for (const block of message.blocks ?? [])
    if (block.type === 'issues')
      for (const i of block.items.filter((x) => x.tone === 'quality')) {
        notesBy.set(i.number, [...new Set([...(notesBy.get(i.number) ?? []), i.note.trim()])])
        if (i.context) contextBy.set(i.number, i.context)
        if (!i.context) plainBy.set(i.number, [...(plainBy.get(i.number) ?? []), i])
      }
  // Shown only where Apply writes exactly that wording: one note with a rewording (several notes are rewritten by the AI together).
  for (const [number, list] of plainBy) {
    const [only] = list
    if (list.length !== 1) continue
    const text = only.suggestion && only.suggestion !== only.text ? only.suggestion : undefined
    if (only.remove) rewordBy.set(number, { remove: true })
    // Made closed: the question as it would be, in its place on the canvas.
    else if (only.convert) rewordBy.set(number, { convert: only.convert })
    // Fewer follow-ups: the card's follow-ups tag shows the change.
    else if (only.followUps !== undefined) rewordBy.set(number, { followUps: only.followUps })
    // Two questions in one: the first part as a rewording of this one, the second as a ghost card below it.
    else if (only.split) rewordBy.set(number, { text: only.split.first, add: { kind: only.kind, text: only.split.second } })
    else if (text || only.options) rewordBy.set(number, { ...(text ? { text } : {}), ...(only.options ? { options: only.options } : {}) })
  }
  for (const [number, notes] of [...notesBy].sort((a, b) => a[0] - b[0]))
    items.push({
      id: `issue:${number}`,
      label: `Question ${number}`,
      title: notes.map((n) => actionFirst(/[.!?]$/.test(n) ? n : `${n}.`)).join(' '),
      // A rewording shows on the question's canvas card, not here (Tamy, 2026-12-01: "this should be in the question card in canvas").
      onShow: onShowQuestion ? () => onShowQuestion(number, { ...rewordBy.get(number), ...(contextBy.has(number) ? { context: contextBy.get(number) } : {}) }) : undefined,
      choices: [
        { value: 'improve', title: 'Apply', doneTitle: rewordBy.get(number)?.remove ? 'Removed' : 'Applied' },
        { value: 'dismiss', title: 'Dismiss' },
      ],
    })
  for (const block of message.blocks ?? [])
    if (block.type === 'recommendations')
      for (const r of block.items)
        items.push({
          id: `rec:${r.id}`,
          label: 'Question to add',
          // The action, then why; the question itself is on its ghost card (Tamy, 2026-12-01: "it shouldn't contain the question content").
          title: `Add this question. ${r.note?.trim() || 'It covers a learning objective no question covers yet.'}`,
          // Shown on the canvas as a ghost card where Apply adds it (Tamy, 2026-12-01).
          onShow: onShowQuestion ? () => onShowQuestion(null, { add: { kind: r.kind, text: r.text, options: r.options } }) : undefined,
          choices: [
            { value: 'accept', title: 'Apply', doneTitle: 'Applied' },
            { value: 'dismiss', title: 'Dismiss' },
          ],
        })
  // Each finding acts as soon as it is answered (Tamy, 2026-12-01: "Ensure buttons are always dismiss and accept"; there was a Done): Apply changes the study (Tamy, 2026-12-01: "the button should be apply and not accept") and the step then shows
  // "Applied" with a check, without Dismiss. The X closes the review, recording the answers given.
  // The step shown is reported, so a message typed meanwhile replies to it; when a reply rewrote it, its new wording is shown on the canvas again (Tamy, 2026-12-04).
  const tracked = items.map((it) => ({ ...it, onShow: () => { setShown(it.id); onStep?.(it.id); it.onShow?.() } }))
  const shownItem = items.find((it) => it.id === shown)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => shownItem?.onShow?.(), [shownItem?.title])
  if (onAnswer && !message.resolved) {
    return (
      <ChatStepper
        title="Improve your study"
        items={tracked}
        picked={answered}
        disabled={busy}
        onDone={() => undefined}
        onPick={(id, value) => {
          if (answered[id]) return
          const next = { ...answered, [id]: value }
          setAnswered(next)
          onAnswer(message.id, id, value)
          // Every finding answered: review mode ends by itself (Tamy, 2026-12-01).
          if (items.every((i) => i.id in next)) window.setTimeout(() => onResolve?.(message.id, next), ANSWER_PAUSE_MS)
        }}
        action={action}
        onSkip={() => (Object.keys(answered).length ? onResolve?.(message.id, answered) : onSkip?.(message.id))}
        skipLabel="Close review"
      />
    )
  }
  return <ChatStepper title={message.resolved ? "Study review" : "Improve your study"}
        summaryCard items={items} resolved={message.resolved} disabled={busy} onDone={(answers) => onResolve?.(message.id, answers)} onSkip={onSkip && (() => onSkip(message.id))} skipLabel="Skip review" />
}

/** Where this viewer's floating chat was dragged to. */
const FLOAT_KEY = 'activity-builder:floating-chat'

const time = (d: Date) => d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })

function Blocks({
  message,
  busy,
  onSelectQuestion,
  onCreate,
  onApply,
}: {
  message: ChatMessage
  busy: boolean
  onSelectQuestion?: Props['onSelectQuestion']
  onCreate?: Props['onCreateRecommendation']
  onApply?: Props['onApplySuggestion']
}) {
  // A review's findings (quality notes and questions to add) are answered one at a time in the stepper (2026-11-13); errors (a type the method doesn't offer) stay listed.
  const reviewed = !!message.blocks?.some((b) => b.type === 'recommendations' || b.type === 'brief' || b.type === 'study' || b.items.some((i) => 'tone' in i && i.tone === 'quality'))
  if (reviewed) {
    const errors = message.blocks!.flatMap((b) => (b.type === 'issues' ? [{ ...b, items: b.items.filter((i) => i.tone === 'error') }] : [])).filter((b) => b.items.length)
    return (
      <>
        {errors.length > 0 && <Blocks message={{ ...message, blocks: errors }} busy={busy} onSelectQuestion={onSelectQuestion} onApply={onApply} />}
        {/* While it waits for answers the review is in the chat box (ChatInput's choices, as in the setup); once answered, the message shows what was chosen. */}
        {message.resolved && <ReviewStepper message={message} busy={busy} />}
      </>
    )
  }
  const render = (block: ChatBlock, index: number) =>
    block.type === 'brief' || block.type === 'study' ? null : block.type === 'issues' ? (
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
            icon={<KindIcon kind={r.kind} size={16} />}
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

export function ChatPanel({ statusText, onAnswerReview, onCloseSuggestions, suggestions, onApplySuggestions, reviewingSuggestions, onShowSuggestion, onAnswerSuggestion, messages, status, draft, onDraftChange, onSend, quotes = [], onRemoveQuote, layout, onLayoutChange, onCollapse, onClose, half, pickedFile, onPickedFileRead, writing = true, onWritingChange, onSelectQuestion, onShowQuestion, onSkipReview, onApplySuggestion, onCreateRecommendation, onResolveReview, starters, activityId, onRestore, onReviewStudy, onEditLast }: Props) {
  /** The review step on screen (`ReviewStepper`), for a message typed while it shows. */
  const reviewStep = useRef<string | null>(null)
  // The last typed request can be edited and asked again (Tamy, 2026-11-20).
  const editLast = useEditLast(onEditLast)
  const lastUserId = messages.filter((x) => x.role === 'user').at(-1)?.id
  const votes = useReplyVotes('chat')
  const log = useRef<HTMLDivElement>(null)
  const picker = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<IntakeFile | null>(null)
  useEffect(() => {
    if (!pickedFile) return
    void readIntakeFile(pickedFile).then(setFile)
    onPickedFileRead?.()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pickedFile])
  useEffect(() => {
    const el = log.current
    if (el) el.scrollTop = el.scrollHeight
    // `writing` and `file`: the message box takes more room then, and must not cover the last message.
  }, [messages, status, writing, file])

  // Switching or starting a conversation while the AI is working would send its reply to the wrong one.
  const busy = status !== 'idle'
  /** The latest review still waiting for answers: shown in the chat box. */
  const openReview = [...messages].reverse().find(isOpenReview)
  // Review study hides as soon as it is clicked, while the AI prepares the review (Tamy, 2026-12-01), until the review shows (it then stays hidden in review mode) or the AI is done.
  const [reviewAsked, setReviewAsked] = useState(false)
  const wasBusy = useRef(false)
  useEffect(() => {
    if (openReview || reviewingSuggestions || (wasBusy.current && status === 'idle')) setReviewAsked(false)
    wasBusy.current = status !== 'idle'
  }, [status, openReview, reviewingSuggestions])
  // Where the floating chat was dragged to, from its corner (bottom right), kept for this viewer; it never leaves the page (2026-11-13: Lev asked to move it).
  const panel = useRef<HTMLElement>(null)
  const [offset, setOffset] = useState<{ x: number; y: number }>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(FLOAT_KEY) ?? 'null') as { x?: unknown; y?: unknown } | null
      return saved && typeof saved.x === 'number' && typeof saved.y === 'number' ? { x: saved.x, y: saved.y } : { x: 0, y: 0 }
    } catch {
      return { x: 0, y: 0 }
    }
  })
  const startDrag = (e: React.PointerEvent) => {
    const box = panel.current
    const area = box?.offsetParent as HTMLElement | null
    if (!box || !area) return
    e.preventDefault()
    const from = { x: e.clientX - offset.x, y: e.clientY - offset.y }
    // From the corner it is anchored to, it can move left and up until it reaches the other edges (16px margin on each side).
    const maxLeft = -(area.clientWidth - box.offsetWidth - 32)
    const maxUp = -(area.clientHeight - box.offsetHeight - 32)
    let last = offset
    const move = (ev: PointerEvent) => {
      last = { x: Math.min(0, Math.max(maxLeft, ev.clientX - from.x)), y: Math.min(0, Math.max(maxUp, ev.clientY - from.y)) }
      setOffset(last)
    }
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      try {
        localStorage.setItem(FLOAT_KEY, JSON.stringify(last))
      } catch {
        // The position is only a convenience.
      }
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }
  const copy = (text: string) => navigator.clipboard?.writeText(text).catch(() => undefined)

  // A phone's review has no message box until Reply is tapped (again hides it).
  const reply = half ? (
    <Button type="button" variant="ghost" size="icon-sm" className={writing ? 'bg-accent-soft' : undefined} aria-label="Reply to this step" aria-pressed={writing} onClick={() => onWritingChange?.(!writing)}>
      <ChatCircle size={16} aria-hidden />
    </Button>
  ) : undefined
  // The review waiting for answers (the AI review, or the suggested improvements in review mode), one step at a time.
  const reviewSteps = openReview ? (
    <ReviewStepper key={openReview.id} message={openReview} busy={busy} onShowQuestion={onShowQuestion} onResolve={onResolveReview} onAnswer={onAnswerReview} onSkip={onSkipReview} onStep={(id) => (reviewStep.current = id)} action={reply} />
  ) : reviewingSuggestions ? (
    <SuggestionsCard changes={suggestions ?? []} busy={busy} onApply={onApplySuggestions} onAnswer={onAnswerSuggestion} onShow={onShowSuggestion} onClose={onCloseSuggestions} action={reply} />
  ) : undefined
  const send = (v: string) => {
    onSend(v, file, openReview && reviewStep.current ? { messageId: openReview.id, stepId: reviewStep.current } : undefined)
    onDraftChange('')
    setFile(null)
    onWritingChange?.(false)
  }
  // A phone's review, in half the screen (Tamy, 2026-12-29): only the step, and a one-line reply box once Reply is tapped. The step's text scrolls between its title, with the X, and its answers, so those always show; its label is only read aloud, as the card above names it.
  if (half)
    return (
      <aside ref={panel} className="flex h-full shrink-0 flex-col gap-2 bg-background px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]" style={{ width: ASK_AI_WIDTH }} aria-label="AI assistant">
        <div className="min-h-0 flex-1 overflow-hidden rounded-2xl border border-border bg-surface shadow-xs *:h-full [&_.review-step]:min-h-0 [&_.review-step]:flex-1 [&_.review-step]:overflow-y-auto [&_.review-step]:py-2 [&_.review-step>p:first-child:not(:last-child)]:sr-only [&>div>div]:px-4 [&>div>div:first-child]:py-2 [&>div>div:last-child]:border-b-0 [&>div>div:last-child]:py-2">
          {reviewSteps}
        </div>
        {writing && <AskAiInput autoFocus className="shrink-0 pl-3" value={draft} onValueChange={onDraftChange} onSubmit={send} disabled={status !== 'idle'} placeholder="Ask for a different change…" aria-label="Message the AI assistant" />}
        {status !== 'idle' ? <AIMiniAvatar status={status} label={statusText} /> : writing && <AiDisclaimer />}
      </aside>
    )
  return (
    <aside
      className={
        layout === 'sidebar'
          ? 'flex shrink-0 flex-col border-r border-border bg-background'
          : layout === 'floating'
            ? 'absolute right-4 bottom-4 z-20 flex h-[min(640px,calc(100%-2rem))] w-105 max-w-[calc(100%-2rem)] flex-col overflow-hidden rounded-xl border border-border bg-background shadow-lg'
            : 'absolute inset-0 z-20 flex flex-col bg-background'
      }
      ref={panel}
      style={layout === 'sidebar' ? { width: ASK_AI_WIDTH } : layout === 'floating' && (offset.x || offset.y) ? { transform: `translate(${offset.x}px, ${offset.y}px)` } : undefined}
      aria-label="AI assistant"
    >
      <div className={`mx-auto flex min-h-0 w-full flex-1 flex-col ${layout === 'full' ? 'max-w-188' : ''}`}>
      {/* The header row on white, with a bottom border and room under it (Tamy, 2026-11-25). */}
      {!half && <div className="flex h-14 shrink-0 min-w-0 items-center justify-between gap-2 border-b border-border bg-surface px-4">
        {/* One chat per study (2026-11-13): its name, no switcher. In the floating layout the header is where the chat is dragged from. */}
        <p
          className={`min-w-0 flex-1 truncate px-2 text-body-section text-surface-foreground ${layout === 'floating' ? 'cursor-grab touch-none select-none active:cursor-grabbing' : ''}`}
          title={layout === 'floating' ? 'Drag to move the chat' : undefined}
          onPointerDown={layout === 'floating' ? startDrag : undefined}
        >
          AI assistant
        </p>
        <div className="flex shrink-0 items-center">
          {/* The design system's view-switcher tab as a menu: the glyph shows the current layout. */}
          {/* The layout switcher is gone from the sidebar chat (Tamy, 2026-11-25): the chat lives in the left panel and the rail switches it. */}
          {layout !== 'sidebar' && (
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
          )}
          {onClose && (
            <Button variant="ghost" size="icon" aria-label="Close chat" onClick={onClose}>
              <X size={16} aria-hidden />
            </Button>
          )}
          {/* In the left panel the rail switches back to the Outline, so the sidebar chat has no Hide button (Tamy, 2026-11-25); the floating and full-screen chats keep it. */}
          {layout !== 'sidebar' && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="ghost" size="icon-sm" aria-label="Hide chat" onClick={onCollapse}>
                <Minus size={16} aria-hidden />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Hide chat</TooltipContent>
          </Tooltip>
          )}
        </div>
      </div>}
      {/* Everything under the header scrolls as one, so the scrollbar runs the panel's full height below the header; the chat box stays at the bottom (sticky) over the messages (Tamy, 2026-11-25). */}
      <div ref={log} className="flex min-h-0 flex-1 flex-col overflow-y-auto">
      <div className="flex flex-1 flex-col gap-6 px-4 pt-8 pb-6" role="log" aria-live="polite">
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
              // On the right, as chats show what the researcher said (Tamy, 2026-11-16); the timestamp row under it lines up with it.
              className="self-end [&>div:last-child>span]:justify-end"
              attachments={m.file && <FileAttachment name={m.file.name} type={m.file.type} />}
              footer={
                <span className="flex items-center gap-2">
                  {/* A request that changed the activity: the version from before it comes back with this button. */}
                  {/* Restoring a version is a way back too, so it is off with the chat's undo (Tamy, 2026-11-17: no versions in the first release). */}
                  {FEATURES.chatUndo && m.snapshot && onRestore && (
                    <Button variant="ghost" size="sm" disabled={status !== 'idle' || m.snapshot.id !== activityId} onClick={() => onRestore(m.id)}>
                      Restore this version
                    </Button>
                  )}
                  <Timestamp time={time(m.at)} timePosition="before">
                    <Button variant="ghost" size="icon-sm" aria-label="Copy message" onClick={() => copy(m.text)}><Copy size={14} /></Button>
                    {editLast.button(m.id, m.text, m.id === lastUserId && !!m.turn && status === 'idle' && !openReview)}
                  </Timestamp>
                </span>
              }
            >
              {editLast.editor(m.id) ?? <span className="whitespace-pre-line">{m.text}</span>}
            </UserMessageBubble>
          ) : (
            <AIResponseContainer
              key={m.id}
              actions={
                <Timestamp time={time(m.at)} timePosition="after">
                  <Button variant="ghost" size="icon-sm" aria-label="Copy reply" onClick={() => copy(m.text)}><Copy size={14} /></Button>
                  {votes.buttons(m.id, m.logId)}
                </Timestamp>
              }
            >
              {/* With the brief cards under it, the reply's bullets that say the same are left out. */}
              {isOpeningText(m.text) ? <OpeningMessage /> : <ChatMarkdown text={m.proposal ? withoutCardBullets(m.text) : m.text} />}
              {m.proposal && (
                <div className="mt-4 flex flex-col gap-3">
                  <BriefCard title="Research goal" support={BRIEF_SUPPORT.goal}>{m.proposal.goal}</BriefCard>
                  <AudienceTopicCard text={m.proposal.audience} selection={m.proposal.audienceSelection} />
                  <ObjectivesTopicCard objectives={m.proposal.objectives} />
                  {m.after && <p>{m.after}</p>}
                </div>
              )}
              {m.blocks && (
                <div className="mt-4 flex flex-col gap-3">
                  <Blocks message={m} busy={busy} onSelectQuestion={onSelectQuestion} onCreate={onCreateRecommendation} onApply={onApplySuggestion} />
                </div>
              )}
              {votes.panel(m.id, m.logId) && <div className="mt-3">{votes.panel(m.id, m.logId)}</div>}
            </AIResponseContainer>
          ),
        )}
        {status !== 'idle' && <AIMiniAvatar status={status} label={statusText} />}
      </div>
      <div className={`sticky bottom-0 bg-background px-4 ${writing ? 'pb-6' : 'pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))]'}`}>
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
        {/* At rest on a phone: one line to tap, so the conversation has the screen. */}
        {!writing && (
          <AskAiInput
            className="pl-3"
            value={draft}
            onValueChange={(v) => {
              onDraftChange(v)
              onWritingChange?.(true)
            }}
            onClick={() => onWritingChange?.(true)}
            onSubmit={send}
            disabled={status !== 'idle'}
            placeholder={chatPlaceholder(quotes)}
            aria-label="Message the AI assistant"
          />
        )}
        {writing && <div className="flex flex-col gap-1">
        {/* Review study above the chat box (Tamy, 2026-12-01; it was in the header from 2026-11-25), hidden in review mode, while a review or the suggested improvements wait for
            answers in the box (Tamy, 2026-12-01), and disabled while the AI is answering. The default size, as the Outline's Add Question button. */}
        {onReviewStudy && !openReview && !reviewingSuggestions && !reviewAsked && (
          <div className="mb-2 flex">
            <Button
              variant="outline"
              disabled={status !== 'idle'}
              onClick={() => {
                setReviewAsked(true)
                onReviewStudy()
              }}
            >
              {/* The line check-circle (Tamy, 2026-12-01; a sparkle before). */}
              <CheckCircle size={16} aria-hidden /> Review study
            </Button>
          </div>
        )}
        <ChatInput
          value={draft}
          onValueChange={onDraftChange}
          onSubmit={send}
          onAttach={() => picker.current?.click()}
          attachAriaLabel="Attach a file"
          quotes={quotes.map((q) => (
            <QuoteChip key={q.key} quote={q.label} hasComment={!!q.comment} removeLabel={`Remove “${q.label}”`} onRemove={() => onRemoveQuote?.(q.key)} />
          ))}
          attachments={file ? <FileAttachment name={file.name} type={file.type} onRemove={() => setFile(null)} removeLabel={`Remove ${file.name}`} /> : undefined}
          // The review waiting for answers sits in the chat box, as the setup's questions do (Tamy, 2026-11-16).
          choices={reviewSteps}
          placeholder={chatPlaceholder(quotes)}
          aria-label="Message the AI assistant"
          disabled={status !== 'idle'}
        />
        <AiDisclaimer />
        </div>}
      </div>
      </div>
      </div>
    </aside>
  )
}
