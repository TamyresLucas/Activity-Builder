/// <reference types="node" />
import { tokensFromOpenAi, type Attempt } from './braintrustLog.js'
import type { Content, FunctionCall, FunctionDeclaration } from '@google/genai'

/**
 * The only model provider: Braintrust's AI proxy, over the OpenAI-style chat API (decided 2026-11-02: Gemini, Groq and OpenRouter are gone, so every prompt needs a model saved in Braintrust).
 * The app talks Gemini's request format, so the request is converted going out and the answer converted coming back, including the tool calls the chat assistant relies on and an attached
 * PDF or image.
 */

export interface FallbackConfig {
  apiKey: string
  /** Up to and including the version, e.g. https://api.braintrust.dev/v1/proxy */
  baseUrl: string
  /** Tried in order: the first that answers wins. */
  models: string[]
  /** Who this is, told to the browser in the reply (`provider`). */
  name?: 'braintrust'
  /** The OpenAI `reasoning_effort` to ask for (none, low, medium, high); not sent when not given. */
  reasoningEffort?: string
  /** The temperature saved with a managed prompt; not sent when not given. */
  temperature?: number
}

export interface FallbackResult {
  status: number
  body: Record<string, unknown>
}

/** How long one model gets to answer: a long document read into a full study took 25 seconds. */
const TIMEOUT_MS = 60_000

/** A user message with an attached file: the text and each file as a part (a PDF as a base64 `file`, an image as an `image_url`). */
type OpenAiPart = { type: 'text'; text: string } | { type: 'file'; file: { filename: string; file_data: string } } | { type: 'image_url'; image_url: { url: string } }

interface OpenAiMessage {
  role: 'system' | 'user' | 'assistant' | 'tool'
  content: string | OpenAiPart[] | null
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
 * message with the same id. A PDF or an image attached to a message goes with it as a part; any other file, or one given by address (`fileData`), makes it null (not readable).
 */
/** An attached PDF or image as a message part; undefined for any other kind of file. */
function fileOf(inline: { mimeType?: string; data?: string }): OpenAiPart | undefined {
  if (!inline.data || !inline.mimeType) return undefined
  const url = `data:${inline.mimeType};base64,${inline.data}`
  if (inline.mimeType === 'application/pdf') return { type: 'file', file: { filename: 'attachment.pdf', file_data: url } }
  if (inline.mimeType.startsWith('image/')) return { type: 'image_url', image_url: { url } }
  return undefined
}

export function toOpenAiMessages(systemInstruction: string, contents: Content[]): OpenAiMessage[] | null {
  const messages: OpenAiMessage[] = [{ role: 'system', content: systemInstruction }]
  let counter = 0
  // Calls waiting for their response, by function name, oldest first.
  const pending = new Map<string, string[]>()
  for (const content of contents) {
    const parts = content.parts ?? []
    if (parts.some((p) => p.fileData || (p.inlineData && !fileOf(p.inlineData)))) return null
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
    const files = parts.flatMap((p) => (p.inlineData ? [fileOf(p.inlineData)!] : []))
    if (files.length) messages.push({ role: 'user', content: [...(text ? [{ type: 'text' as const, text }] : []), ...files] })
    else if (text) messages.push({ role: 'user', content: text })
  }
  return messages
}

/** Some models print their reasoning in <think> tags first; the reader wants only the answer. */
const withoutThinking = (text: string) => text.replace(/<think>[\s\S]*?<\/think>/g, '').trim()

/** The answer in the shape the app reads for Gemini: the text, the function calls, and the model's turn for the conversation history. */
export function fromOpenAiResponse(json: unknown, model?: string, provider: string = 'braintrust'): FallbackResult | null {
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
  return { status: 200, body: { content: { role: 'model', parts }, text, functionCalls, provider, ...(model ? { model } : {}) } }
}

/** The answer of the first model that has one, or none. */
export type FallbackOutcome = { answer: FallbackResult } | { answer: null }

/** Asks the models in turn. */
export async function askFallback(request: { contents: Content[]; systemInstruction: string; functionDeclarations: FunctionDeclaration[]; json?: boolean; trace?: Attempt[] }, config: FallbackConfig, fetchImpl: typeof fetch = fetch): Promise<FallbackOutcome> {
  const messages = toOpenAiMessages(request.systemInstruction, request.contents)
  if (!messages) return { answer: null }
  const provider = config.name ?? 'braintrust'
  for (const model of config.models) {
    const began = Date.now()
    const note = (ok: boolean, error?: string, tokens?: Record<string, number>) => request.trace?.push({ provider, model, ok, ...(error ? { error } : {}), ...(tokens ? { tokens } : {}), ms: Date.now() - began })
    try {
      const response = await fetchImpl(`${config.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${config.apiKey}` },
        body: JSON.stringify({
          model,
          messages,
          // The model checks the reply is valid JSON before sending it (a note quoting words with a stray quote mark otherwise breaks the reader).
          ...(request.json && !request.functionDeclarations.length ? { response_format: { type: 'json_object' } } : {}),
          ...(config.reasoningEffort ? { reasoning_effort: config.reasoningEffort } : {}),
          ...(config.temperature !== undefined ? { temperature: config.temperature } : {}),
          ...(request.functionDeclarations.length ? { tools: toOpenAiTools(request.functionDeclarations), tool_choice: 'auto' } : {}),
        }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      })
      if (!response.ok) {
        // Only a coarse reason is logged: never the key or the provider's raw answer.
        console.error(`Braintrust model failed (${model}): HTTP ${response.status}`)
        note(false, `HTTP ${response.status}`)
        continue
      }
      const json = await response.json()
      const answer = fromOpenAiResponse(json, model, config.name)
      if (answer) {
        note(true, undefined, tokensFromOpenAi(json))
        return { answer }
      }
      console.error(`Braintrust model failed (${model}): empty answer`)
      note(false, 'empty answer')
    } catch (err) {
      console.error(`Braintrust model failed (${model}):`, err instanceof Error ? err.name : 'error')
      note(false, err instanceof Error ? err.name : 'error')
    }
  }
  return { answer: null }
}

/** Asks each provider in turn. */
export async function askFallbacks(request: { contents: Content[]; systemInstruction: string; functionDeclarations: FunctionDeclaration[]; json?: boolean; trace?: Attempt[] }, configs: FallbackConfig[], fetchImpl: typeof fetch = fetch): Promise<FallbackOutcome> {
  for (const config of configs) {
    const outcome = await askFallback(request, config, fetchImpl)
    if (outcome.answer) return outcome
  }
  return { answer: null }
}
