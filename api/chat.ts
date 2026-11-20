/// <reference types="node" />
import { randomUUID } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Content, FunctionDeclaration } from '@google/genai'
import { askFallbacks } from '../server/openrouter.js'
import { logCall, type Attempt } from '../server/braintrustLog.js'
import { braintrustFor, braintrustFromEnv, type BraintrustConfig, type Tier } from '../server/braintrust.js'
import { lookupManagedPrompt } from '../server/prompts.js'
import { render } from '../server/template.js'

/**
 * Server-side model call. The browser never sees the key: it posts the conversation here and this function asks the model saved with the prompt in Braintrust (BRAINTRUST_API_KEY, a plain
 * server env var, never a VITE_ one). Gemini, Groq and OpenRouter are not used any more (decided 2026-11-02), so a prompt without a saved model is not answered. Runs as a Vercel function in
 * production and inside the Vite dev server locally (see vite.config.ts).
 */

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
  /** The prompt as managed in Braintrust: its slug and the values to fill in. `systemInstruction` is the text in the code, used when Braintrust has no such prompt. */
  prompt?: { slug: string; vars: Record<string, unknown>; suffix: string }
  /** The call writes plan content (the goal, objectives or questions): it uses the prompt's writing model when one is saved in its metadata (see server/braintrust.ts). */
  writes?: boolean
  /** The models tried for this request, in order (for the log in Braintrust). */
  trace?: Attempt[]
  /** Whether the instructions are the prompt saved in Braintrust (else the text in the code). */
  fromBraintrust?: boolean
  /** The study build this call is part of, so the calls of one build can be read together in Braintrust (Zolin's log review, 2026-11-19). */
  build?: string
}

const MAX_SLUG = 80

function managedRequest(input: unknown): ChatRequest['prompt'] {
  if (typeof input !== 'object' || input === null) return undefined
  const { slug, vars, suffix } = input as Record<string, unknown>
  if (typeof slug !== 'string' || !/^[a-z0-9-]+$/.test(slug) || slug.length > MAX_SLUG) return undefined
  return { slug, vars: typeof vars === 'object' && vars !== null && !Array.isArray(vars) ? (vars as Record<string, unknown>) : {}, suffix: typeof suffix === 'string' ? suffix.slice(0, MAX_INSTRUCTION_CHARS) : '' }
}

function parse(input: unknown): ChatRequest | null {
  if (typeof input !== 'object' || input === null) return null
  const { contents, systemInstruction, functionDeclarations, json, tier, prompt, writes, build } = input as Record<string, unknown>
  if (!Array.isArray(contents) || contents.length === 0 || contents.length > MAX_CONTENTS) return null
  if (typeof systemInstruction !== 'string' || systemInstruction.length > MAX_INSTRUCTION_CHARS) return null
  if (!Array.isArray(functionDeclarations) || functionDeclarations.length > MAX_TOOLS) return null
  if (JSON.stringify(input).length > MAX_BODY_CHARS) return null
  return { contents: contents as Content[], systemInstruction, functionDeclarations: functionDeclarations as FunctionDeclaration[], json: json === true, tier: tier === 'writing' ? 'writing' : 'light', prompt: managedRequest(prompt), ...(writes === true ? { writes: true } : {}), ...(typeof build === 'string' && /^[a-z0-9-]{1,64}$/.test(build) ? { build } : {}) }
}

/**
 * Pure request handler, shared by the Vercel function and the dev server. The model is the one saved with the prompt in Braintrust (or the model of its class, set by BRAINTRUST_MODEL_LIGHT or
 * BRAINTRUST_MODEL_WRITING); when none answers the researcher is told the AI is busy or not set up, and the rules or the small local model stand in where the app has them.
 */
export async function handleChat(input: unknown, braintrust?: BraintrustConfig): Promise<ChatResult> {
  const request = parse(input)
  if (!request || !braintrust?.log) return respond(request, braintrust)
  request.trace = []
  const start = Date.now() / 1000
  const result = await respond(request, braintrust)
  // The event's id goes back with an answer, so the researcher's thumbs up or down on it can be attached to it (api/feedback.ts).
  const id = randomUUID()
  // The log is written before the function answers: the function may be stopped once it has.
  await logCall(braintrust, {
    id,
    slug: request.prompt?.slug,
    tier: request.tier,
    json: request.json,
    promptSource: request.fromBraintrust ? 'braintrust' : 'code',
    system: request.systemInstruction,
    contents: request.contents,
    tools: request.functionDeclarations.map((d) => d.name ?? ''),
    status: result.status,
    body: result.body,
    attempts: request.trace,
    build: request.build,
    start,
    end: Date.now() / 1000,
  })
  return result.status === 200 ? { ...result, body: { ...result.body, logId: id } } : result
}

/** Added to every system prompt while studies are English only. */
export const ENGLISH_ONLY =
  '\n\nLanguage: write everything in English (US), whatever language the researcher or their material uses, even where the instructions above say to use their language. When their material is in another language, write what you produce from it in English.'

async function respond(request: ChatRequest | null, braintrust?: BraintrustConfig): Promise<ChatResult> {
  if (!request) return { status: 400, body: { error: 'bad_request' } }
  if (!braintrust) return { status: 503, body: { error: 'not_configured' } }
  // The prompt is managed in Braintrust: its saved text replaces the one in the code, and its saved model answers.
  const lookup = request.prompt ? await lookupManagedPrompt(braintrust, request.prompt.slug) : { value: null, reachable: true }
  const managed = lookup.value
  if (managed && request.prompt) {
    request.systemInstruction = render(managed.template, request.prompt.vars).trimEnd() + request.prompt.suffix
    request.fromBraintrust = true
  }
  // Studies are in English only for now (Tamy, 2026-11-17): every prompt gets the rule, saved in Braintrust or not, over any line asking for the researcher's language. Translation is the
  // one prompt whose job is another language.
  if (request.prompt?.slug !== 'translation-fallback') request.systemInstruction += ENGLISH_ONLY
  const provider = braintrustFor(braintrust, request.tier, managed, request.writes)
  // A prompt with no model saved in Braintrust (and no model for its class) cannot be answered; when Braintrust could not be reached to read it, that is a passing outage, not a missing setup.
  if (!provider) return { status: 503, body: { error: lookup.reachable ? 'not_configured' : 'busy' } }
  const outcome = await askFallbacks(request, [provider])
  return outcome.answer ?? { status: 503, body: { error: 'busy' } }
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
  return send(res, await handleChat(req.body, braintrustFromEnv(process.env)))
}
