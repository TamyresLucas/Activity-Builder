/// <reference types="node" />
import type { BraintrustConfig } from './braintrust.js'

/**
 * The record of every AI call in Braintrust (user, 2026-10-30: log the full content, in the project that holds the prompts, failed calls too). The server writes one log
 * event per request after it has an answer, whichever model gave it (Braintrust's proxy, Gemini, Groq or OpenRouter), so one mechanism covers all of them and nothing is
 * logged twice. Writing the log never changes the answer: any failure here is swallowed. Off with BRAINTRUST_LOGS=off.
 */

/** One model tried for a request, in order: who, which, whether it answered, why not, and how long it took. */
export interface Attempt {
  provider: string
  model: string
  ok: boolean
  error?: string
  ms: number
  /** What the answering model reported it used, as Braintrust names the metrics (prompt_tokens, completion_tokens, tokens, prompt_cached_tokens, completion_reasoning_tokens). */
  tokens?: Record<string, number>
}

const count = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : undefined)
const only = (o: Record<string, number | undefined>): Record<string, number> | undefined => {
  const kept = Object.fromEntries(Object.entries(o).filter((e): e is [string, number] => e[1] !== undefined))
  return Object.keys(kept).length ? kept : undefined
}

/** The tokens an OpenAI-style answer reports (`usage`): Braintrust's proxy, Groq and OpenRouter. */
export function tokensFromOpenAi(json: unknown): Record<string, number> | undefined {
  const usage = (json as { usage?: Record<string, unknown> })?.usage
  if (!usage) return undefined
  const prompt = count(usage.prompt_tokens)
  const completion = count(usage.completion_tokens)
  return only({
    prompt_tokens: prompt,
    completion_tokens: completion,
    tokens: count(usage.total_tokens) ?? (prompt !== undefined && completion !== undefined ? prompt + completion : undefined),
    prompt_cached_tokens: count((usage.prompt_tokens_details as { cached_tokens?: unknown } | undefined)?.cached_tokens),
    completion_reasoning_tokens: count((usage.completion_tokens_details as { reasoning_tokens?: unknown } | undefined)?.reasoning_tokens),
  })
}

/** The tokens a Gemini answer reports (`usageMetadata`). Thinking tokens are counted in the completion, as the OpenAI-style answers count reasoning. */
export function tokensFromGemini(meta: unknown): Record<string, number> | undefined {
  const m = meta as Record<string, unknown> | undefined
  if (!m) return undefined
  const prompt = count(m.promptTokenCount)
  const thoughts = count(m.thoughtsTokenCount)
  const answer = count(m.candidatesTokenCount)
  const completion = answer !== undefined ? answer + (thoughts ?? 0) : undefined
  return only({
    prompt_tokens: prompt,
    completion_tokens: completion,
    tokens: count(m.totalTokenCount) ?? (prompt !== undefined && completion !== undefined ? prompt + completion : undefined),
    prompt_cached_tokens: count(m.cachedContentTokenCount),
    completion_reasoning_tokens: thoughts,
  })
}

export interface LogEntry {
  /** The Braintrust prompt slug the call was made for (none for a call with no managed prompt). */
  slug?: string
  tier: string
  json: boolean
  /** Whether the text sent came from the prompt saved in Braintrust or from the code. */
  promptSource: 'braintrust' | 'code'
  /** The text the model was given as its instructions. */
  system: string
  /** The conversation sent, as the browser posted it. */
  contents: unknown[]
  tools: string[]
  /** The answer the browser got: status and body. */
  status: number
  body: Record<string, unknown>
  attempts: Attempt[]
  /** Seconds since the epoch. */
  start: number
  end: number
}

const TIMEOUT_MS = 3_000
const ID_TTL_MS = 10 * 60_000
const ids = new Map<string, { at: number; id: string | null }>()

/** Forgets the project ids that were read (for tests). */
export const clearLogProjects = () => ids.clear()

/** A file sent with the conversation is named, not copied: its bytes would only make the log huge. */
export function withoutFiles(contents: unknown[]): unknown[] {
  return contents.map((c) => {
    const parts = (c as { parts?: unknown[] })?.parts
    if (!Array.isArray(parts)) return c
    return {
      ...(c as object),
      parts: parts.map((p) => {
        const file = (p as { inlineData?: { mimeType?: string; data?: string } })?.inlineData
        return file ? { file: `${file.mimeType ?? 'file'}, ${file.data?.length ?? 0} characters (not logged)` } : p
      }),
    }
  })
}

async function projectId(config: BraintrustConfig, fetchImpl: typeof fetch): Promise<string | null> {
  const key = `${config.apiUrl}|${config.project}`
  const hit = ids.get(key)
  if (hit && Date.now() - hit.at < (hit.id ? ID_TTL_MS : 60_000)) return hit.id
  let id: string | null = null
  try {
    const response = await fetchImpl(`${config.apiUrl}/v1/project?project_name=${encodeURIComponent(config.project)}&limit=1`, {
      headers: { authorization: `Bearer ${config.apiKey}` },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
    if (response.ok) id = ((await response.json()) as { objects?: { id?: string }[] }).objects?.[0]?.id ?? null
    else console.error(`Braintrust log: project lookup HTTP ${response.status}`)
  } catch (err) {
    console.error('Braintrust log: project lookup', err instanceof Error ? err.name : 'error')
  }
  ids.set(key, { at: Date.now(), id })
  return id
}

/** The log event for one request. */
export function eventFor(entry: LogEntry) {
  const ok = entry.status === 200
  const answered = entry.attempts.find((a) => a.ok)
  const output = ok ? { text: entry.body.text ?? '', functionCalls: entry.body.functionCalls ?? [] } : null
  return {
    input: { system: entry.system, messages: withoutFiles(entry.contents), tools: entry.tools },
    output,
    ...(ok ? {} : { error: String(entry.body.error ?? `HTTP ${entry.status}`) }),
    tags: [entry.slug ?? 'no-prompt', ok ? 'ok' : 'failed'],
    metadata: {
      slug: entry.slug ?? null,
      tier: entry.tier,
      json: entry.json,
      prompt_source: entry.promptSource,
      status: entry.status,
      provider: answered?.provider ?? (typeof entry.body.provider === 'string' ? entry.body.provider : null),
      model: answered?.model ?? (typeof entry.body.model === 'string' ? entry.body.model : null),
      fell_back: entry.attempts.some((a) => !a.ok),
      attempts: entry.attempts,
    },
    metrics: { start: entry.start, end: entry.end, ...(answered?.tokens ?? {}) },
  }
}

/** Writes the log event; resolves whatever happens (a log that cannot be written is only noted in the server log). */
export async function logCall(config: BraintrustConfig, entry: LogEntry, fetchImpl: typeof fetch = fetch): Promise<void> {
  try {
    const id = await projectId(config, fetchImpl)
    if (!id) return
    const response = await fetchImpl(`${config.apiUrl}/v1/project_logs/${id}/insert`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${config.apiKey}` },
      body: JSON.stringify({ events: [eventFor(entry)] }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
    if (!response.ok) console.error(`Braintrust log: insert HTTP ${response.status}`)
  } catch (err) {
    console.error('Braintrust log:', err instanceof Error ? err.name : 'error')
  }
}
