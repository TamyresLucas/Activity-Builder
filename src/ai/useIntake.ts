import { takeIntakeLogId } from './votes'
import { useCallback, useRef, useState } from 'react'
import { clarifyIntake, converseIntake, inferFromDocument, planText, inferResearchType, intakeErrorMessage, proposeActivity, proposeOptions, rankResearchTypesWithAI, type IntakeFile, type IntakeMode, type IntakeSource, type Proposal, type ProposedQuestion } from './intake'
import { advanceIntake, briefWithTurn, type IntakeAi, type IntakePhase } from '../intake/flow'
import { briefOf, chooseResearchType } from '../intake/researchType'
import { settingsSteps } from '../intake/steps'
import { FEATURES } from '../features'
import type { Ask } from '../intake/system'
import { improvementsPreview, type PlanFit, parseImprovementReply, suggestionsText, type ImprovementChoice } from '../intake/improvements'
import type { ImprovePlan } from '../intake/buildSteps'
import { readLinkReply } from '../intake/needs'
import { statesAsWritten } from '../intake/asWritten'
import { REVIEW_UNAVAILABLE, planReadyText, withoutPlanReady, asksMode, bringsMaterial, hasOwnQuestions, readModeReply, readyToChooseMode, statedMode, withoutNextStep } from '../intake/modeAsk'
import { stepFor, talksToAssistant } from '../intake/converse'
import { runIntakeAgent } from './intakeAgent'
import { withFile, type AttachedFile } from './attachedFile'
import type { Content } from '@google/genai'
import { researchTypeChoices, researchTypeInfo, type ResearchTypeId } from '../researchTypes'

/** The text with its first letter in capitals (the rest as it is). */
const startCapital = (text: string) => text.replace(/^(\s*)(\p{Ll})/u, (_m, space: string, letter: string) => space + letter.toUpperCase())
import { RESEARCH_METHOD_LABELS, type Activity, type ResearchMethod, type Stimulus, type SuggestedChange } from '../types'

/** The improvements suggested for what the researcher brought, waiting for their answer before the study is built: the study as it would be built, the list, and what they chose. */
export interface ImprovementAsk {
  prepared: Activity
  changes: SuggestedChange[]
  choice?: ImprovementChoice
}

/** The link to the site or prototype a research method asks for: waiting for the researcher's answer (a link, or skip) before the study is built. */
export interface LinkAsk {
  answered: boolean
  /** Set when they gave one. */
  url?: string
}

export interface IntakeMessage {
  id: string
  role: 'user' | 'ai'
  text: string
  at: Date
  file?: { name: string; type: string }
  /** The images and videos sent with this message, to show respondents (Tamy, 2026-12-04). */
  stimuli?: { name: string; kind: Stimulus['kind'] }[]
  /** The goal and audience the AI proposed (AI messages). */
  proposal?: Proposal
  /** The assistant's reply to the researcher talking to it (a question, ideas): the next message may point back at it. */
  conversation?: boolean
  /** What the chat says next when it moves on by itself (the research method step), shown in the same message rather than a second one. */
  followUp?: string
  /** What Improve it changed in the plan's questions, said under the reply once it is done. */
  improvedNote?: string
  /** What Improve it would change, listed before "Make these improvements, or build it as written?" (empty: it found nothing). Shown as a heading per question with its steps. */
  preview?: SuggestedChange[]
  /** How many questions the researcher brought, for "I’d suggest changes to 5 of them". */
  previewTotal?: number
  /** How their questions fit what they told the chat: topics none covers, questions off every topic (shown before the changes). */
  previewFit?: PlanFit
  /** The suggested improvements the message lists: shown as one card each (the text keeps them numbered, for copying and for the AI). */
  changes?: SuggestedChange[]
  /** The Braintrust log id of the model call that wrote this reply: the thumbs up and down are shown, and posted against it. */
  logId?: string
}

/** The research method a message names ("make it self-paced"), if any. */
export const methodNamedIn = (text: string): ResearchMethod | null => (/\bai interview\b/i.test(text) ? 'ai-interview' : null)

/** What the assistant says when it sets up the study as an AI interview on its own: the other data collection modes are not available in the guided setup yet. */
export const MODE_STATEMENT =
  'I’ll set this up as an AI interview: an AI moderator talks with each participant one on one and asks follow-up questions. Surveys, focus groups and live interviews run by a person are not available in the guided setup yet.'

/** What the assistant says around the goal, the audience and the objectives it drafted from the researcher's context (Auto, no questions given). */
export const AUTO_BRIEF_INTRO = 'Here’s what I understand you’re looking into:'
export const AUTO_BRIEF_OUTRO = 'Does that sound right? Tell me what I missed, or carry on.'

/** The least time the drafting line is shown. */
export const MIN_DRAFTING_MS = 3000

/** `thinking` is any other wait; the others say which step of reading a first message the system is on. */
/** The research types the AI ordered for the study (and the new one it proposed when none fit); 'failed' when no model could, and the rules' order is used. */
/** `assign`: the method the AI says plainly is the study, set without asking. */
/** What the assistant says when it sets the research method itself. */
export const assignedText = (id: ResearchTypeId, reason?: string) =>
  `${reason ? `${reason.replace(/[.\s]+$/, '')}, so I’ve set ${researchTypeInfo(id).label} as the research method.` : `Your study fits ${researchTypeInfo(id).label} very well, so I’ve set it as the research method.`} It tells the AI assistant what kind of study this is, so it can give you better advice on your questions, and comes with a template of questions if you start blank. You can choose a different one below, or anytime in Settings.`

export type TypeRanking = { order: ResearchTypeId[]; assign?: ResearchTypeId; reason?: string } | 'failed'

export type IntakeStatus = 'idle' | 'thinking' | IntakePhase

/** A New study chat saved to pick up later (`snapshot` / `restore`). Its messages' times are strings once saved. */
export interface IntakeSnapshot {
  messages: (Omit<IntakeMessage, 'at'> & { at: Date | string })[]
  opened: boolean
  builtWith: ImprovePlan
  modeAsk: { method: ResearchMethod; fit?: PlanFit } | null
  brought: boolean
  attached: boolean
  modeChosen: boolean
  askAgain: ResearchMethod | null
  started: boolean
  improvement: ImprovementAsk | null
  link: LinkAsk | null
  proposal: Proposal | null
  briefConfirmed: boolean
  method: ResearchMethod | null
  typeRanking: TypeRanking | null
  mode: IntakeMode
  source: IntakeSource
  brief: string
  agentHistory: Content[]
  historyMark: number
  files: AttachedFile[]
  stimuli: Stimulus[]
  last: { text: string; file: IntakeFile | null } | null
  prior: Proposal | null
  pending: Ask | null
  priorPending: Ask | null
}

/**
 * The conversation on the New activity screen, up to the moment the researcher picks a research method. The system answers by rules where it can and calls the AI
 * only where understanding is needed (see `advanceIntake`); either way a reply is a `Proposal`, which the chat shows the same way.
 */
/** The last few messages of the chat, for `intake-conversation`. */
export const conversationText = (messages: IntakeMessage[]) =>
  messages
    .slice(-8)
    .map((m) => `${m.role === 'user' ? 'Researcher' : 'Assistant'}: ${[m.proposal ? [m.proposal.intro, ...m.proposal.clarifications.map((c) => c.question)].filter(Boolean).join(' ') : m.text, m.preview ? improvementsPreview(m.preview, m.previewTotal, m.previewFit) : '', m.followUp].filter(Boolean).join(' ')}`)
    .join('\n')

/** What the review of the researcher's questions was made for: the goal, audience and topics, and the questions' wording, types and options (a change to any makes it again). */
const reviewedKey = (p: Proposal | null) => JSON.stringify([p?.goal, p?.audience, p?.objectives, p?.questions.map((q) => [q.text, q.kind, q.options, q.scale]) ?? []])

export function useIntake(
  project?: { name: string; studies: { name: string; goal: string }[] },
  /** What improve-content would change in the researcher's questions, said before "Improve it, or build it as written?"; null when no model answered. */
  previewImprovements?: (proposal: Proposal, method: ResearchMethod, said: string) => Promise<{ changes: SuggestedChange[]; fit?: PlanFit } | null>,
) {
  const previewRef = useRef(previewImprovements)
  previewRef.current = previewImprovements
  const projectRef = useRef(project)
  projectRef.current = project
  const [messages, setMessages] = useState<IntakeMessage[]>([])
  const messagesRef = useRef<IntakeMessage[]>([])
  messagesRef.current = messages
  /** Set while the study waits for the researcher's answer about the suggested improvements (Manual); the choice is set when they answer. */
  const [improvement, setImprovement] = useState<ImprovementAsk | null>(null)
  const improvementRef = useRef<ImprovementAsk | null>(null)
  /** Set while the study waits for the link a research method asks for (the site or prototype to test). */
  const [link, setLink] = useState<LinkAsk | null>(null)
  const linkRef = useRef<LinkAsk | null>(null)
  const [status, setStatus] = useState<IntakeStatus>('idle')
  /** Set when the AI could not answer the last message; cleared by the next attempt. */
  const [error, setError] = useState<string | null>(null)
  const [proposal, setProposal] = useState<Proposal | null>(null)
  /** Asked once the method is chosen, before the research type step is shown: the options appear only when the AI has ordered them. */
  const [typeRanking, setTypeRankingState] = useState<TypeRanking | null>(null)
  /** The same ranking, for what the assistant is told about the methods on offer. */
  const rankingRef = useRef<TypeRanking | null>(null)
  const setTypeRanking = useCallback((r: TypeRanking | null) => {
    rankingRef.current = r
    setTypeRankingState(r)
  }, [])
  /** The researcher confirmed the goal and audience the AI wrote (the chat then moves to the method), or asked to adjust them (the next thing they write is the adjustment). */
  const [briefConfirmed, setBriefConfirmed] = useState(false)
  /** The research method picked so far; the chat then asks to confirm the high-impact settings before the builder opens. */
  const [method, setMethodState] = useState<ResearchMethod | null>(null)
  const methodRef = useRef<ResearchMethod | null>(null)
  const setMethod = useCallback((m: ResearchMethod | null) => {
    methodRef.current = m
    setMethodState(m)
  }, [])
  /** The first message, held while the researcher answers whether to improve what they brought or build it as written. */
  /** The question "Improve it, or build it as written?", asked once the plan is ready (the method it waits to go on with). */
  const [modeAsk, setModeAsk] = useState<{ method: ResearchMethod; fit?: PlanFit } | null>(null)
  const modeAskRef = useRef<{ method: ResearchMethod; fit?: PlanFit } | null>(null)
  /** What Build with improvements replaced, removed and added, by question number, for the building screen's steps. */
  const [builtWith, setBuiltWith] = useState<ImprovePlan>({ added: 0, removed: 0 })
  /** The researcher brought a file or questions, and whether they have said how to treat them: the chat asks last, just before the plan (Tamy, 2026-11-13). */
  const broughtRef = useRef(false)
  /** A file (or pasted text) came with any message of this chat, readable or not. */
  const attachedRef = useRef(false)
  const modeChosenRef = useRef(false)
  const modeJustAnsweredRef = useRef(false)
  /** The method the question waits to go on with, while a change asked in the meantime is made. */
  const askAgainRef = useRef<ResearchMethod | null>(null)
  /** The first message was handled (or is being asked about): later ones are not asked how to treat. */
  const startedRef = useRef(false)
  const chooseMethodRef = useRef<(picked: ResearchMethod, automatic?: boolean) => Promise<void>>(async () => undefined)
  const sendRef = useRef<(text: string, file?: IntakeFile | null, startMode?: IntakeMode, held?: boolean) => Promise<void>>(async () => undefined)
  /** Chosen with the first message: whether the AI may review and improve the wording. Never changes silently. */
  const [mode, setMode] = useState<IntakeMode>('as-written')
  /** The chat was opened from "Share brief or idea" and shows its opening message (`OPENING`) before anything is sent (Tamy, 2026-11-25). */
  const [opened, setOpened] = useState(false)
  const open = useCallback(() => setOpened(true), [])
  const modeRef = useRef<IntakeMode>('as-written')
  /** All the researcher has written or attached so far: what the AI's answers are checked against. */
  const sourceRef = useRef<IntakeSource>({ text: '', verifiable: true })
  /** What the brief is written from: the researcher's turns with the clarifying questions they answered (see `briefWithTurn`). Never used to check the AI's answers. */
  const briefRef = useRef('')
  const last = useRef<{ text: string; file: IntakeFile | null } | null>(null)
  const proposalRef = useRef<Proposal | null>(null)
  /** The understanding before the latest AI reply, so "ask again" starts from the same place. */
  const priorRef = useRef<Proposal | null>(null)
  /** What the system asked in its last reply (the next answer is read as the answer to it), and what it was before that reply, for "ask again". */
  const pendingRef = useRef<Ask | null>(null)
  const priorPendingRef = useRef<Ask | null>(null)
  /** The intake agent's conversation with the model, kept across turns; `historyMark` is its length before the last turn, so "ask again" starts from the same place. */
  const agentHistory = useRef<Content[]>([])
  /** The files attached in this chat, with the text read from them (a second one is added alongside the first): the assistant and intake-conversation get them with every call, so they can answer from them and never ask for them again, and the study keeps them (`Activity.attachedFiles`). */
  const filesRef = useRef<AttachedFile[]>([])
  /**
   * The images and videos the researcher attached in this chat, to show respondents (Tamy, 2026-12-04: "Accept image uploads"). Not read as a brief: the assistant is told their names,
   * and when the study is built each goes on the question that shows it (`populateFromType`, `withStimuli`).
   */
  const stimuliRef = useRef<Stimulus[]>([])
  const [stimuli, setStimuli] = useState<Stimulus[]>([])
  /** The names of the stimuli sent with the message the assistant is answering. */
  const newStimuliRef = useRef<string[]>([])
  const [files, setFiles] = useState<AttachedFile[]>([])
  const historyMark = useRef(0)
  /** Once the plan is ready the chat offers the research methods: the assistant is told which, most relevant first, so it recommends only one of them if asked. */
  const methodsNote = () => {
    if (!methodRef.current) return undefined
    const offered = researchTypeChoices(rankingRef.current && rankingRef.current !== 'failed' ? rankingRef.current.order : [], methodRef.current).map((t) => t.label)
    const assigned = rankingRef.current && rankingRef.current !== 'failed' ? rankingRef.current.assign : undefined
    const set = assigned ? ` You set ${researchTypeInfo(assigned).label} as the research method because it fits the study very well; the researcher can choose a different one.` : ''
    return `The chat now offers these research methods, most relevant first (the researcher picks one, then clicks Build study): ${offered.join(', ')}.${set} If asked, recommend only one of these, by its name.`
  }
  /** The only places the AI is called from while an activity is being set up (see `advanceIntake`). */
  const ai = useRef<IntakeAi>({
    fromDocument: inferFromDocument,
    options: proposeOptions,
    clarify: clarifyIntake,
    converse: (text, details) => converseIntake(text, { ...details, conversation: conversationText(messagesRef.current), files: filesRef.current }),
    // The plan fills in beside the chat card by card as the assistant writes it (since 2026-11-27), so the assistant is never told it is hidden: told so, it said one vague line about a plan
    // it had just filled (Tamy, 2026-11-30: "I expected to see AI saying how it interpreted and filled the study plan").
    agent: (turn) => runIntakeAgent({ ...turn, note: methodsNote(), project: projectRef.current?.name, studies: projectRef.current?.studies, files: filesRef.current, stimuli: stimuliRef.current.map(({ name, kind }) => ({ name, kind })), newStimuli: newStimuliRef.current, planShown: true }, agentHistory.current),
    full: (text, file, previous, questionsOnly) => proposeActivity(text, file, previous, modeRef.current, sourceRef.current, questionsOnly),
  })

  const push = (message: Omit<IntakeMessage, 'id' | 'at'>) =>
    setMessages((m) => [...m, { id: `${Date.now()}-${m.length}`, at: new Date(), ...message }])
  /** Adds what the assistant says next to its last message (one reply, not two in a row); a new message when the last one is the researcher's. */
  const join = (message: Omit<IntakeMessage, 'id' | 'at'>) =>
    setMessages((m) => {
      const last = m[m.length - 1]
      if (last?.role !== 'ai') return [...m, { id: `${Date.now()}-${m.length}`, at: new Date(), ...message }]
      return [...m.slice(0, -1), { ...last, followUp: [last.followUp, message.text].filter(Boolean).join('\n\n') }]
    })

  /** The AI asks for the link to the site or prototype the research method tests: the researcher pastes it or skips. */
  const askLink = useCallback((methodLabel: string) => {
    const next: LinkAsk = { answered: false }
    linkRef.current = next
    setLink(next)
    setMessages((m) => [...m, { id: `${Date.now()}-${m.length}`, at: new Date(), role: 'ai', text: `For ${methodLabel} I need the link to the site or prototype people will use. Paste it here, or choose Skip and add it later.` }])
  }, [])

  /** The researcher's answer (a link, or skip): it reads as their message. */
  const answerLink = useCallback((reply: { url: string } | { skip: true }, said: string) => {
    const current = linkRef.current
    if (!current || current.answered) return
    const next: LinkAsk = 'url' in reply ? { answered: true, url: reply.url } : { answered: true }
    linkRef.current = next
    setLink(next)
    setMessages((m) => [
      ...m,
      { id: `${Date.now()}-${m.length}`, at: new Date(), role: 'user', text: said },
      { id: `${Date.now()}-${m.length + 1}`, at: new Date(), role: 'ai', text: 'url' in reply ? 'I’ll give people that link.' : 'You can add the link later.' },
    ])
  }, [])

  /** The AI lists the improvements it suggests and asks whether to build as written, with them, or with the ones the researcher names. */
  const askImprovements = useCallback((prepared: Activity) => {
    const next: ImprovementAsk = { prepared, changes: prepared.suggestedChanges ?? [] }
    improvementRef.current = next
    setImprovement(next)
    setMessages((m) => [...m, { id: `${Date.now()}-${m.length}`, at: new Date(), role: 'ai', text: suggestionsText(next.changes), changes: next.changes }])
  }, [])

  /** The researcher's answer (an option, or their own words already read): it reads as their message; no "I will build…" reply while the study is built (Tamy, 2026-11-13). */
  const answerImprovements = useCallback((choice: ImprovementChoice, said: string) => {
    const current = improvementRef.current
    if (!current || current.choice) return
    setMessages((m) => [...m, { id: `${Date.now()}-${m.length}`, at: new Date(), role: 'user', text: said }])
    const next = { ...current, choice }
    improvementRef.current = next
    setImprovement(next)
  }, [])

  /**
   * The researcher may be talking to the assistant rather than answering (a question, a request for ideas, doubt): `intake-conversation` reads it. A reply is shown and the chat stays on the same
   * step; otherwise the message (made to stand on its own when it pointed back at the conversation) carries on. With no model the message carries on as it was.
   */
  const talk = async (text: string, step: string): Promise<{ handled: true } | { handled: false; text: string; read: boolean }> => {
    setStatus('thinking')
    setError(null)
    try {
      const method = methodRef.current ? RESEARCH_METHOD_LABELS[methodRef.current] : null
      const read = await converseIntake(text, { step, plan: planText(proposalRef.current, method), conversation: conversationText(messagesRef.current), files: filesRef.current })
      if (read.intent === 'answer') return { handled: false, text: read.message, read: true }
      // What they said is theirs and stays with what the brief is written from; the assistant's ideas count only when they take them up (the next message is resolved against them).
      sourceRef.current = { ...sourceRef.current, text: `${sourceRef.current.text}\n${text}` }
      briefRef.current = briefWithTurn(briefRef.current, undefined, text)
      setMessages((m) => [...m, { id: `${Date.now()}-${m.length}`, at: new Date(), role: 'user', text: text.trim() }, { id: `${Date.now()}-${m.length + 1}`, at: new Date(), role: 'ai', text: read.reply, conversation: true }])
      return { handled: true }
    } catch {
      return { handled: false, text, read: false }
    } finally {
      setStatus('idle')
    }
  }

  const ask = useCallback(async (text: string, file: IntakeFile | null, previous: Proposal | null, seed = false, ticked?: string[]) => {
    setStatus('thinking')
    setError(null)
    let confirmed = ''
    let draftingSince = 0
    try {
      priorRef.current = previous
      historyMark.current = agentHistory.current.length
      priorPendingRef.current = pendingRef.current
      takeIntakeLogId()
      const { proposal: next, pending } = await advanceIntake({ text, file, previous, pending: pendingRef.current, mode: modeRef.current, reviewAhead: !modeChosenRef.current, context: sourceRef.current.text.trim(), briefContext: briefRef.current, seed, ticked }, ai.current, {
        phase: (phase) => {
          if (phase === 'drafting-goal') draftingSince = Date.now()
          setStatus(phase)
        },
        // Opens the reply instead of being a message of its own (an assistant message never follows another one).
        confirm: (confirmation) => {
          confirmed = confirmation
        },
      })
      // "Drafting your research goal" stays up long enough to be read, even when the AI answers faster.
      if (draftingSince) await new Promise((resolve) => setTimeout(resolve, Math.max(0, MIN_DRAFTING_MS - (Date.now() - draftingSince))))
      pendingRef.current = pending
      // The questions the AI drafted stay marked as drafted while the chat keeps or changes them (they are all the assistant's), so a change is reviewed again before Build study (QA, 2026-11-12).
      if (previous?.draftedFromMethod && next.questions.length && next.questions.every((q) => q.byAssistant)) next.draftedFromMethod = true
      if (confirmed && modeRef.current !== 'review') next.intro = `${confirmed} ${next.intro}`
      // Auto, with no questions given: the goal, the audience and the objectives are shown in the message for the researcher to confirm (the plan panel is for Manual).
      if (modeRef.current === 'review' && next.agentAsked === undefined && !next.clarifications.length && !next.questions.length) {
        next.intro = AUTO_BRIEF_INTRO
        next.outro = AUTO_BRIEF_OUTRO
      }
      // What was read from a brief or a document starts with a capital letter (feedback, 2026-11-05: objectives and summaries came out in lowercase).
      next.goal = startCapital(next.goal)
      next.audience = startCapital(next.audience)
      if (next.objectives) next.objectives = next.objectives.map(startCapital)
      if (next.suggested?.objectives) next.suggested = { ...next.suggested, objectives: next.suggested.objectives.map(startCapital) }
      proposalRef.current = next
      setProposal(next)
      const said = [next.intro, ...next.clarifications.map((c) => c.question)].filter(Boolean).join('\n\n')
      const logId = takeIntakeLogId()
      // The first clarifying question comes right after the assistant said what it will do with what was brought: one message, not two in a row (user, 2026-11-04).
      if (seed && pending?.kind === 'clarify' && next.agentAsked === undefined) {
        setMessages((m) => {
          const last = m[m.length - 1]
          if (last?.role !== 'ai' || last.proposal) return [...m, { id: `${Date.now()}-${m.length}`, at: new Date(), role: 'ai', text: said, proposal: next, ...(logId ? { logId } : {}) }]
          return [...m.slice(0, -1), { ...last, text: `${last.text} ${said}`, proposal: { ...next, intro: `${last.text} ${next.intro}` }, ...(logId ? { logId } : {}) }]
        })
      } else push({ role: 'ai', text: said, proposal: next, ...(logId ? { logId } : {}) })
    } catch (err) {
      console.error(err)
      setError(intakeErrorMessage(err))
    } finally {
      setStatus('idle')
    }
  }, [])

  /**
   * The answer to "improve it, or build it as written?", asked once the plan is ready: it reads as the researcher's message, sets how the plan is generated, and the chat goes on to the plan
   * (Improve it improves the questions first, with only the working indicator showing). Asked last so the researcher can talk things through first (Tamy, 2026-11-13).
   */
  const answerMode = useCallback(async (picked: IntakeMode, said: string) => {
    const held = modeAskRef.current
    if (!held) return
    modeAskRef.current = null
    setModeAsk(null)
    modeChosenRef.current = true
    // Answering it drafts the interview at once (IntakeChat), so the plan-ready line says so instead of pointing at the plan.
    modeJustAnsweredRef.current = true
    setMode(picked)
    modeRef.current = picked
    // Build with improvements also adds the questions the review suggested for topics none of theirs covers (Tamy, 2026-11-17), written by the assistant, under the topic they cover.
    // It also removes the questions the review recommended removing, those that serve none of the topics (Tamy, 2026-11-17).
    const adds = picked === 'review' ? (held.fit?.missing ?? []).filter((m) => m.question?.trim()) : []
    // And, with Improve my questions on, the ones the review would cut to fit the length they stated (Tamy, 2026-11-28); off keeps them all.
    const drops = new Set(picked === 'review' ? [...(held.fit?.offTopic ?? []).filter((q) => !q.replaceWith).map((q) => q.text.trim()), ...(held.fit?.cut?.questions ?? []).map((q) => q.text.trim())] : [])
    // When every question missed the plan, each is replaced in place by the one the review wrote for it (Tamy, 2026-11-17).
    // A question removed while others are added is replaced by one of them, in its place and under that question's topic (Tamy, 2026-11-23).
    const swaps = new Map(picked === 'review' ? (held.fit?.offTopic ?? []).filter((q) => q.replaceWith).map((q) => [q.text.trim(), { text: q.replaceWith!.trim(), topic: q.replaceTopic }] as const) : [])
    // The questions suggested to reach 10 minutes are part of the improvements too: Build it as written adds none of them.
    const extras = picked === 'review' ? (held.fit?.extra ?? []) : []
    const plan = proposalRef.current
    if ((adds.length || drops.size || swaps.size || extras.length) && plan) {
      const topicOf = (t: string) => (plan.objectives ?? []).findIndex((o) => o.trim() === t.trim()) + 1
      const added: ProposedQuestion[] = [
        ...adds.map((m): ProposedQuestion => ({ text: m.question!.trim(), kind: 'open-end', byAssistant: true, ...(topicOf(m.topic) ? { objective: topicOf(m.topic) } : {}) })),
        // The questions suggested so the interview still runs at least 10 minutes (Tamy, 2026-11-17).
        ...extras.map((e): ProposedQuestion => ({ text: e.question, kind: 'open-end', byAssistant: true, ...(e.topic && topicOf(e.topic) ? { objective: topicOf(e.topic) } : {}) })),
      ]
      const kept = plan.questions.filter((q) => !drops.has(q.text.trim())).map((q): ProposedQuestion => {
        const swap = swaps.get(q.text.trim())
        return swap ? { text: swap.text, kind: 'open-end', byAssistant: true, ...(swap.topic && topicOf(swap.topic) ? { objective: topicOf(swap.topic) } : {}) } : q
      })
      const numbered = (picked: (q: PlanFit['offTopic'][number]) => boolean) => (held.fit?.offTopic ?? []).filter(picked).map((q) => q.number)
      setBuiltWith({
        added: added.length,
        removed: plan.questions.length - kept.length,
        replaced: numbered((q) => !!q.replaceWith),
        dropped: numbered((q) => !q.replaceWith),
        ...(held.fit?.cut ? { cut: { numbers: held.fit.cut.questions.map((q) => q.number), minutes: held.fit.cut.minutes } } : {}),
        forTopics: adds.length,
        forLength: extras.length,
      })
      const next = { ...plan, questions: [...kept, ...added] }
      proposalRef.current = next
      setProposal(next)
    }
    // The line about the plan comes from chooseMethod, once the plan shows.
    setMessages((m) => [...m, { id: `${Date.now()}-${m.length}`, at: new Date(), role: 'user', text: said }])
    await chooseMethodRef.current(held.method, true)
  }, [])

  /** The researcher sends a message: their first one (with an optional file) or a later request for changes. */
  const send = useCallback(
    async (text: string, file: IntakeFile | null = null, startMode?: IntakeMode, held = false, ticked?: string[], sent: Stimulus[] = []) => {
      if (status !== 'idle' || (!text.trim() && !file && !sent.length)) return
      newStimuliRef.current = sent.map((s) => s.name)
      if (sent.length) {
        stimuliRef.current = [...stimuliRef.current.filter((s) => !sent.some((n) => n.name === s.name)), ...sent]
        setStimuli(stimuliRef.current)
      }
      if (file) attachedRef.current = true
      if (file?.text?.trim()) {
        filesRef.current = withFile(filesRef.current, file)
        setFiles(filesRef.current)
      }
      // The plan waits for the answer to "improve it, or build it as written?": what they write is read as that answer, by rules. Anything else (a change, a question about the plan) is a
      // turn like any other: the choice waits, and the question comes back once the plan is ready again.
      const asking = modeAskRef.current
      const askedKey = reviewedKey(proposalRef.current)
      if (asking) {
        let picked = readModeReply(text)
        if (!picked) {
          const talked = await talk(text, stepFor({ modeAsk: true }))
          if (talked.handled) return
          picked = readModeReply(talked.text)
        }
        if (picked) return answerMode(picked, text.trim())
        // Anything else is a turn like any other, and the two answers stay on screen until the researcher picks one (Tamy, 2026-11-17). When the turn changes their questions, the
        // review is made again for the new ones (below).
      }
      // A message that brings questions or a file: the chat goes on with the conversation, keeping their wording, and asks how to treat them once the plan is ready, unless the message says.
      // For typed text this is the rules' first reading; the intake assistant's (`broughtContent`) replaces it once the turn is back (below).
      const broughtBefore = broughtRef.current
      if (bringsMaterial(text, file) && (!!file || !talksToAssistant(text))) {
        broughtRef.current = true
        const stated = modeChosenRef.current ? null : statedMode(text)
        if (stated) {
          modeChosenRef.current = true
          setMode(stated)
          modeRef.current = stated
          startMode = stated
        }
      } else if (!modeChosenRef.current && statesAsWritten(text)) {
        // Said later, before the question is asked ("keep my questions as they are"): only a plain "as written" counts, since "fix question 2" is a change, not a choice (Tamy, 2026-11-13).
        modeChosenRef.current = true
        setMode('as-written')
        modeRef.current = 'as-written'
        startMode = 'as-written'
      }
      // The study is waiting for the link to the site or prototype: what they write is read as that answer.
      const waitingLink = linkRef.current
      if (waitingLink && !waitingLink.answered) {
        let reply = readLinkReply(text)
        if (!reply) {
          const talked = await talk(text, stepFor({ link: true }))
          if (talked.handled) return
          reply = readLinkReply(talked.text)
        }
        if (reply) return answerLink(reply, text.trim())
        setMessages((m) => [...m, { id: `${Date.now()}-${m.length}`, at: new Date(), role: 'user', text: text.trim() }, { id: `${Date.now()}-${m.length + 1}`, at: new Date(), role: 'ai', text: 'I couldn’t find a link in that. Paste it (starting with https://), or choose Skip.' }])
        return
      }
      // The study is waiting for the answer about the suggested improvements: what they write is read as that answer, by rules.
      const waiting = improvementRef.current
      if (waiting && !waiting.choice) {
        let choice = parseImprovementReply(text, waiting.changes.length)
        if (!choice) {
          const talked = await talk(text, stepFor({ improvements: true }))
          if (talked.handled) return
          choice = parseImprovementReply(talked.text, waiting.changes.length)
        }
        if (choice) return answerImprovements(choice, text.trim())
        setMessages((m) => [...m, { id: `${Date.now()}-${m.length}`, at: new Date(), role: 'user', text: text.trim() }, { id: `${Date.now()}-${m.length + 1}`, at: new Date(), role: 'ai', text: 'I couldn’t tell which you want. Say “as written”, “all”, or the numbers, for example “only 1 and 3”.' }])
        return
      }
      // The assistant may ask itself whether to improve what was brought or build it as written (with a document, before it adds the questions): the answer sets the mode, as the buttons do.
      const picked = !startMode && pendingRef.current?.kind === 'clarify' && asksMode(pendingRef.current.clarification.question) ? readModeReply(text) : null
      const nextMode = startMode ?? picked
      if (nextMode) {
        setMode(nextMode)
        modeRef.current = nextMode
      }
      if (picked) modeChosenRef.current = true
      setBriefConfirmed(false)
      // After a message that said another format, or not research, this one is a new request: nothing of the earlier one is carried over.
      if (pendingRef.current?.kind === 'unsupported') {
        pendingRef.current = null
        proposalRef.current = null
        sourceRef.current = { text: '', verifiable: true }
        briefRef.current = ''
      }
      briefRef.current = briefWithTurn(briefRef.current, pendingRef.current?.kind === 'clarify' ? pendingRef.current.clarification.question : undefined, text, file?.text)
      last.current = { text, file }
      sourceRef.current = {
        text: `${sourceRef.current.text}\n${text}\n${file?.text ?? ''}`,
        verifiable: sourceRef.current.verifiable && (!file || file.text !== undefined),
      }
      // Until the activity is created the method can still be changed by writing it.
      const named = methodNamedIn(text)
      if (named && methodRef.current) {
        setMethod(named)
      }
      startedRef.current = true
      if (!held) push({ role: 'user', text: text.trim(), file: file ? { name: file.name, type: file.type } : undefined, ...(sent.length ? { stimuli: sent.map(({ name, kind }) => ({ name, kind })) } : {}) })
      const asked = proposalRef.current
      await ask(text, file, proposalRef.current, held, ticked)
      // Typed text: the intake assistant says whether it brought content to build from or only talked about what to learn or to it (Tamy, 2026-11-18: an idea with a question in it was
      // asked "How should I treat what you brought?"). A file or pasted text always brought something. The rules' reading stands when the assistant did not say (no model answered).
      const answered = proposalRef.current
      if (!file && answered && answered !== asked && typeof answered.broughtContent === 'boolean') {
        if (answered.broughtContent) broughtRef.current = true
        else if (!modeChosenRef.current) broughtRef.current = broughtBefore
      }
      // Their questions changed while the two answers waited: the review is made again for them, with the answers under it.
      if (asking && modeAskRef.current && reviewedKey(proposalRef.current) !== askedKey) {
        modeAskRef.current = null
        setModeAsk(null)
        await chooseMethodRef.current(asking.method, true)
      }
      // The choice set aside for a change comes back once the plan is ready again (after this turn, or a later one).
      const again = askAgainRef.current
      if (again && readyToChooseMode(proposalRef.current, methodRef.current, false, 'idle')) {
        askAgainRef.current = null
        await chooseMethodRef.current(again, true)
      }
    },
    [ask, answerImprovements, answerLink, setMethod, status, answerMode],
  )
  sendRef.current = send

  /** The researcher picks a research method: it reads as a message they sent, like any other answer, and brings up the settings to confirm. */
  const chooseMethod = useCallback(async (picked: ResearchMethod, automatic = false) => {
    // The plan is ready and the researcher brought a file or questions without saying how to treat them: the chat asks now, as the last step before the plan, in the same message as its
    // reply (whose call to action to click Build study waits until the plan is shown).
    // Only when there is something to improve: questions of the researcher's own in the plan. A file or pasted text with none (concepts, a brief, stimulus) is not asked about (Melanie's
    // feedback session, 2026-11-20: "which questions? I didn't bring any questions"; until then any file counted, Tamy 2026-11-18).
    const somethingBrought = hasOwnQuestions(proposalRef.current)
    if (automatic && broughtRef.current && somethingBrought && !modeChosenRef.current && !modeAskRef.current) {
      const next: { method: ResearchMethod; fit?: PlanFit } = { method: picked }
      modeAskRef.current = next
      // What it would improve comes first, so the choice is informed (Tamy, 2026-11-13): improve-content reads the researcher's questions and only suggests; the coverage check says how
      // they fit what the researcher told the chat (Tamy, 2026-11-17).
      let changes: SuggestedChange[] | null = null
      const plan = proposalRef.current
      if (previewRef.current && plan?.questions.some((q) => !q.byAssistant)) {
        setStatus('checking-questions')
        try {
          const reviewed = await previewRef.current(plan, picked, sourceRef.current.text).catch(() => null)
          changes = reviewed?.changes ?? null
          next.fit = reviewed?.fit
        } finally {
          setStatus('idle')
        }
      }
      setModeAsk({ ...next })
      // After a list of changes the question is about those changes (Tamy, 2026-11-13); otherwise the general one. The list goes on the message as data (a heading per question with
      // its steps) and the question after it.
      // The review ends with what each button does (`previewClose`), so the question is asked only when no review could be made (Tamy, 2026-11-17).
      const asked = changes ? '' : REVIEW_UNAVAILABLE
      const preview = changes ? { preview: changes, previewTotal: plan?.questions.filter((q) => !q.byAssistant).length ?? 0, ...(next.fit ? { previewFit: next.fit } : {}) } : {}
      setMessages((m) => {
        const last = m[m.length - 1]
        if (last?.role !== 'ai') return [...m, { id: `${Date.now()}-${m.length}`, at: new Date(), role: 'ai', text: '', ...preview, followUp: asked }]
        // Answering drafts the interview at once (2026-11-17), so the reply's line about a draft to review next is dropped too (live test, 2026-11-17).
        const text = withoutNextStep(last.text)
        return [...m.slice(0, -1), { ...last, text, ...(last.proposal ? { proposal: { ...last.proposal, intro: withoutNextStep(last.proposal.intro ?? '') } } : {}), ...preview, followUp: [last.followUp ? withoutPlanReady(last.followUp) : '', asked].filter(Boolean).join('\n\n') }]
      })
      return
    }
    // Choosing the method also says the goal, audience and objectives are right.
    setBriefConfirmed(true)
    setMethod(picked)
    // The researcher is not asked for the mode: the assistant says what it sets up and what is not possible, instead of a message from them.
    // That statement leads the assistant's next message instead of being a message of its own (one reply, not two in a row).
    if (!automatic) push({ role: 'user', text: RESEARCH_METHOD_LABELS[picked] })
    const lead = automatic && FEATURES.researchMethod ? `${MODE_STATEMENT}\n\n` : ''
    const label = RESEARCH_METHOD_LABELS[picked]
    // Auto mode names the research type now that the method is known (build-list item 13): the AI reads the brief and rules stand in when no model answers; every type is available for every
    // method. Manual asks for it in the settings step instead.
    let setWhy = ''
    // Improve it could not tell which method fits (Not sure): the chat asks instead, with every method that works with the mode.
    let asksType = false
    if (FEATURES.researchMethod && modeRef.current === 'review' && proposalRef.current) {
      setStatus('thinking')
      try {
        const { type, reason } = await chooseResearchType(proposalRef.current, picked, inferResearchType)
        // Improve it sets the method without asking: the chat says which and why, since it shapes the questions (Review 2026-11-03, decided 2026-11-04).
        asksType = type === 'unknown'
        if (reason) setWhy = `${reason.replace(/[.\s]+$/, '')}, so I’ve set ${researchTypeInfo(type).label} as the research method. `
        const next = { ...proposalRef.current, researchType: type }
        proposalRef.current = next
        setProposal(next)
      } finally {
        setStatus('idle')
      }
    }
    // Manual asks the research method next, always: the AI orders the types (and may propose a new one) first, with only the thinking line showing, so the options never appear and then change.
    if ((modeRef.current !== 'review' || asksType) && proposalRef.current && settingsSteps(picked, proposalRef.current, modeRef.current)[0] === 'researchType') {
      setStatus('thinking')
      try {
        setTypeRanking(await rankResearchTypesWithAI(briefOf(proposalRef.current), picked))
      } catch {
        setTypeRanking('failed')
      } finally {
        setStatus('idle')
      }
    }
    // With the research method step hidden (scoped down, 2026-11-13) and nothing left to confirm, the chat adds nothing: the assistant's reply already ends with the next step, and the
    // mode and settings notes read as stray pieces under it (Tamy, 2026-11-13).
    if (!FEATURES.researchMethod && automatic && !settingsSteps(picked, proposalRef.current, modeRef.current).length) {
      // The plan shows now: the chat says what to do with it, also when the researcher said how to build it up front (Tamy, 2026-11-13), so no question came before it.
      // The reply's own line about what comes next ("A draft to review comes next") is dropped: the plan is on screen now, and this line says what to do with it.
      // Answering "Build with improvements / Build it as written" builds the study at once: no line in between, the next reply says what was created (Tamy, 2026-11-17).
      const justAnswered = modeJustAnsweredRef.current
      modeJustAnsweredRef.current = false
      if (justAnswered) return
      const ready = planReadyText(proposalRef.current?.objectives?.length ?? 0)
      setMessages((m) => {
        const last = m[m.length - 1]
        if (last?.role !== 'ai') return [...m, { id: `${Date.now()}-${m.length}`, at: new Date(), role: 'ai', text: ready }]
        const proposal = last.proposal ? { ...last.proposal, intro: withoutNextStep(last.proposal.intro ?? '') } : last.proposal
        return [...m.slice(0, -1), { ...last, text: withoutNextStep(last.text), ...(proposal ? { proposal } : {}), followUp: [last.followUp ? withoutNextStep(last.followUp) : '', ready].filter(Boolean).join('\n\n') }]
      })
      return
    }
    // With nothing left to confirm (the language came from the researcher's own text), the activity is built straight away.
    // When the chat moves on by itself, this is part of the assistant's last message, not a second one (user, 2026-11-03).
    ;(automatic ? join : push)({
      role: 'ai',
      text: lead + (settingsSteps(picked, proposalRef.current, modeRef.current).length
        ? settingsSteps(picked, proposalRef.current, modeRef.current)[0] === 'researchType'
          ? rankingRef.current && rankingRef.current !== 'failed' && rankingRef.current.assign
            ? assignedText(rankingRef.current.assign, rankingRef.current.reason)
            : `Almost there! Let’s pick a research method for your ${label} study. It tells the AI assistant what kind of study this is, like concept validation or discovery interviews, so it can give you better advice on your questions. If you start with a blank study, the AI assistant will also use it to suggest the first questions. You can change it anytime in Settings.`
          : `Before I build your ${label} study, confirm the settings that matter most for how it runs.`
        : modeRef.current === 'review'
          ? `${setWhy}Everything you didn’t specify is taken from your project’s settings. Review the study plan, then build your ${label} study when you’re ready.`
          : `I have everything I need to build your ${label} study.`),
    })
  }, [setMethod, setTypeRanking])
  chooseMethodRef.current = chooseMethod

  /** A pick in the settings steps (research method, language, recording): it reads as a message the researcher sent, and the assistant answers (a chat alternates, one from each). */
  const answerSetting = useCallback((picked: string, reply: string) => {
    push({ role: 'user', text: picked })
    push({ role: 'ai', text: reply })
  }, [])

  /** Asks again for the last message, starting from the same understanding as before it. */
  const regenerate = useCallback(async () => {
    if (status !== 'idle' || !last.current) return
    setMessages((m) => (m[m.length - 1]?.role === 'ai' ? m.slice(0, -1) : m))
    pendingRef.current = priorPendingRef.current
    agentHistory.current.length = historyMark.current
    await ask(last.current.text, last.current.file, priorRef.current)
  }, [ask, status])

  /**
   * Edits the researcher's last message and asks again with the new wording, from the same understanding as before it (Fiamma's usability test, 2026-11-17; Tamy, 2026-11-20: the last
   * message only). Its reply is dropped; the message keeps its place with the new text.
   */
  const editLast = useCallback(
    async (text: string) => {
      const said = text.trim()
      if (status !== 'idle' || !last.current || !said) return
      setMessages((m) => {
        const i = m.map((x) => x.role).lastIndexOf('user')
        return i < 0 ? m : [...m.slice(0, i), { ...m[i], text: said }]
      })
      pendingRef.current = priorPendingRef.current
      agentHistory.current.length = historyMark.current
      last.current = { ...last.current, text: said }
      await ask(said, last.current.file, priorRef.current)
    },
    [ask, status],
  )

  const reset = useCallback(() => {
    setMessages([])
    setOpened(false)
    setBuiltWith({ added: 0, removed: 0 })
    modeAskRef.current = null
    setModeAsk(null)
    broughtRef.current = false
    attachedRef.current = false
    modeChosenRef.current = false
    askAgainRef.current = null
    startedRef.current = false
    improvementRef.current = null
    setImprovement(null)
    linkRef.current = null
    setLink(null)
    setProposal(null)
    setBriefConfirmed(false)
    setMethod(null)
    setTypeRanking(null)
    setMode('as-written')
    modeRef.current = 'as-written'
    sourceRef.current = { text: '', verifiable: true }
    briefRef.current = ''
    agentHistory.current = []
    filesRef.current = []
    stimuliRef.current = []
    setStimuli([])
    setFiles([])
    proposalRef.current = null
    last.current = null
    priorRef.current = null
    pendingRef.current = null
    priorPendingRef.current = null
    setError(null)
    setStatus('idle')
  }, [setMethod, setTypeRanking])

  /**
   * The chat as it stands, to pick up again later (Tamy, 2026-12-04: a new study is listed as a Draft from its first message, and clicking it while still in the chat shows the chat again).
   * Plain data, so it can be saved; `restore` puts it back.
   */
  const snapshot = useCallback((): IntakeSnapshot => ({
    messages: messagesRef.current,
    opened,
    builtWith,
    modeAsk: modeAskRef.current,
    brought: broughtRef.current,
    attached: attachedRef.current,
    modeChosen: modeChosenRef.current,
    askAgain: askAgainRef.current,
    started: startedRef.current,
    improvement: improvementRef.current,
    link: linkRef.current,
    proposal: proposalRef.current,
    briefConfirmed,
    method: methodRef.current,
    typeRanking: rankingRef.current,
    mode: modeRef.current,
    source: sourceRef.current,
    brief: briefRef.current,
    agentHistory: agentHistory.current,
    historyMark: historyMark.current,
    files: filesRef.current,
    stimuli: stimuliRef.current,
    last: last.current,
    prior: priorRef.current,
    pending: pendingRef.current,
    priorPending: priorPendingRef.current,
  }), [opened, builtWith, briefConfirmed])

  /** Puts back a chat `snapshot` took. A reply it was waiting for is lost, so it offers to ask again. */
  const restore = useCallback((saved: IntakeSnapshot) => {
    const messages = saved.messages.map((m) => ({ ...m, at: new Date(m.at) }))
    setMessages(messages)
    setOpened(saved.opened)
    setBuiltWith(saved.builtWith)
    modeAskRef.current = saved.modeAsk
    setModeAsk(saved.modeAsk)
    broughtRef.current = saved.brought
    attachedRef.current = saved.attached
    modeChosenRef.current = saved.modeChosen
    modeJustAnsweredRef.current = false
    askAgainRef.current = saved.askAgain
    startedRef.current = saved.started
    improvementRef.current = saved.improvement
    setImprovement(saved.improvement)
    linkRef.current = saved.link
    setLink(saved.link)
    proposalRef.current = saved.proposal
    setProposal(saved.proposal)
    setBriefConfirmed(saved.briefConfirmed)
    setMethod(saved.method)
    setTypeRanking(saved.typeRanking)
    setMode(saved.mode)
    modeRef.current = saved.mode
    sourceRef.current = saved.source
    briefRef.current = saved.brief
    agentHistory.current = saved.agentHistory
    historyMark.current = saved.historyMark
    filesRef.current = saved.files
    setFiles(saved.files)
    stimuliRef.current = saved.stimuli
    setStimuli(saved.stimuli)
    newStimuliRef.current = []
    last.current = saved.last
    priorRef.current = saved.prior
    pendingRef.current = saved.pending
    priorPendingRef.current = saved.priorPending
    setStatus('idle')
    setError(messages.at(-1)?.role === 'user' && saved.last ? 'The AI didn’t answer.' : null)
  }, [setMethod, setTypeRanking])

  /**
   * The questions the AI drafted for the Study Plan go into the plan itself (Tamy, 2026-11-12, from the QA pass: a thumbs down on a drafted question reached a chat that saw no questions), and
   * their reviewed wording replaces them after the chat changed one. Only while the plan has none or holds the drafted ones, so the researcher's own questions are never replaced. Returns the plan.
   */
  const setDraftedQuestions = useCallback((questions: ProposedQuestion[], brief?: { goal: string; audience: string; objectives: string[] }): Proposal | null => {
    const current = proposalRef.current
    if (!current || (current.questions.length && !current.draftedFromMethod) || !questions.length) return null
    // The goal, audience and objectives the quality check's fixes changed go into the plan with the questions, so the plan shows what was checked.
    const next = { ...current, ...(brief ? { goal: brief.goal, audience: brief.audience, objectives: brief.objectives } : {}), questions, draftedFromMethod: true }
    proposalRef.current = next
    setProposal(next)
    return next
  }, [])

  /** Improve it's improved questions go into the plan in place of the researcher's (Tamy, 2026-11-13: the plan showed the file's questions unimproved). Returns the plan. */
  const setImprovedQuestions = useCallback((questions: ProposedQuestion[]): Proposal | null => {
    const current = proposalRef.current
    if (!current || !current.questions.length || !questions.length) return null
    const next = { ...current, questions, improvedInPlan: true }
    proposalRef.current = next
    setProposal(next)
    return next
  }, [])

  /** Says under the assistant's last reply what Improve it changed (the reply was written before it ran). */
  const noteImprovement = useCallback((note: string) => {
    setMessages((m) => {
      const i = m.findLastIndex((x) => x.role === 'ai')
      return i < 0 ? m : [...m.slice(0, i), { ...m[i], improvedNote: note }, ...m.slice(i + 1)]
    })
  }, [])

  return { snapshot, restore, opened, open, builtWith, messages, files, stimuli, status, typeRanking, error, proposal, briefConfirmed, method, chooseMethod, answerSetting, mode, modeAsk, answerMode, send, regenerate, editLast, reset, improvement, askImprovements, answerImprovements, link, askLink, answerLink, setDraftedQuestions, setImprovedQuestions, noteImprovement }
}
