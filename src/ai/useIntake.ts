import { useCallback, useRef, useState } from 'react'
import { inferFromDocument, intakeErrorMessage, proposeActivity, proposeOptions, type IntakeFile, type IntakeMode, type IntakeSource, type Proposal } from './intake'
import { advanceIntake, type IntakeAi } from '../intake/flow'
import type { Ask } from '../intake/system'
import { RESEARCH_METHOD_LABELS, type ResearchMethod } from '../types'

export interface IntakeMessage {
  id: string
  role: 'user' | 'ai'
  text: string
  at: Date
  file?: { name: string; type: string }
  /** The goal and audience the AI proposed (AI messages). */
  proposal?: Proposal
}

/** The research method a message names ("make it self-paced"), if any. */
export const methodNamedIn = (text: string): ResearchMethod | null =>
  /\bself[- ]?paced\b/i.test(text) ? 'self-paced' : /\blive interview\b/i.test(text) ? 'live-interview' : /\bai interview\b/i.test(text) ? 'ai-interview' : null

export type IntakeStatus = 'idle' | 'thinking'

/**
 * The conversation on the New activity screen, up to the moment the researcher picks a research method. The system answers by rules where it can and calls the AI
 * only where understanding is needed (see `advanceIntake`); either way a reply is a `Proposal`, which the chat shows the same way.
 */
export function useIntake() {
  const [messages, setMessages] = useState<IntakeMessage[]>([])
  const [status, setStatus] = useState<IntakeStatus>('idle')
  /** Set when the AI could not answer the last message; cleared by the next attempt. */
  const [error, setError] = useState<string | null>(null)
  const [proposal, setProposal] = useState<Proposal | null>(null)
  /** The research method picked so far; the chat then asks to confirm the high-impact settings before the builder opens. */
  const [method, setMethodState] = useState<ResearchMethod | null>(null)
  const methodRef = useRef<ResearchMethod | null>(null)
  const setMethod = useCallback((m: ResearchMethod | null) => {
    methodRef.current = m
    setMethodState(m)
  }, [])
  /** Chosen with the first message: whether the AI may review and improve the wording. Never changes silently. */
  const [mode, setMode] = useState<IntakeMode>('as-written')
  const modeRef = useRef<IntakeMode>('as-written')
  /** All the researcher has written or attached so far: what the AI's answers are checked against. */
  const sourceRef = useRef<IntakeSource>({ text: '', verifiable: true })
  const last = useRef<{ text: string; file: IntakeFile | null } | null>(null)
  const proposalRef = useRef<Proposal | null>(null)
  /** The understanding before the latest AI reply, so "ask again" starts from the same place. */
  const priorRef = useRef<Proposal | null>(null)
  /** What the system asked in its last reply (the next answer is read as the answer to it), and what it was before that reply, for "ask again". */
  const pendingRef = useRef<Ask | null>(null)
  const priorPendingRef = useRef<Ask | null>(null)
  /** The only places the AI is called from while an activity is being set up (see `advanceIntake`). */
  const ai = useRef<IntakeAi>({
    fromDocument: inferFromDocument,
    options: proposeOptions,
    full: (text, file, previous) => proposeActivity(text, file, previous, modeRef.current, sourceRef.current),
  })

  const push = (message: Omit<IntakeMessage, 'id' | 'at'>) =>
    setMessages((m) => [...m, { id: `${Date.now()}-${m.length}`, at: new Date(), ...message }])

  const ask = useCallback(async (text: string, file: IntakeFile | null, previous: Proposal | null) => {
    setStatus('thinking')
    setError(null)
    try {
      priorRef.current = previous
      priorPendingRef.current = pendingRef.current
      const { proposal: next, pending } = await advanceIntake({ text, file, previous, pending: pendingRef.current, mode: modeRef.current }, ai.current)
      pendingRef.current = pending
      proposalRef.current = next
      setProposal(next)
      push({ role: 'ai', text: [next.intro, ...next.clarifications.map((c) => c.question)].join('\n\n'), proposal: next })
    } catch (err) {
      console.error(err)
      setError(intakeErrorMessage(err))
    } finally {
      setStatus('idle')
    }
  }, [])

  /** The researcher sends a message: their first one (with an optional file) or a later request for changes. */
  const send = useCallback(
    async (text: string, file: IntakeFile | null = null, startMode?: IntakeMode) => {
      if (status !== 'idle' || (!text.trim() && !file)) return
      if (startMode) {
        setMode(startMode)
        modeRef.current = startMode
      }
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
      push({ role: 'user', text: text.trim(), file: file ? { name: file.name, type: file.type } : undefined })
      await ask(text, file, proposalRef.current)
    },
    [ask, setMethod, status],
  )

  /** The researcher picks a research method: it reads as a message they sent, like any other answer, and brings up the settings to confirm. */
  const chooseMethod = useCallback((picked: ResearchMethod) => {
    setMethod(picked)
    push({ role: 'user', text: RESEARCH_METHOD_LABELS[picked] })
    push({ role: 'ai', text: `Before I build your ${RESEARCH_METHOD_LABELS[picked]} activity, please confirm the settings that have the biggest impact on how it runs.` })
  }, [setMethod])

  /** Asks again for the last message, starting from the same understanding as before it. */
  const regenerate = useCallback(async () => {
    if (status !== 'idle' || !last.current) return
    setMessages((m) => (m[m.length - 1]?.role === 'ai' ? m.slice(0, -1) : m))
    pendingRef.current = priorPendingRef.current
    await ask(last.current.text, last.current.file, priorRef.current)
  }, [ask, status])

  const reset = useCallback(() => {
    setMessages([])
    setProposal(null)
    setMethod(null)
    setMode('as-written')
    modeRef.current = 'as-written'
    sourceRef.current = { text: '', verifiable: true }
    proposalRef.current = null
    last.current = null
    priorRef.current = null
    pendingRef.current = null
    priorPendingRef.current = null
    setError(null)
    setStatus('idle')
  }, [setMethod])

  return { messages, status, error, proposal, method, chooseMethod, mode, send, regenerate, reset }
}
