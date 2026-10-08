import { useCallback, useRef, useState } from 'react'
import type { Content, FunctionCall } from '@google/genai'
import type { Activity } from '../types'
import type { ActivityAction } from '../state/activityReducer'
import { createToolRunner, serializeActivity, systemInstructionFor, toolDeclarationsFor } from './tools'

export interface ChatMessage {
  id: string
  role: 'user' | 'ai'
  text: string
  at: Date
}

const MAX_TOOL_ROUNDS = 6

/** What the server function (api/chat.ts) sends back. The API key lives there, never in the browser. */
interface ChatReply {
  content?: Content | null
  text?: string
  functionCalls?: FunctionCall[]
  error?: string
}

const ERROR_MESSAGES: Record<string, string> = {
  not_configured: 'The AI assistant isn’t configured yet. The server needs a GEMINI_API_KEY.',
  key_rejected: 'The AI service rejected the API key. Check the GEMINI_API_KEY on the server.',
  model_unavailable: 'The AI model is no longer available. The assistant needs updating to a newer Gemini model.',
  busy: 'The AI service is very busy right now. Please try again in a moment.',
  rate_limited: 'The AI service is busy or over its limit. Please try again in a moment.',
}

async function askGemini(contents: Content[], method: Activity['method']): Promise<ChatReply> {
  const response = await fetch('/api/chat', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ contents, systemInstruction: systemInstructionFor(method), functionDeclarations: toolDeclarationsFor(method) }),
  })
  const reply = (await response.json().catch(() => ({}))) as ChatReply
  if (!response.ok) throw new Error(reply.error ?? 'upstream_failed')
  return reply
}

export type ChatStatus = 'idle' | 'thinking' | 'executing'

export function useGeminiChat(activity: Activity, dispatch: (a: ActivityAction) => void) {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [status, setStatus] = useState<ChatStatus>('idle')
  const history = useRef<Content[]>([])
  const activityRef = useRef(activity)
  activityRef.current = activity

  const push = (role: ChatMessage['role'], text: string) =>
    setMessages((m) => [...m, { id: `${Date.now()}-${m.length}`, role, text, at: new Date() }])

  const send = useCallback(
    async (text: string) => {
      const prompt = text.trim()
      if (!prompt || status !== 'idle') return
      push('user', prompt)

      setStatus('thinking')
      try {
        const run = createToolRunner(() => activityRef.current, dispatch)
        history.current.push({
          role: 'user',
          parts: [{ text: `Current activity:\n${serializeActivity(activityRef.current)}\n\nRequest: ${prompt}` }],
        })

        for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
          const reply = await askGemini(history.current, activityRef.current.method)
          const calls = reply.functionCalls ?? []
          if (reply.content) history.current.push(reply.content)

          if (calls.length === 0) {
            push('ai', reply.text?.trim() || 'Done.')
            break
          }
          setStatus('executing')
          history.current.push({
            role: 'user',
            parts: calls.map((c) => ({
              functionResponse: { name: c.name ?? '', response: run(c.name ?? '', (c.args ?? {}) as Record<string, unknown>) },
            })),
          })
          setStatus('thinking')
          if (round === MAX_TOOL_ROUNDS - 1) push('ai', 'I made the changes above.')
        }
      } catch (err) {
        console.error(err)
        const reason = err instanceof Error ? err.message : ''
        push('ai', ERROR_MESSAGES[reason] ?? 'Something went wrong talking to the AI service. Please try again.')
      } finally {
        setStatus('idle')
      }
    },
    [dispatch, status],
  )

  return { messages, status, send }
}
