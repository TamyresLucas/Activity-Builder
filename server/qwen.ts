/// <reference types="node" />
import type { Content, FunctionCall, FunctionDeclaration } from '@google/genai'

/**
 * The fallback when Gemini can't answer (rate limit, busy, key problem): the same request goes to a Qwen model over the OpenAI-style chat API, which
 * OpenRouter (its free Qwen models), Alibaba Cloud Model Studio and local servers such as Ollama all speak. The app talks Gemini's format, so the request is
 * converted going out and the answer converted coming back, including the tool calls the chat assistant relies on.
 */

export interface FallbackConfig {
  apiKey: string
  /** Up to and including the version, e.g. https://openrouter.ai/api/v1 */
  baseUrl: string
  model: string
}

export interface FallbackResult {
  status: number
  body: Record<string, unknown>
}

/** The fallback is on only when a key and a model are set (there is no default model: free model ids change). */
export function fallbackFromEnv(env: Record<string, string | undefined>): FallbackConfig | undefined {
  const apiKey = env.QWEN_API_KEY?.trim()
  const model = env.QWEN_MODEL?.trim()
  if (!apiKey || !model) return undefined
  return { apiKey, model, baseUrl: (env.QWEN_BASE_URL?.trim() || 'https://openrouter.ai/api/v1').replace(/\/+$/, '') }
}

const TIMEOUT_MS = 30_000

interface OpenAiMessage {
  role: 'system' | 'user' | 'assistant' | 'tool'
  content: string | null
  tool_calls?: { id: string; type: 'function'; function: { name: string; arguments: string } }[]
  tool_call_id?: string
}

/** Gemini writes schema types in capitals ("OBJECT", "STRING"); the OpenAI format wants them in lower case. */
function lowerTypes(schema: unknown): unknown {
  if (Array.isArray(schema)) return schema.map(lowerTypes)
  if (typeof schema !== 'object' || schema === null) return schema
  return Object.fromEntries(Object.entries(schema).map(([k, v]) => [k, k === 'type' && typeof v === 'string' ? v.toLowerCase() : lowerTypes(v)]))
}

export function toOpenAiTools(declarations: FunctionDeclaration[]) {
  return declarations.map((d) => ({ type: 'function' as const, function: { name: d.name, description: d.description, parameters: lowerTypes(d.parameters ?? { type: 'object', properties: {} }) } }))
}

/**
 * The conversation as OpenAI messages. A function call in a model turn becomes an assistant tool call, and the function response that answers it a tool
 * message with the same id. Returns null when the conversation holds something the fallback can't read (an attached file).
 */
export function toOpenAiMessages(systemInstruction: string, contents: Content[]): OpenAiMessage[] | null {
  const messages: OpenAiMessage[] = [{ role: 'system', content: systemInstruction }]
  let counter = 0
  // Calls waiting for their response, by function name, oldest first.
  const pending = new Map<string, string[]>()
  for (const content of contents) {
    const parts = content.parts ?? []
    if (parts.some((p) => p.inlineData || p.fileData)) return null
    if (content.role === 'model') {
      const calls = parts.flatMap((p) => (p.functionCall ? [p.functionCall] : []))
      const text = parts.map((p) => p.text ?? '').join('')
      messages.push({
        role: 'assistant',
        content: text || null,
        ...(calls.length
          ? {
              tool_calls: calls.map((c) => {
                const id = `call_${counter++}`
                pending.set(c.name ?? '', [...(pending.get(c.name ?? '') ?? []), id])
                return { id, type: 'function' as const, function: { name: c.name ?? '', arguments: JSON.stringify(c.args ?? {}) } }
              }),
            }
          : {}),
      })
      continue
    }
    for (const p of parts) {
      if (p.functionResponse) {
        const name = p.functionResponse.name ?? ''
        const id = pending.get(name)?.shift() ?? `call_${counter++}`
        messages.push({ role: 'tool', tool_call_id: id, content: JSON.stringify(p.functionResponse.response ?? {}) })
      }
    }
    const text = parts.map((p) => p.text ?? '').join('')
    if (text) messages.push({ role: 'user', content: text })
  }
  return messages
}

/** Some Qwen models print their reasoning in <think> tags first; the reader wants only the answer. */
const withoutThinking = (text: string) => text.replace(/<think>[\s\S]*?<\/think>/g, '').trim()

/** The answer in the shape the app reads for Gemini: the text, the function calls, and the model's turn for the conversation history. */
export function fromOpenAiResponse(json: unknown): FallbackResult | null {
  const message = (json as { choices?: { message?: { content?: string | null; tool_calls?: { function?: { name?: string; arguments?: string } }[] } }[] })?.choices?.[0]?.message
  if (!message) return null
  const text = withoutThinking(message.content ?? '')
  const functionCalls: FunctionCall[] = (message.tool_calls ?? []).flatMap((c) => {
    if (!c.function?.name) return []
    try {
      return [{ name: c.function.name, args: c.function.arguments ? (JSON.parse(c.function.arguments) as Record<string, unknown>) : {} }]
    } catch {
      return []
    }
  })
  if (!text && !functionCalls.length) return null
  const parts = [...(text ? [{ text }] : []), ...functionCalls.map((functionCall) => ({ functionCall }))]
  return { status: 200, body: { content: { role: 'model', parts }, text, functionCalls, provider: 'qwen' } }
}

/** Asks the Qwen model for the same thing Gemini was asked. Returns null when it can't answer either (the caller then reports Gemini's reason). */
export async function askFallback(request: { contents: Content[]; systemInstruction: string; functionDeclarations: FunctionDeclaration[] }, config: FallbackConfig, fetchImpl: typeof fetch = fetch): Promise<FallbackResult | null> {
  const messages = toOpenAiMessages(request.systemInstruction, request.contents)
  if (!messages) return null
  try {
    const response = await fetchImpl(`${config.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${config.apiKey}` },
      body: JSON.stringify({
        model: config.model,
        messages,
        ...(request.functionDeclarations.length ? { tools: toOpenAiTools(request.functionDeclarations), tool_choice: 'auto' } : {}),
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
    if (!response.ok) {
      // Only a coarse reason is logged: never the key or the provider's raw answer.
      console.error(`Qwen fallback failed (${config.model}): HTTP ${response.status}`)
      return null
    }
    return fromOpenAiResponse(await response.json())
  } catch (err) {
    console.error('Qwen fallback failed:', err instanceof Error ? err.name : 'error')
    return null
  }
}
