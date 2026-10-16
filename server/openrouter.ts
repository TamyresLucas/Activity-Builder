/// <reference types="node" />
import { openRouterDailyReset } from './limits.js'
import type { Content, FunctionCall, FunctionDeclaration } from '@google/genai'

/**
 * The fallback when Gemini can't answer (rate limit, busy, key problem): the same request goes to free models on OpenRouter, over the OpenAI-style chat API
 * (Alibaba Cloud Model Studio and local servers such as Ollama speak it too). The app talks Gemini's format, so the request is converted going out and the
 * answer converted coming back, including the tool calls the chat assistant relies on.
 */

export interface FallbackConfig {
  apiKey: string
  /** Up to and including the version, e.g. https://openrouter.ai/api/v1 */
  baseUrl: string
  /** Tried in order: the first that answers wins. */
  models: string[]
}

export interface FallbackResult {
  status: number
  body: Record<string, unknown>
}

const OPENROUTER_URL = 'https://openrouter.ai/api/v1'

/** OpenRouter's free models end in ":free"; "openrouter/free" is its router over them. Anything else can cost money. */
export const isFreeModel = (id: string) => id.endsWith(':free') || id === 'openrouter/free'

/**
 * The fallback is on only when a key and at least one model are set (there is no default model: free model ids change). On OpenRouter only free models are
 * ever called: a paid id in the list is dropped (and says so in the log), and with none left the fallback stays off rather than risk a charge.
 * Variables: OPENROUTER_API_KEY and OPENROUTER_MODELS (comma separated, in order); the older QWEN_API_KEY, QWEN_MODEL and QWEN_BASE_URL still work.
 */
export function fallbackFromEnv(env: Record<string, string | undefined>): FallbackConfig | undefined {
  const apiKey = (env.OPENROUTER_API_KEY || env.QWEN_API_KEY)?.trim()
  const listed = (env.OPENROUTER_MODELS || env.QWEN_MODEL || '').split(',').map((m) => m.trim()).filter(Boolean)
  if (!apiKey || !listed.length) return undefined
  const baseUrl = ((env.OPENROUTER_BASE_URL || env.QWEN_BASE_URL)?.trim() || OPENROUTER_URL).replace(/\/+$/, '')
  const onOpenRouter = new URL(baseUrl).hostname.endsWith('openrouter.ai')
  const models = onOpenRouter ? listed.filter(isFreeModel) : listed
  if (models.length < listed.length) console.warn(`Fallback: ignoring models that are not free: ${listed.filter((m) => !models.includes(m)).join(', ')}`)
  return models.length ? { apiKey, baseUrl, models } : undefined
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

/** Some models print their reasoning in <think> tags first; the reader wants only the answer. */
const withoutThinking = (text: string) => text.replace(/<think>[\s\S]*?<\/think>/g, '').trim()

/** The answer in the shape the app reads for Gemini: the text, the function calls, and the model's turn for the conversation history. */
export function fromOpenAiResponse(json: unknown, model?: string): FallbackResult | null {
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
  return { status: 200, body: { content: { role: 'model', parts }, text, functionCalls, provider: 'openrouter', ...(model ? { model } : {}) } }
}

/** The answer of the first model that has one, or, when none does, when the daily limit resets if that is why (OpenRouter's free models share one daily allowance, so one daily 429 ends the attempt). */
export type FallbackOutcome = { answer: FallbackResult; dailyResetAt?: undefined } | { answer: null; dailyResetAt: number | null }

/** Asks the models in turn for the same thing Gemini was asked. */
export async function askFallback(request: { contents: Content[]; systemInstruction: string; functionDeclarations: FunctionDeclaration[] }, config: FallbackConfig, fetchImpl: typeof fetch = fetch): Promise<FallbackOutcome> {
  const messages = toOpenAiMessages(request.systemInstruction, request.contents)
  if (!messages) return { answer: null, dailyResetAt: null }
  for (const model of config.models) {
    try {
      const response = await fetchImpl(`${config.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${config.apiKey}` },
        body: JSON.stringify({
          model,
          messages,
          ...(request.functionDeclarations.length ? { tools: toOpenAiTools(request.functionDeclarations), tool_choice: 'auto' } : {}),
        }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      })
      if (!response.ok) {
        // Only a coarse reason is logged: never the key or the provider's raw answer. Free models are often busy: the next one is tried.
        console.error(`Fallback failed (${model}): HTTP ${response.status}`)
        if (response.status === 429) {
          const dailyResetAt = openRouterDailyReset(await response.text().catch(() => ''), response.headers)
          if (dailyResetAt) return { answer: null, dailyResetAt }
        }
        continue
      }
      const answer = fromOpenAiResponse(await response.json(), model)
      if (answer) return { answer }
      console.error(`Fallback failed (${model}): empty answer`)
    } catch (err) {
      console.error(`Fallback failed (${model}):`, err instanceof Error ? err.name : 'error')
    }
  }
  return { answer: null, dailyResetAt: null }
}
