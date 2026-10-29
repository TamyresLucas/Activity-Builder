/// <reference types="node" />
import type { IncomingMessage, ServerResponse } from 'node:http'
import { GoogleGenAI, type Content, type FunctionDeclaration } from '@google/genai'
import { askFallbacks, fallbacksFromEnv, type FallbackConfig } from '../server/openrouter.js'
import { geminiDailyReset } from '../server/limits.js'
import { braintrustFor, braintrustFromEnv, type BraintrustConfig, type Tier } from '../server/braintrust.js'

/**
 * Server-side Gemini call. The browser never sees the API key: it posts the conversation here and this function adds the
 * key (GEMINI_API_KEY, a plain server env var, never a VITE_ one) before talking to Google. Runs as a Vercel function in
 * production and inside the Vite dev server locally (see vite.config.ts).
 */

/** Best model first. Google's newest models are the first to be overloaded (503, or minutes-long answers), so a slow or busy model is given up on and the next one answers instead. */
const MODELS = ['gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.5-flash']
/** How long one model gets to answer before the next is tried. */
const MODEL_TIMEOUT_MS = 15_000
/** Just under Vercel's 4.5 MB request limit: room for a PDF (base64) sent with the conversation. */
const MAX_BODY_CHARS = 4_200_000
const MAX_CONTENTS = 100
const MAX_TOOLS = 20
const MAX_INSTRUCTION_CHARS = 20_000

export interface ChatResult {
  status: number
  body: Record<string, unknown>
}

interface ChatRequest {
  contents: Content[]
  systemInstruction: string
  functionDeclarations: FunctionDeclaration[]
  /** Ask for a JSON reply (the caller parses it). */
  json: boolean
  /** Which class of model answers when Braintrust's models are set up (see server/braintrust.ts). */
  tier: Tier
}

function parse(input: unknown): ChatRequest | null {
  if (typeof input !== 'object' || input === null) return null
  const { contents, systemInstruction, functionDeclarations, json, tier } = input as Record<string, unknown>
  if (!Array.isArray(contents) || contents.length === 0 || contents.length > MAX_CONTENTS) return null
  if (typeof systemInstruction !== 'string' || systemInstruction.length > MAX_INSTRUCTION_CHARS) return null
  if (!Array.isArray(functionDeclarations) || functionDeclarations.length > MAX_TOOLS) return null
  if (JSON.stringify(input).length > MAX_BODY_CHARS) return null
  return { contents: contents as Content[], systemInstruction, functionDeclarations: functionDeclarations as FunctionDeclaration[], json: json === true, tier: tier === 'writing' ? 'writing' : 'light' }
}

/**
 * Pure request handler, shared by the Vercel function and the dev server. When Gemini can't answer (no key, rate limit, busy, key rejected, anything else) and a
 * fallback is configured (GROQ_API_KEY and GROQ_MODELS, OPENROUTER_API_KEY and OPENROUTER_MODELS), the same request goes to those providers in turn; the caller can tell by `provider` in the reply.
 */
export async function handleChat(input: unknown, apiKey: string | undefined, providers?: FallbackConfig | FallbackConfig[], braintrust?: BraintrustConfig): Promise<ChatResult> {
  const request = parse(input)
  const fallback = providers ? [providers].flat() : []
  // Braintrust's models first, when they are set up; when they can't answer, everything below runs as it did.
  if (request && braintrust) {
    const first = await askFallbacks(request, [braintrustFor(braintrust, request.tier)])
    if (first.answer) return first.answer
  }
  if (!apiKey) {
    if (!fallback.length) return { status: 503, body: { error: 'not_configured' } }
    if (!request) return { status: 400, body: { error: 'bad_request' } }
    const outcome = await askFallbacks(request, fallback)
    if (outcome.answer) return outcome.answer
    return outcome.dailyResetAt ? dailyLimit(outcome.dailyResetAt) : { status: 503, body: { error: 'not_configured' } }
  }
  if (!request) return { status: 400, body: { error: 'bad_request' } }
  const failure = await askGemini(request, apiKey)
  if (failure.status === 200 || !fallback.length) return failure
  const outcome = await askFallbacks(request, fallback)
  if (outcome.answer) return outcome.answer
  // Everything is out for the day only when Gemini and the free models both are: then the researcher is told when it resets.
  if (failure.body.error === 'daily_limit') return outcome.dailyResetAt ? dailyLimit(Math.min(Number(failure.body.resetAt), outcome.dailyResetAt)) : { status: 429, body: { error: 'rate_limited' } }
  return failure
}

/** Every model has used its allowance for the day: when AI is available again. */
const dailyLimit = (resetAt: number): ChatResult => ({ status: 429, body: { error: 'daily_limit', resetAt } })

/** The Gemini models in turn; the reply of the first that answers, or the reason the last failure gave. */
async function askGemini(request: ChatRequest, apiKey: string): Promise<ChatResult> {
  const ai = new GoogleGenAI({ apiKey })
  let failure: ChatResult = { status: 502, body: { error: 'upstream_failed' } }
  // When each model's daily allowance comes back, while every model that failed did so for that reason.
  const dailyResets: number[] = []
  let onlyDaily = true
  for (const model of MODELS) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: request.contents,
        config: {
          systemInstruction: request.systemInstruction,
          abortSignal: AbortSignal.timeout(MODEL_TIMEOUT_MS),
          ...(request.functionDeclarations.length ? { tools: [{ functionDeclarations: request.functionDeclarations }] } : {}),
          // Structured replies don't need the model to think at length first: that only makes the researcher wait.
          ...(request.json ? { responseMimeType: 'application/json', thinkingConfig: { thinkingBudget: 0 } } : {}),
        },
      })
      return {
        status: 200,
        body: { content: response.candidates?.[0]?.content ?? null, text: response.text ?? '', functionCalls: response.functionCalls ?? [] },
      }
    } catch (err) {
      const upstream = typeof (err as { status?: unknown }).status === 'number' ? (err as { status: number }).status : 0
      // Log the failure for the server logs, but only ever tell the browser a coarse reason (never the key or Google's raw error).
      console.error(`Gemini request failed (${model}):`, err instanceof Error ? err.message : err)
      if (upstream === 400 || upstream === 401 || upstream === 403) return { status: 502, body: { error: 'key_rejected' } }
      // A timeout, an overloaded model (500/503), a rate limit or a model that is gone: try the next model.
      if (upstream === 404) failure = { status: 502, body: { error: 'model_unavailable' } }
      else if (upstream === 429) {
        const reset = geminiDailyReset(err instanceof Error ? err.message : '')
        if (reset) dailyResets.push(reset)
        else onlyDaily = false
        failure = { status: 429, body: { error: 'rate_limited' } }
      }
      else if (upstream === 500 || upstream === 503 || (err as { name?: string }).name === 'TimeoutError' || (err as { name?: string }).name === 'AbortError') failure = { status: 503, body: { error: 'busy' } }
      else return { status: 502, body: { error: 'upstream_failed' } }
    }
  }
  return onlyDaily && dailyResets.length === MODELS.length ? dailyLimit(Math.min(...dailyResets)) : failure
}

function send(res: ServerResponse, { status, body }: ChatResult) {
  res.statusCode = status
  res.setHeader('content-type', 'application/json')
  res.setHeader('cache-control', 'no-store')
  res.end(JSON.stringify(body))
}

/** Vercel entry point: POST /api/chat. */
export default async function handler(req: IncomingMessage & { body?: unknown }, res: ServerResponse) {
  if (req.method !== 'POST') return send(res, { status: 405, body: { error: 'method_not_allowed' } })
  // Only the app itself may use the key: refuse requests that come from another site.
  const origin = req.headers.origin
  if (origin && new URL(origin).host !== req.headers.host) return send(res, { status: 403, body: { error: 'forbidden' } })
  return send(res, await handleChat(req.body, process.env.GEMINI_API_KEY, fallbacksFromEnv(process.env), braintrustFromEnv(process.env)))
}
