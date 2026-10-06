import { useCallback, useRef, useState } from 'react'
import { GoogleGenAI, type Content } from '@google/genai'
import type { Activity } from '../types'
import type { ActivityAction } from '../state/activityReducer'
import { createToolRunner, serializeActivity, systemInstruction, toolDeclarations } from './tools'

export interface ChatMessage {
  id: string
  role: 'user' | 'ai'
  text: string
  at: Date
}

const MODEL = 'gemini-2.5-flash'
const MAX_TOOL_ROUNDS = 6
const apiKey = import.meta.env.VITE_GEMINI_API_KEY as string | undefined

export const aiConfigured = Boolean(apiKey)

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

      if (!apiKey) {
        push('ai', 'The AI assistant isn’t configured yet. Add VITE_GEMINI_API_KEY to .env.local and restart the dev server.')
        return
      }

      setStatus('thinking')
      try {
        const ai = new GoogleGenAI({ apiKey })
        const run = createToolRunner(() => activityRef.current, dispatch)
        history.current.push({
          role: 'user',
          parts: [{ text: `Current activity:\n${serializeActivity(activityRef.current)}\n\nRequest: ${prompt}` }],
        })

        for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
          const response = await ai.models.generateContent({
            model: MODEL,
            contents: history.current,
            config: { systemInstruction, tools: [{ functionDeclarations: toolDeclarations }] },
          })
          const calls = response.functionCalls ?? []
          const modelContent = response.candidates?.[0]?.content
          if (modelContent) history.current.push(modelContent)

          if (calls.length === 0) {
            push('ai', response.text?.trim() || 'Done.')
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
        push('ai', 'Something went wrong talking to the AI service. Please try again.')
      } finally {
        setStatus('idle')
      }
    },
    [dispatch, status],
  )

  return { messages, status, send }
}
