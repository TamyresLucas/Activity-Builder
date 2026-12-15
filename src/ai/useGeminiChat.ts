import { contextFor } from '../intake/templates'
import { reviewBackground } from './backgroundReview'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { Content, FunctionCall } from '@google/genai'
import type { Activity, QuestionKind } from '../types'
import { QUESTION_KIND_LABELS, objectivesOf } from '../types'
import { METHODS, RECOMMENDED_MAX_MINUTES, RECOMMENDED_MAX_OPEN_ENDED, estimateMinutes } from '../methods'
import { questionsOverTheLimit } from '../shorten'
import { aiError, noteAiResult } from './availability'
import { interpretRequest, OFFLINE_HELP } from './offline'
import { activityFindings, allFindings } from '../quality/evaluate'
import type { Finding } from '../quality/types'
import { fixWithAI, lowerProbesWithAI } from './fix'
import { finding } from '../quality/rules/helpers'
import { FEATURES } from '../features'
import { chatReviewKey, reviewActivity, typeProblems } from './review'
import { reviewBrief } from './brief'
import { briefKey } from '../quality/brief'
import { withAttachedFiles, withFile } from './attachedFile'
import { recentTurns } from './recentTurns'
import { checkPlatform } from './platformFacts'
import type { RevisedStep } from './reviseStep'
import type { IntakeFile, IntakeMode } from './intake'
import type { ActivityAction } from '../state/activityReducer'
import { fromStored } from '../state/creationChat'
import { FIRST_CHECK } from '../creationSummary'
import type { ChatSource } from '../state/useActivity'
import { chatVars, createToolRunner, serializeForChat, systemInstructionFor, toolDeclarationsFor, type LanguageInfo, type TranslatedView, describeToolCalls } from './tools'

/** A row under an AI reply: a problem with a question, or a suggested question the researcher can create. */
export type ChatBlock =
  /** The review's notes on the research goal and the audience profile, answered in its stepper first (Tamy, 2026-12-01; they were only on the Summary tab). */
  /** The checks' notes on the study as a whole (too many open-ended questions, the question limit, …), steps of the review after the brief (Tamy, 2026-12-01: they were under the Summary's numbers). */
  | { type: 'study'; items: { rule: string; note: string }[] }
  | { type: 'brief'; items: { field: BriefStepField; note: string; suggestion?: string; /** The text as it was when the review ran, shown crossed out above the suggestion. */ current?: string }[] }
  | { type: 'issues'; items: { number: number; kind: QuestionKind; text: string; tone: 'error' | 'quality'; note: string; suggestion?: string; /** The answer options the note asks for (written by `withWordings`), applied by Apply. */ options?: string[]; /** The question is out of scope: Apply removes it when the review ends. */ remove?: boolean; /** The question asks two things: Apply keeps the first and adds the second after it when the review ends. */ split?: { first: string; second: string }; /** Fewer follow-ups, to shorten the interview: Apply sets them. */ followUps?: number; /** An open-ended question made closed: Apply changes its type, wording and options. */ convert?: { to: 'select-one' | 'select-multiple'; text: string; options: string[] }; /** A Context for AI to fill in (the question has probes and none). */ context?: string; applied?: boolean }[] }
  | { type: 'recommendations'; items: { id: string; text: string; kind: QuestionKind; options?: string[]; label?: string; context?: string; followUps?: number; objectiveId?: string; note?: string; added?: boolean }[] }

/**
 * The built-in checks' notes on the questions, as review findings: the first open, non-advisory note on each question not in `skip` (at most 10), with the question's text as it would read
 * after the note's fix when the fix is a rewording. Used by the chat review while Optimize is off (`FEATURES.qualityCheck`).
 */
/**
 * The questions whose probes have no Context for AI (the one error, ERR-7), each with a Context for AI written by rules from the question and the goal (`contextFor`): the review offers it, and
 * Improve it fills it in (Tamy, 2026-11-16). Asked of every review, whatever the AI said about the question.
 */
export function missingContextIssues(activity: Activity): { number: number; note: string; context: string }[] {
  const missing = new Set(allFindings(activity).filter((f) => f.rule === 'ERR-7').map((f) => f.target))
  return activity.questions.flatMap((q, i) => (missing.has(q.id) ? [{ number: i + 1, note: 'Add guidance for the AI moderator, so it knows what to listen for.', context: contextFor(q.text, q.kind, activity.goal) }] : []))
}

/**
 * "Shorten the interview" as steps on the questions (Tamy, 2026-12-01: "I want to see this split into the question review notes … remove it because your interview is too long and you
 * already have x questions covering this topic"): when the questions alone are too many, the ones Shorten would cut (from the end, keeping the only question for an objective), each a removal
 * that says how many others cover its objective; otherwise the questions whose follow-ups the AI lowers (lower priority for the objectives), each with its new number. Questions in `skip`
 * already have a step.
 */
export async function shortenSteps(activity: Activity, skip: number[], lower = lowerProbesWithAI): Promise<{ number: number; note: string; remove?: boolean; followUps?: number }[]> {
  const minutes = estimateMinutes(activity)
  const long = `The interview is estimated at ${minutes} minutes, over the ${RECOMMENDED_MAX_MINUTES} recommended`
  const objectives = objectivesOf(activity)
  const numberOf = (id: string) => activity.questions.findIndex((q) => q.id === id) + 1
  // Questions that already have a step (removed, made closed …) count as handled, so the cuts fall on the others; when none is left to cut, the follow-ups are lowered.
  const handled = new Set(skip.map((n) => activity.questions[n - 1]?.id).filter((id): id is string => !!id))
  const over = questionsOverTheLimit(activity, handled).filter((id) => !handled.has(id))
  if (over.length)
    return over.flatMap((id) => {
      const number = numberOf(id)
      const q = activity.questions[number - 1]
      if (!q || skip.includes(number)) return []
      const objective = objectives.find((o) => o.id === q.objectiveId)
      const others = objective ? activity.questions.filter((x) => x.id !== q.id && x.objectiveId === objective.id).length : 0
      const cover = objective && others ? `, and ${others === 1 ? 'another question already covers' : `${others} other questions already cover`} “${objective.text}”` : ''
      return [{ number, note: `Remove this question. ${long}${cover}.`, remove: true }]
    })
  return (await lower(activity)).flatMap((c) => {
    const number = numberOf(c.questionId)
    const q = activity.questions[number - 1]
    // Never below one follow-up (Tamy, 2026-12-01: "reduce follow ups to 1 instead of 0"): a question keeps one probe.
    const followUps = Math.max(1, c.followUps)
    if (!q || skip.includes(number) || followUps >= q.followUps) return []
    const objective = objectives.find((o) => o.id === q.objectiveId)
    const others = objective ? activity.questions.filter((x) => x.id !== q.id && x.objectiveId === objective.id).length : 0
    const why = objective && others ? `${others === 1 ? 'another question already covers' : `${others} other questions already cover`} “${objective.text}”` : 'this question matters less to your learning objectives than others'
    return [{ number, note: `Lower its follow-ups from ${q.followUps} to ${followUps}. ${long}, and ${why}.`, followUps }]
  })
}

/** An out-of-scope note as a removal: "Remove this question." first, then why (Tamy, 2026-12-01: "the recommended action should be displayed first, then the relevance"), in place of linking it to an objective. */
export const outOfScopeNote = (headline: string) =>
  `Remove this question. ${headline.replace(/\s*(You can also link it to the objective it serves\.|Link it to the objective it serves, or remove it\.)\s*$/, '').replace(/[.\s]*$/, '.')}`

export function builtInIssues(activity: Activity, skip: number[]): { number: number; note: string; suggestion?: string; /** A note that asks for new wording and has none yet: `withWordings` asks the AI for it. */ reword?: Finding; /** The question is out of scope: the step removes it. */ remove?: boolean }[] {
  const findings = allFindings(activity)
  const out: { number: number; note: string; suggestion?: string; reword?: Finding; remove?: boolean }[] = []
  activity.questions.forEach((q, i) => {
    if (out.length >= 10 || skip.includes(i + 1)) return
    // A blank question is removed (Tamy, 2026-12-01: "cases like this is to remove the question"; it got a follow-ups step instead).
    if (!q.text.trim()) return void out.push({ number: i + 1, note: 'Remove this question. It is blank: it has no text for the moderator to ask.', remove: true })
    const f = findings.find((x) => x.target === q.id && x.severity !== 'advisory' && x.rule !== 'ERR-K' && x.rule !== 'ERR-7')
    if (!f) return
    const reworded =
      f.suggestion?.field === 'text' && typeof f.suggestion.value === 'string'
        ? f.suggestion.value
        : f.inline?.replacement !== undefined && !f.inline.fixOnApply && f.option === undefined && q.text.includes(f.inline.text)
          ? q.text.replace(f.inline.text, f.inline.replacement)
          : undefined
    // A question outside what the study sets out to learn is removed (Tamy, 2026-12-01: "cases like this should always be about removing out of scope questions"): the note says so.
    if (f.rule === 'QLT-5') return void out.push({ number: i + 1, note: outOfScopeNote(f.headline), remove: true })
    // Past the question limit: this question is removed (the study note "Delete or merge questions" was vague).
    if (f.rule === 'ERR-12') return void out.push({ number: i + 1, note: `Remove this question. ${f.headline}`, remove: true })
    out.push({ number: i + 1, note: [f.headline, f.detail].filter(Boolean).join(' '), ...(reworded && reworded !== q.text ? { suggestion: reworded } : f.fix === 'text' || f.fix === 'options' || f.rule === 'QLT-11' ? { reword: f } : {}) })
  })
  return out
}

/**
 * The built-in option notes an AI note is about, by what it names: duplicate or blank options (ERR-5), "Other, please specify" (ERR-9), overlapping ranges (ERR-13); all of them when
 * it names none of these. So the options shown and applied are only the ones the note asks for.
 */
export function optionFindingsFor(note: string, found: Finding[]): Finding[] {
  const rules = [
    /\b(duplicate|duplicated|repeat|repeated|same|blank|empty)\b/i.test(note) && 'ERR-5',
    /\bother\b|\bspecify\b/i.test(note) && 'ERR-9',
    /\b(overlap|overlapping|range|ranges)\b/i.test(note) && 'ERR-13',
  ].filter(Boolean)
  return rules.length ? found.filter((x) => rules.includes(x.rule)) : found
}

/**
 * What an AI note on the answer options is fixed from: the built-in notes it names when rules fix them exactly (duplicate or blank options, "Other, please specify"), else the AI note
 * itself, so the fix prompt writes the options it asks for (overlapping ranges and a missing range, say).
 */
export function optionNotesFor(questionId: string, note: string, found: Finding[]): Finding[] {
  const named = optionFindingsFor(note, found)
  if (named.length && named.length < found.length + 1 && named.every((x) => x.rule === 'ERR-5' || x.rule === 'ERR-9') && !/\b(overlap|overlapping|range|ranges|add|include|missing)\b/i.test(note)) return named
  return [finding({ rule: 'AI-REVIEW', category: 'quality', target: questionId, headline: note, fix: 'options', about: note })]
}

/**
 * The review's notes that ask for new wording, with that wording, so the step can show it against the current text (Tamy, 2026-12-01: "this is a reword, but I don't see the reword
 * recommendation"). The AI's own notes that name the words to change take the replacement in place (no AI); the built-in checks' notes are reworded by `fixWithAI` (rules first, then the
 * AI), together. A note whose wording can't be written keeps none: Apply then has the chat rewrite it.
 */
/** An AI review note whose main action is removing the question: it leads with Remove, Delete or Drop and is not about answer options. */
export const removesQuestion = (note: string) => /^(Remove|Delete|Drop)\b/i.test(note.trim()) && !/\b(option|options|choice|choices)\b/i.test(note)

/** The research goal or audience profile rewritten to follow a review note that came without a rewording (the Fix prompt), or undefined when none holds up or no model answers. */
/** What a brief step of the review is about: the research goal, the audience profile, or the background context the AI moderator reads (Tamy, 2026-12-04). */
export type BriefStepField = 'goal' | 'audience' | 'background'
/** The step's label, and the text's name in the chat. */
export const BRIEF_STEP_LABELS: Record<BriefStepField, string> = { goal: 'Research goal', audience: 'Audience profile', background: 'Background context' }
export const briefStepName = (field: BriefStepField) => BRIEF_STEP_LABELS[field].toLowerCase()
/** "a", "a and b", "a, b and c". */
const andList = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`)

export async function briefWording(activity: Activity, field: 'goal' | 'audience', note: string, fix = fixWithAI): Promise<string | undefined> {
  const current = field === 'goal' ? activity.goal : activity.audienceDescription
  if (!current.trim()) return undefined
  try {
    const fixed = await fix(activity, [finding({ rule: 'QLT-BRIEF', summary: field === 'goal' ? 'Improve the research goal.' : 'Improve the audience profile.', category: 'quality', impact: 'medium', target: field, headline: note, fix: field, about: `review:${note}` })])
    const value = fixed?.kind === 'meta' && fixed.field === (field === 'goal' ? 'goal' : 'audienceDescription') ? fixed.value.trim() : ''
    return value && value !== current.trim() ? value : undefined
  } catch (err) {
    console.error(err)
    return undefined
  }
}

export async function withWordings<T extends { number: number; note?: string; suggestion?: string; options?: string[]; split?: { first: string; second: string }; remove?: boolean; convert?: { to: 'select-one' | 'select-multiple'; text: string; options: string[] }; quote?: string; replacement?: string; reword?: Finding }>(activity: Activity, issues: T[], fix = fixWithAI): Promise<T[]> {
  const findings = allFindings(activity)
  return Promise.all(
    issues.map(async (i) => {
      const question = activity.questions[i.number - 1]
      const text = question?.text
      if (i.suggestion || i.options || !text) return i
      // The AI's note that leads with removing the question (a repeat of another, say) is a removal (Tamy, 2026-12-01: "the remove is the main action"): its card is crossed out and
      // Apply removes it when the review ends. One about answer options is not.
      if (!i.reword && removesQuestion(i.note ?? '')) return { ...i, remove: true }
      // A note on the answer options (Tamy, 2026-12-01: "when the recommendation is to remove, display the text of the option as well as crossed"): the new list, from the built-in
      // checks' option notes on that question (duplicate and blank options are dropped by rules, with no AI). The AI's own note counts when it talks about the options.
      const optionNotes = i.reword ? (i.reword.fix === 'options' ? [i.reword] : []) : /\b(option|options|choice|choices)\b/i.test(i.note ?? '') ? optionNotesFor(question.id, i.note ?? '', findings.filter((x) => x.target === question.id && x.fix === 'options' && x.severity !== 'advisory')) : []
      if (optionNotes.length) {
        try {
          const fixed = await fix(activity, optionNotes)
          return fixed?.kind === 'question-options' && fixed.value.join('\n') !== question.options.join('\n') ? { ...i, options: fixed.value } : i
        } catch (err) {
          console.error(err)
          return i
        }
      }
      if (i.quote && i.replacement !== undefined && text.includes(i.quote)) {
        const reworded = text.replace(i.quote, i.replacement)
        return reworded !== text ? { ...i, suggestion: reworded } : i
      }
      // An open-ended question past the limit: one concrete change, said first, then why.
      if (i.reword?.rule === 'QLT-11') {
        try {
          const fixed = await fix(activity, [i.reword])
          if (fixed?.kind === 'remove-question') return { ...i, remove: true, note: `Remove this question. ${fixed.why ?? 'The study has more than 15 open-ended questions, and another question already covers this one.'}` }
          if (fixed?.kind === 'convert-question')
            return { ...i, convert: { to: fixed.to, text: fixed.text, options: fixed.options }, note: `Change it to a ${fixed.to === 'select-one' ? 'single' : 'multiple'}-choice question. ${fixed.why ?? 'The study has more than 15 open-ended questions.'}` }
        } catch (err) {
          console.error(err)
        }
        // No change could be written: a removal, still a concrete step.
        return { ...i, remove: true, note: 'Remove this question. The study has more than 15 open-ended questions, and this is one past the limit.' }
      }
      if (!i.reword || i.reword.fix !== 'text') return i
      try {
        const fixed = await fix(activity, [i.reword])
        // A question that asks two things is split by rules (Tamy, 2026-12-01): its first part stays, shown as a rewording; the second becomes a new question, shown as a ghost card below it.
        if (fixed?.kind === 'split-question') return { ...i, split: { first: fixed.first, second: fixed.second } }
        return fixed?.kind === 'question-text' && fixed.value !== text ? { ...i, suggestion: fixed.value } : i
      } catch (err) {
        console.error(err)
        return i
      }
    }),
  )
}

export interface ChatMessage {
  id: string
  role: 'user' | 'ai'
  text: string
  at: Date
  /** A file attached to a user message. */
  file?: { name: string; type: string }
  /** The research goal and audience profile the AI proposed, shown under its text. */
  proposal?: { goal: string; audience: string; audienceSelection?: string; objectives?: string[] }
  /** Text shown after the goal and audience cards. */
  after?: string
  blocks?: ChatBlock[]
  /** A request the researcher made by clicking (Run quality check, Shorten the interview …): the activity as it was before it, so the researcher can restore that version from this message. */
  snapshot?: Activity
  /** The Braintrust log id of the model call that wrote this reply: the thumbs up and down are shown, and posted against it. */
  logId?: string
  /** A request the researcher typed: where the model's history stood before it, the study before it and when its reply ended, so the last one can be edited and asked again (`editLast`). */
  turn?: { historyAt: number; before: Activity; endedAt?: number }
  /** The researcher's answer to each step of this message's stepper (a review's findings), once they clicked Done: by step id, `accept` or `dismiss`. */
  resolved?: Record<string, string>
}

const MAX_TOOL_ROUNDS = 6

/** What the server function (api/chat.ts) sends back. The API key lives there, never in the browser. */
interface ChatReply {
  content?: Content | null
  text?: string
  functionCalls?: FunctionCall[]
  error?: string
  logId?: string
}

const ERROR_MESSAGES: Record<string, string> = {
  not_configured: 'The AI assistant isn’t configured yet. The server needs a Braintrust key and a model saved for this prompt.',
  key_rejected: 'The AI service rejected the API key. Check the BRAINTRUST_API_KEY on the server.',
  model_unavailable: 'The AI model is no longer available. The model saved in Braintrust needs updating.',
  busy: 'The AI service is busy right now. Try again in a moment.',
  daily_limit: 'The AI service is busy right now. Try again in a moment.',
  rate_limited: 'The AI service is getting too many requests right now. Try again in a moment.',
}

async function askGemini(contents: Content[], method: Activity['method'], languages: LanguageInfo | null): Promise<ChatReply> {
  try {
    const response = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ contents, systemInstruction: systemInstructionFor(method, languages), functionDeclarations: toolDeclarationsFor(method), tier: 'writing', prompt: { slug: 'chat-assistant', vars: chatVars(method, languages) } }),
    })
    const reply = (await response.json().catch(() => ({}))) as ChatReply
    if (!response.ok) throw aiError(reply)
    noteAiResult()
    return reply
  } catch (err) {
    noteAiResult(err instanceof TypeError ? new Error('unreachable') : err)
    throw err
  }
}

/** What the assistant does when a request leaves something out (a question's type, its options, a scale): fill it in (auto), or ask (manual). */
export type MissingInputs = 'manual' | 'auto'

const MISSING_RULES: Record<MissingInputs, string> = {
  manual: 'If the request leaves out a new question\'s type, make it open-ended when this method has open-ended questions (a rating or choice only when I ask for a number or a pick) and say so in your reply. If it leaves out a choice question\'s options or a rating\'s scale, do not guess: make no change for it, and ask me one short question about it, with your suggestion so I can just say yes.',
  auto: 'If the request leaves out something you need (a question\'s type, its options, a rating scale), decide it yourself and carry on, and say in your reply what you assumed.',
}

interface Conversation {
  id: string
  messages: ChatMessage[]
  /** The activity this conversation led to creating (its title is written from the activity's research goal). */
  activityId?: string
}

/** The conversation that led to an activity being built has a fixed id, so it is found again. */
const creationId = (activityId: string) => `creation:${activityId}`
/** The one chat a study shows: the conversation that created it, or one of its own when it has none. */
const chatIdFor = (a: Pick<Activity, 'id' | 'creationChat'>) => (a.creationChat?.length ? creationId(a.id) : `study:${a.id}`)

let counter = 0
const newId = () => `chat-${Date.now()}-${counter++}`

/** The longest name kept for a conversation; the screen shortens what does not fit (with an ellipsis, and the whole name on hover), so the name itself is not cut short. */
const MAX_TITLE = 200

/** A conversation is named after what the researcher first asked. */
const conversationTitle = (messages: ChatMessage[]) => {
  const first = messages.find((m) => m.role === 'user')
  const text = first?.text.replace(/\s+/g, ' ').trim() || first?.file?.name
  if (!text) return 'New AI chat'
  return text.length > MAX_TITLE ? `${text.slice(0, MAX_TITLE).trimEnd()}…` : text
}

export type ChatStatus = 'idle' | 'thinking' | 'executing'

/**
 * The chat works on the activity itself (its default language version), whichever language the researcher is looking at. While a
 * translation is shown (`translated`), only wording changes are made there; anything the editor locks in a translation is made in the
 * default language version. `languages` is set when the activity exists in more than one language, so the assistant says which
 * version each change was made in.
 */
export function useGeminiChat(activity: Activity, dispatch: (a: ActivityAction) => void, translated: TranslatedView | null = null, languages: LanguageInfo | null = null, sources: ChatSource[] = [], undoTarget?: () => Activity | undefined) {
  // One chat for every activity. Its conversations start with the one that led to each activity being built (the current activity's first, and the one shown); the others are
  // the researcher's own, kept for the session. The model's history is kept per conversation.
  const [convos, setConvos] = useState<Conversation[]>(() => {
    const own = sources.find((s) => s.id === activity.id)
    const ordered = own ? [own, ...sources.filter((s) => s.id !== activity.id)] : sources
    const made = ordered.filter((s) => s.creationChat?.length).map((s): Conversation => ({ id: creationId(s.id), activityId: s.id, messages: fromStored(s.creationChat ?? []) }))
    // One chat per study (2026-11-13: "New chat" and the switcher are gone): a study with no creation chat gets its own, empty.
    return made.some((c) => c.id === chatIdFor(activity)) ? made : [{ id: chatIdFor(activity), activityId: activity.id, messages: [] }, ...made]
  })
  const [activeId, setActiveId] = useState(() => chatIdFor(activity))
  const activeRef = useRef(activeId)
  activeRef.current = activeId
  const histories = useRef<Record<string, Content[]>>({})
  // Opening another activity shows the conversation that led to it.
  const shownActivity = useRef(activity.id)
  useEffect(() => {
    if (shownActivity.current === activity.id) return
    shownActivity.current = activity.id
    // Each study shows only its own chat: the one that created it, or one of its own.
    const id = chatIdFor(activity)
    setConvos((all) => (all.some((c) => c.id === id) ? all : [...all, { id, activityId: activity.id, messages: activity.creationChat?.length ? fromStored(activity.creationChat) : [] }]))
    activeRef.current = id
    setActiveId(id)
  }, [activity.id, activity.creationChat])
  const messages = convos.find((c) => c.id === activeId)?.messages ?? []
  const setMessages = useCallback((update: (all: ChatMessage[]) => ChatMessage[]) => {
    const id = activeRef.current
    setConvos((all) => all.map((c) => (c.id === id ? { ...c, messages: update(c.messages) } : c)))
  }, [])
  const [status, setStatus] = useState<ChatStatus>('idle')
  /** What the status line says beside the status: what is being done, or nothing while the model is thinking (Tamy, 2026-12-01). */
  const [statusText, setStatusText] = useState<string | undefined>(undefined)
  // A line from an earlier step never carries over to the next one.
  useEffect(() => {
    if (status === 'idle') setStatusText(undefined)
  }, [status])
  const activityRef = useRef(activity)
  activityRef.current = activity
  const messagesRef = useRef(messages)
  messagesRef.current = messages
  const translatedRef = useRef(translated)
  translatedRef.current = translated
  const languagesRef = useRef(languages)
  languagesRef.current = languages

  const push = (role: ChatMessage['role'], text: string, logId?: string) =>
    setMessages((m) => [...m, { id: `${Date.now()}-${m.length}`, role, text, at: new Date(), ...(logId ? { logId } : {}) }])

  const send = useCallback(
    async (text: string, missing: MissingInputs = 'manual', file: IntakeFile | null = null, opts: { statusText?: string; /** For the model only, after the request (not shown): what the request answers, such as the review's open recommendations. */ context?: string } = {}) => {
      const prompt = text.trim()
      if ((!prompt && !file) || status !== 'idle') return
      const sentId = `${Date.now()}-sent`
      const turn = { historyAt: (histories.current[activeRef.current] ?? []).length, before: activityRef.current }
      setMessages((m) => [...m, { id: sentId, role: 'user', text: prompt, at: new Date(), file: file ? { name: file.name, type: file.type } : undefined, turn }])

      setStatus('thinking')
      setStatusText(opts.statusText)
      // A file attached here is kept with the study next to the ones it was made from; every call carries all of them from that saved copy (once per call, never repeated in the history).
      const files = withFile(activityRef.current.attachedFiles, file)
      if (file?.text?.trim()) dispatch({ type: 'UPDATE_META', updates: { attachedFiles: files } })
      const history = { current: (histories.current[activeRef.current] ??= []) }
      let aiAnswered = false
      try {
        const run = createToolRunner(() => activityRef.current, dispatch, translatedRef.current, languagesRef.current?.others.length ? languagesRef.current.defaultName : null, undoTarget)
        history.current.push({
          role: 'user',
          parts: [
            { text: `Current study:\n${serializeForChat(activityRef.current, translatedRef.current?.getView(), translatedRef.current?.name)}\n\nRequest: ${prompt || '(no text, only a file)'}${opts.context ? `\n\n${opts.context}` : ''}\n\n${MISSING_RULES[missing]}` },
            ...(file?.inline ? [{ inlineData: file.inline }, { text: `\n\n(The attached file is "${file.name}".)` }] : []),
            ...(file && !file.text && !file.inline ? [{ text: `\n\n(A file named "${file.name}" is attached, but its content can't be read.)` }] : []),
          ],
        })

        for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
          const reply = await askGemini(withAttachedFiles(recentTurns(history.current), files), activityRef.current.method, languagesRef.current)
          aiAnswered = true
          const calls = reply.functionCalls ?? []
          if (reply.content) history.current.push(reply.content)

          if (calls.length === 0) {
            push('ai', reply.text?.trim() || 'Done.', reply.logId)
            break
          }
          setStatus('executing')
          setStatusText(describeToolCalls(calls as { name?: string; args?: Record<string, unknown> }[]))
          // A platform question is asked of platform-facts (it changes nothing); every other tool changes the study at once.
          const parts = []
          for (const c of calls) {
            const args = (c.args ?? {}) as Record<string, unknown>
            const response = c.name === 'check_platform' ? await checkPlatform(typeof args.question === 'string' ? args.question : '') : run(c.name ?? '', args)
            parts.push({ functionResponse: { name: c.name ?? '', response } })
          }
          history.current.push({ role: 'user', parts })
          setStatus('thinking')
          // The model works out its reply to what the tools did: Thinking.
          setStatusText(undefined)
          if (round === MAX_TOOL_ROUNDS - 1) push('ai', 'I made the changes above.', reply.logId)
        }
      } catch (err) {
        console.error(err)
        const reason = err instanceof Error ? err.message : ''
        // No model answered at all (nothing was changed yet): the rules still read a few plain commands.
        if (!aiAnswered && !file) {
          history.current.pop()
          const calls = interpretRequest(prompt, activityRef.current)
          const run = createToolRunner(() => activityRef.current, dispatch, translatedRef.current, languagesRef.current?.others.length ? languagesRef.current.defaultName : null, undoTarget)
          // A command the tools refuse (randomizing questions for a method that has no such setting) says why instead of claiming it was done.
          const said = calls.map((c) => {
            if (c.skip) return c.done
            const result = run(c.name, c.args)
            return result.ok === false && typeof result.error === 'string' ? result.error : c.done
          })
          push('ai', calls.length ? said.join(' ') : OFFLINE_HELP)
        } else {
          push('ai', ERROR_MESSAGES[reason] ?? 'I couldn’t reach the AI service. Try again in a moment.')
        }
      } finally {
        setMessages((m) => m.map((x) => (x.id === sentId && x.turn ? { ...x, turn: { ...x.turn, endedAt: Date.now() } } : x)))
        setStatus('idle')
      }
    },
    [dispatch, status],
  )

  /**
   * Edits the researcher's last typed request and asks again (Fiamma's usability test, 2026-11-17; Tamy, 2026-11-20: the last message only). The request and its reply leave the chat and the
   * model's history; what the reply changed in the study is undone too, unless the researcher has edited the study since (their own changes are never lost). Then the new wording is sent.
   */
  const editLast = useCallback(
    async (text: string, missing: MissingInputs = 'manual') => {
      if (status !== 'idle' || !text.trim()) return
      const all = messagesRef.current
      const i = all.map((x) => x.role).lastIndexOf('user')
      const turn = all[i]?.turn
      if (i < 0 || !turn) return
      const now = activityRef.current
      const untouched = turn.endedAt !== undefined && now.id === turn.before.id && Date.parse(now.updatedAt) <= turn.endedAt
      if (untouched && now !== turn.before) {
        dispatch({ type: 'RESTORE_ACTIVITY', activity: turn.before })
        activityRef.current = turn.before
      }
      const history = histories.current[activeRef.current]
      if (history) history.length = turn.historyAt
      setMessages((m) => m.slice(0, i))
      await send(text, missing)
    },
    [dispatch, send, setMessages, status],
  )

  /** Adds a reply from the assistant without asking the model (for example to say that something is locked). */
  /**
   * Something the researcher asked for by clicking an option (Fix all issues …): it shows as their message, `run` does the work while the AI is "thinking",
   * and what it returns is the AI's reply.
   */
  const act = useCallback(
    async (label: string, run: () => Promise<string>, snapshot?: Activity, doing?: string) => {
      if (status !== 'idle') return
      setMessages((m) => [...m, { id: `${Date.now()}-${m.length}`, role: 'user', text: label, at: new Date(), snapshot }])
      setStatus('thinking')
      setStatusText(doing)
      let reply: string
      try {
        reply = await run()
      } catch (err) {
        console.error(err)
        reply = 'I couldn’t finish that. Nothing else was changed; please try again in a moment.'
      }
      setMessages((m) => [...m, { id: `${Date.now()}-${m.length}`, role: 'ai', text: reply, at: new Date() }])
      setStatus('idle')
    },
    [status, setMessages],
  )

  const say = useCallback((text: string) => setMessages((m) => [...m, { id: `${Date.now()}-${m.length}`, role: 'ai', text, at: new Date() }]), [setMessages])

  /** Adds the conversation that led to creating an activity, and shows it. The researcher's other conversations are kept. */
  const seed = useCallback((next: ChatMessage[], activityId: string) => {
    const id = creationId(activityId)
    delete histories.current[id]
    shownActivity.current = activityId
    activeRef.current = id
    setActiveId(id)
    setConvos((all) => [{ id, activityId, messages: next }, ...all.filter((c) => c.id !== id)])
  }, [])

  /** Starts a new conversation (an empty one is reused). */
  const newConversation = useCallback(() => {
    setConvos((all) => {
      const empty = all.find((c) => c.id === activeRef.current && c.messages.length === 0)
      if (empty) return all
      const id = newId()
      activeRef.current = id
      setActiveId(id)
      return [{ id, messages: [] }, ...all]
    })
  }, [])

  const selectConversation = useCallback((id: string) => {
    activeRef.current = id
    setActiveId(id)
  }, [])

  /** Marks a suggested rewording as applied. */
  const markApplied = useCallback((messageId: string, number: number) => {
    setMessages((all) =>
      all.map((m) =>
        m.id !== messageId
          ? m
          : { ...m, blocks: m.blocks?.map((b) => (b.type === 'issues' ? { ...b, items: b.items.map((i) => (i.number === number ? { ...i, applied: true } : i)) } : b)) },
      ),
    )
  }, [setMessages])

  /**
   * A review step rewritten from the researcher's reply (`reviseReviewStep`, Tamy 2026-12-04): its recommendation, and the wording Apply uses, are replaced in the review message, so the
   * step shows the new recommendation and Apply makes that change. A question's guidance step (Context for AI) keeps being one, with the new guidance.
   */
  const reviseFinding = useCallback((messageId: string, stepId: string, revised: RevisedStep) => {
    const note = revised.note
    const wording = revised.wording
    setMessages((all) =>
      all.map((m) => {
        if (m.id !== messageId) return m
        const blocks = m.blocks?.map((b): ChatBlock => {
          if (b.type === 'brief' && stepId.startsWith('brief:')) return { ...b, items: b.items.map((i) => (`brief:${i.field}` === stepId ? { ...i, note, suggestion: wording } : i)) }
          if (b.type === 'study' && stepId.startsWith('study:')) return { ...b, items: b.items.map((i) => (`study:${i.rule}` === stepId ? { ...i, note } : i)) }
          if (b.type === 'recommendations' && stepId.startsWith('rec:')) return { ...b, items: b.items.map((i) => (`rec:${i.id}` === stepId ? { ...i, note, ...(wording ? { text: wording } : {}) } : i)) }
          if (b.type === 'issues' && stepId.startsWith('issue:')) {
            const number = Number(stepId.slice('issue:'.length))
            const mine = b.items.filter((i) => i.tone === 'quality' && i.number === number)
            if (!mine.length) return b
            const plain = mine.filter((i) => !i.context)
            const others = b.items.filter((i) => !mine.includes(i))
            // Only guidance for the AI moderator: the new guidance in its place.
            if (!plain.length) return { ...b, items: [...others, { ...mine[0], note, ...(wording ? { context: wording } : {}), applied: false }] }
            const base = plain[0]
            const item = { number, kind: base.kind, text: base.text, tone: 'quality' as const, note, ...(wording && !revised.remove ? { suggestion: wording } : {}), ...(revised.remove ? { remove: true } : {}) }
            return { ...b, items: [...others, ...mine.filter((i) => i.context), item] }
          }
          return b
        })
        return { ...m, blocks }
      }),
    )
  }, [setMessages])

  /** Records the answers to a message's stepper (Done was clicked): the card then shows them instead of the steps. */
  const markResolved = useCallback((messageId: string, answers: Record<string, string>) => {
    setMessages((all) => all.map((m) => (m.id !== messageId ? m : { ...m, resolved: answers })))
  }, [setMessages])

  /** Marks a suggested question as created. */
  const markAdded = useCallback((messageId: string, itemId: string) => {
    setMessages((all) =>
      all.map((m) =>
        m.id !== messageId
          ? m
          : { ...m, blocks: m.blocks?.map((b) => (b.type === 'recommendations' ? { ...b, items: b.items.map((i) => (i.id === itemId ? { ...i, added: true } : i)) } : b)) },
      ),
    )
  }, [setMessages])

  /**
   * Reviews the questions against the research goal and audience profile (quality notes on the cards, suggestions for missing questions) and says what it found.
   * It runs each time the researcher clicks Run quality check.
   */
  const runReview = useCallback(
    async (created: Activity, request?: string) => {
      // A quality check the researcher asked for shows as their message, with the version before it to restore.
      if (request) setMessages((m) => [...m, { id: `${Date.now()}-${m.length}`, role: 'user', text: request, at: new Date(), snapshot: created }])
      const add = (message: Omit<ChatMessage, 'id' | 'role' | 'at'>) =>
        setMessages((m) => [...m, { id: `${Date.now()}-${m.length}`, role: 'ai', at: new Date(), ...message }])
      setStatus('thinking')
      setStatusText('Reviewing your questions…')
      try {
        // The research goal and the audience profile are checked against the built-in checklist in the same pass (one small call, none when nothing changed since the last check).
        const briefDone = created.briefReview?.key === briefKey(created) ? Promise.resolve(created.briefReview) : reviewBrief(created).catch((err) => (console.error(err), null))
        // The chat's review is asked again only when the study changed since its last reading (the setup saves the reading its drafted questions passed: Tamy, 2026-11-12).
        const saved = created.chatReview?.key === chatReviewKey(created) ? created.chatReview : null
        // The background context the AI moderator reads is checked too, unless the AI wrote it (`reviewsBackground`; Tamy, 2026-12-04).
        const [read, briefRead, backgroundRead] = await Promise.all([saved ? Promise.resolve(saved) : reviewActivity(created), briefDone, reviewBackground(created)])
        if (!saved) dispatch({ type: 'UPDATE_META', updates: { chatReview: { key: chatReviewKey(created), issues: read.issues, recommendations: read.recommendations } } })
        if (briefRead && briefRead !== created.briefReview) dispatch({ type: 'UPDATE_META', updates: { briefReview: briefRead } })
        // What the AI wrote and nobody edited is not judged again, in the chat either (Tamy, 2026-11-12; `onUneditedAiContent`): its issues, a missing question for objectives and questions
        // that are all still the AI's, and notes on a goal or audience it wrote are left out of the reply.
        const aiQuestion = (n: number) => !!created.questions[n - 1]?.inferred?.includes('text')
        const allAi = !!created.aiWritten?.includes('objectives') && created.questions.every((q) => q.inferred?.includes('text'))
        const aiIssues = read.issues.filter((i) => !aiQuestion(i.number))
        // With Optimize off (2026-11-13), the built-in checks' notes on the questions (double-barrelled, leading, vague time words …) are only seen here: one per question the AI said nothing about.
        const listed = FEATURES.qualityCheck ? aiIssues : [...aiIssues, ...builtInIssues(created, aiIssues.map((i) => i.number)), ...missingContextIssues(created)].sort((a, b) => a.number - b.number)
        if (!FEATURES.qualityCheck && listed.some((i) => 'reword' in i && i.reword)) setStatusText('Writing the new wording…')
        const review = { issues: FEATURES.qualityCheck ? listed : await withWordings(created, listed), recommendations: allAi ? [] : read.recommendations }
        const written = new Set(created.aiWritten ?? [])
        const brief = briefRead ? { ...briefRead, goal: written.has('goal') ? undefined : briefRead.goal, audience: written.has('audience') ? undefined : briefRead.audience } : briefRead
        for (const issue of aiIssues) {
          const question = created.questions[issue.number - 1]
          if (question) dispatch({ type: 'UPDATE_QUESTION', id: question.id, updates: { reviewVerified: true, reviewNote: issue.note, reviewSuggestion: issue.suggestion, reviewTitle: issue.title, reviewQuote: issue.quote, reviewReplacement: issue.replacement } })
        }
        const parts: string[] = []
        // The notes on the research goal and the audience profile are steps of the review too, the first ones (Tamy, 2026-12-01: they only pointed to the Summary tab).
        const briefNotes: { field: BriefStepField; note: string; suggestion?: string }[] = [
          ...(['goal', 'audience'] as const).flatMap((field) => (brief?.[field] ? [{ field, note: brief[field]!.note, suggestion: brief[field]!.suggestion }] : [])),
          ...(backgroundRead ? [{ field: 'background' as const, note: backgroundRead.note, suggestion: backgroundRead.suggestion }] : []),
        ]
        // A note with no rewording gets one now (Tamy, 2026-12-04: "I should see the recommended alterations in the card like we have for question cards"), so the card shows the change and
        // Apply writes exactly that; when none can be written, Apply has the chat rewrite it from the note, as before.
        if (briefNotes.some((b) => !b.suggestion)) setStatusText('Writing the new wording…')
        const briefItems = await Promise.all(
          briefNotes.map(async (b) => {
            const suggestion = b.suggestion ?? (b.field === 'background' ? undefined : await briefWording(created, b.field, b.note))
            return { field: b.field, note: b.note, ...(suggestion ? { suggestion, current: b.field === 'goal' ? created.goal : b.field === 'audience' ? created.audienceDescription : created.backgroundContext } : {}) }
          }),
        )
        const studyFindings = FEATURES.qualityCheck ? [] : activityFindings(allFindings(created))
        // Too long: the steps are on the questions Shorten would change, not one note on the study.
        if (studyFindings.some((f) => f.rule === 'QLT-4')) {
          setStatusText('Working out what to shorten…')
          const shorten = await shortenSteps(created, review.issues.map((i) => i.number)).catch((err) => (console.error(err), []))
          review.issues = [...review.issues, ...shorten].sort((a, b) => a.number - b.number)
        }
        // Only a note that no question step makes specific stays a study step (Tamy, 2026-12-01: "I don't want a vague recommendation … converge question 2 and 3, remove question 4"):
        // too long is shortened question by question, too many open-ended questions are converted or removed one by one, past the question limit each question past it is removed.
        const studyItems = studyFindings.filter((f) => f.rule !== 'QLT-4' && f.rule !== 'QLT-11' && f.rule !== 'ERR-12').map((f) => ({ rule: f.rule, note: [f.summary, f.headline, f.detail].filter(Boolean).join(' ') }))
        if (FEATURES.qualityCheck && briefItems.length) parts.push(`I also left ${briefItems.length > 1 ? 'notes' : 'a note'} on your ${andList(briefItems.map((b) => briefStepName(b.field)))}.`)
        if (review.issues.length && FEATURES.qualityCheck) parts.push(`I highlighted ${review.issues.length === 1 ? 'a question' : `${review.issues.length} questions`} that could be stronger by research best practice:`)
        // With the stepper (2026-11-13) one line says what is in it; the stepper asks about each one.
        if (!FEATURES.qualityCheck && (briefItems.length || studyItems.length || review.issues.length || review.recommendations.length))
          parts.push(
            `${andList([briefItems.length && `something to improve in your ${andList(briefItems.map((b) => briefStepName(b.field)))}`, studyItems.length && `${studyItems.length === 1 ? 'a note' : `${studyItems.length} notes`} on the study as a whole`, review.issues.length && `${review.issues.length === 1 ? 'one thing' : `${review.issues.length} things`} that may not work well in an AI interview`, review.recommendations.length && `${review.recommendations.length === 1 ? 'a question' : `${review.recommendations.length} questions`} to add for learning objectives no question covers yet`].filter((x): x is string => !!x)).replace(/^./, (c) => `I found ${c}`)}${FEATURES.reviewStepper ? '. Let’s go through them one at a time.' : ':'}`,
          )
        const blocks: ChatBlock[] = []
        if (!FEATURES.qualityCheck && briefItems.length) blocks.push({ type: 'brief', items: briefItems })
        if (studyItems.length) blocks.push({ type: 'study', items: studyItems })
        if (review.issues.length)
          blocks.push({
            type: 'issues',
            items: review.issues.map((i) => ({ number: i.number, kind: created.questions[i.number - 1].kind, text: created.questions[i.number - 1].text, tone: 'quality' as const, note: i.note, suggestion: 'suggestion' in i ? i.suggestion : undefined, options: 'options' in i ? (i.options as string[] | undefined) : undefined, remove: 'remove' in i ? (i.remove as boolean | undefined) : undefined, split: 'split' in i ? (i.split as { first: string; second: string } | undefined) : undefined, convert: 'convert' in i ? (i.convert as { to: 'select-one' | 'select-multiple'; text: string; options: string[] } | undefined) : undefined, followUps: 'followUps' in i ? (i.followUps as number | undefined) : undefined, context: 'context' in i ? i.context : undefined })),
          })
        if (review.recommendations.length) {
          blocks.push({
            type: 'recommendations',
            items: review.recommendations.map((r, i) => ({ id: `rec-${i}`, text: r.text, kind: r.kind, options: r.options, label: r.label, context: r.context, followUps: r.followUps, objectiveId: r.objectiveId, note: r.note })),
          })
        }
        add({
          text: review.recommendations.length && FEATURES.qualityCheck
            ? `${parts.join(' ')}${parts.length ? '\n\n' : ''}Some of your learning objectives have no question yet. Would you like me to create a question for each of them?`
            : parts.length
              ? parts.join(' ')
              : 'I reviewed your questions against your research goal and audience profile and didn’t find anything to fix or add.',
          blocks: blocks.length ? blocks : undefined,
        })
      } catch (err) {
        console.error(err)
        // No model answered (busy or down): the built-in checks stand in. With Optimize off their notes are not on the cards, so they open as the same review steps in the chat box
        // (Tamy, 2026-11-16: the count "shown on your cards" pointed at notes nobody could see).
        const issues = FEATURES.qualityCheck ? [] : [...builtInIssues(created, []), ...missingContextIssues(created)].sort((a, b) => a.number - b.number)
        if (issues.length) {
          add({
            text: `The AI is busy right now, so I checked your questions with the built-in checks. I found ${issues.length === 1 ? 'one thing' : `${issues.length} things`} that may not work well in an AI interview.${FEATURES.reviewStepper ? ' Let’s go through them one at a time.' : ''}`,
            blocks: [{ type: 'issues', items: issues.map((i) => ({ number: i.number, kind: created.questions[i.number - 1].kind, text: created.questions[i.number - 1].text, tone: 'quality' as const, note: i.note, suggestion: 'suggestion' in i ? i.suggestion : undefined, options: 'options' in i ? (i.options as string[] | undefined) : undefined, remove: 'remove' in i ? (i.remove as boolean | undefined) : undefined, split: 'split' in i ? (i.split as { first: string; second: string } | undefined) : undefined, convert: 'convert' in i ? (i.convert as { to: 'select-one' | 'select-multiple'; text: string; options: string[] } | undefined) : undefined, followUps: 'followUps' in i ? (i.followUps as number | undefined) : undefined, context: 'context' in i ? i.context : undefined })) }],
          })
        } else {
          const own = allFindings(created)
          const errors = own.filter((f) => f.severity === 'blocking').length
          add({
            text: FEATURES.qualityCheck
              ? `I checked your questions against the built-in checks, which are shown on your cards: ${own.length ? `${errors ? `${errors} ${errors === 1 ? 'issue' : 'issues'} to fix and ` : ''}${own.length - errors} ${own.length - errors === 1 ? 'recommendation' : 'recommendations'}` : 'nothing to fix'}.`
              : 'The AI is busy right now, so I checked your questions with the built-in checks and didn’t find anything to fix. Try again in a minute for a full review.',
          })
        }
      } finally {
        setStatus('idle')
      }
    },
    [dispatch, setMessages],
  )

  /**
   * After an activity is created from the New activity flow: says what was built and flags questions whose type the method
   * doesn't offer. No AI review runs here: the researcher starts it with Run quality check.
   */
  const announce = useCallback(
    async (created: Activity, text: string, mode: IntakeMode = 'as-written') => {
      const add = (message: Omit<ChatMessage, 'id' | 'role' | 'at'>) =>
        setMessages((m) => [...m, { id: `${Date.now()}-${m.length}`, role: 'ai', at: new Date(), ...message }])
      const problems = typeProblems(created)
      const method = METHODS[created.method]
      const count = created.questions.length
      const openEnded = created.questions.filter((q) => q.kind === 'open-end').length
      add({
        text:
          text +
          (problems.length
            ? `\n\n${problems.length === 1 ? 'One question uses a type' : `${problems.length} questions use types`} that isn’t available in this method, so I marked ${problems.length === 1 ? 'it' : 'them'} with an error. Change the type or remove ${problems.length === 1 ? 'it' : 'them'}:`
            : '') +
          // More open-ended questions than recommended is said, never trimmed: the researcher decides what to cut.
          (openEnded > RECOMMENDED_MAX_OPEN_ENDED ? `\n\nThis has ${openEnded} open-ended questions, and more than ${RECOMMENDED_MAX_OPEN_ENDED} tires respondents. I kept all of them; convert or merge some if you want a shorter interview.` : '') +
          // No quality check runs on arrival. Approved wording is never changed without the researcher's say-so: what the check finds is only suggested.
          (count ? `\n\n${FIRST_CHECK}${mode === 'as-written' ? ' The notes are only suggestions: nothing changes unless you say so.' : ''}` : ''),
        blocks: problems.length
          ? [{ type: 'issues', items: problems.map((p) => ({ number: p.number, kind: p.kind, text: p.text, tone: 'error', note: `${method.labels[p.kind] ?? QUESTION_KIND_LABELS[p.kind]}: ${p.message}` })) }]
          : undefined,
      })
    },
    [setMessages],
  )

  const titles = new Map(sources.map((s) => [s.id, s.title]))
  const conversations = convos.map((c) => ({ id: c.id, title: (c.activityId && titles.get(c.activityId)) || conversationTitle(c.messages) }))
  return { messages, status, statusText, send, editLast, say, act, seed, markAdded, markApplied, markResolved, reviseFinding, announce, runReview, conversations, activeId, newConversation, selectConversation }
}
