/// <reference types="node" />
import type { IncomingMessage, ServerResponse } from 'node:http'
import { GoogleGenAI, type Content, type FunctionDeclaration } from '@google/genai'

/**
 * Server-side Gemini call. The browser never sees the API key: it posts the conversation here and this function adds the
 * key (GEMINI_API_KEY, a plain server env var, never a VITE_ one) before talking to Google. Runs as a Vercel function in
 * production and inside the Vite dev server locally (see vite.config.ts).
 */

const MODEL = 'gemini-3.8-flash'
const MAX_BODY_CHARS = 200_000
const MAX_CONTENTS = 100
const MAX_TOOLS = 20
const MAX_INSTRUCTION_CHARS = 20_000
/** Google answers 500/503 "high demand" in short spikes: try again a couple of times before giving up. */
const RETRY_DELAYS_MS = [500, 1500]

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
}

function parse(input: unknown): ChatRequest | null {
  if (typeof input !== 'object' || input === null) return null
  const { contents, systemInstruction, functionDeclarations, json } = input as Record<string, unknown>
  if (!Array.isArray(contents) || contents.length === 0 || contents.length > MAX_CONTENTS) return null
  if (typeof systemInstruction !== 'string' || systemInstruction.length > MAX_INSTRUCTION_CHARS) return null
  if (!Array.isArray(functionDeclarations) || functionDeclarations.length > MAX_TOOLS) return null
  if (JSON.stringify(input).length > MAX_BODY_CHARS) return null
  return { contents: contents as Content[], systemInstruction, functionDeclarations: functionDeclarations as FunctionDeclaration[], json: json === true }
}

/** Pure request handler, shared by the Vercel function and the dev server. */
export async function handleChat(input: unknown, apiKey: string | undefined): Promise<ChatResult> {
  if (!apiKey) return { status: 503, body: { error: 'not_configured' } }
  const request = parse(input)
  if (!request) return { status: 400, body: { error: 'bad_request' } }
  const ai = new GoogleGenAI({ apiKey })
  for (let attempt = 0; ; attempt++) {
    try {
      const response = await ai.models.generateContent({
        model: MODEL,
        contents: request.contents,
        config: {
          systemInstruction: request.systemInstruction,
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
      const temporary = upstream === 500 || upstream === 503
      if (temporary && attempt < RETRY_DELAYS_MS.length) {
        await new Promise((resolve) => setTimeout(resolve, RETRY_DELAYS_MS[attempt]))
        continue
      }
      // Log the failure for the server logs, but only ever tell the browser a coarse reason (never the key or Google's raw error).
      console.error('Gemini request failed:', err instanceof Error ? err.message : err)
      if (upstream === 400 || upstream === 401 || upstream === 403) return { status: 502, body: { error: 'key_rejected' } }
      if (upstream === 404) return { status: 502, body: { error: 'model_unavailable' } }
      if (upstream === 429) return { status: 429, body: { error: 'rate_limited' } }
      if (temporary) return { status: 503, body: { error: 'busy' } }
      return { status: 502, body: { error: 'upstream_failed' } }
    }
  }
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
  return send(res, await handleChat(req.body, process.env.GEMINI_API_KEY))
}
