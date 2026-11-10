/// <reference types="node" />
import type { BraintrustConfig } from './braintrust.js'

/** A prompt as saved in Braintrust: its text (Mustache), and the model and settings saved with it. */
export interface ManagedPrompt {
  template: string
  model?: string
  temperature?: number
  reasoningEffort?: string
  /** The model (and its reasoning effort) for a call that writes plan content, set in the prompt's metadata as `writing_model` and `writing_effort`: a prompt can run on a cheaper model by default (decided 2026-11-04). */
  writingModel?: string
  writingEffort?: string
}

const TTL_MS = 60_000
const TIMEOUT_MS = 4_000
const cache = new Map<string, { at: number; value: ManagedPrompt | null }>()

/** Clears what was read, so the next request reads Braintrust again (for tests). */
export const clearManagedPrompts = () => cache.clear()

const textOf = (content: unknown): string =>
  typeof content === 'string' ? content : Array.isArray(content) ? content.map((p) => (typeof p === 'string' ? p : typeof (p as { text?: unknown })?.text === 'string' ? (p as { text: string }).text : '')).join('') : ''

/** Reads the saved prompt's system text and settings from a Braintrust API answer: `{ objects: [{ prompt_data }] }`. */
export function managedFromResponse(json: unknown): ManagedPrompt | null {
  const object = (json as { objects?: { metadata?: Record<string, unknown> | null }[] })?.objects?.[0]
  const prompt = (json as { objects?: { prompt_data?: { prompt?: { messages?: { role?: string; content?: unknown }[]; content?: unknown }; options?: { model?: unknown; params?: Record<string, unknown> } } }[] })?.objects?.[0]?.prompt_data
  if (!prompt?.prompt) return null
  const system = prompt.prompt.messages?.find((m) => m.role === 'system')
  const template = textOf(system ? system.content : prompt.prompt.content)
  if (!template.trim()) return null
  const params = prompt.options?.params ?? {}
  const meta = object?.metadata ?? {}
  const text = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : undefined)
  return {
    template,
    ...(text(meta.writing_model) ? { writingModel: text(meta.writing_model) } : {}),
    ...(text(meta.writing_model) && text(meta.writing_effort) ? { writingEffort: text(meta.writing_effort) } : {}),
    ...(typeof prompt.options?.model === 'string' && prompt.options.model ? { model: prompt.options.model } : {}),
    ...(typeof params.temperature === 'number' ? { temperature: params.temperature } : {}),
    ...(typeof params.reasoning_effort === 'string' ? { reasoningEffort: params.reasoning_effort } : {}),
  }
}

/**
 * The latest saved version of the prompt with this slug, kept for a minute so a busy chat does not read Braintrust on every request. Null when there is none or Braintrust
 * cannot be reached (the caller then uses the text in the code); a failure is remembered for the same minute.
 */
export async function fetchManagedPrompt(config: BraintrustConfig, slug: string, fetchImpl: typeof fetch = fetch): Promise<ManagedPrompt | null> {
  return (await lookupManagedPrompt(config, slug, fetchImpl)).value
}

const RETRIES = 2
const RETRY_MS = 250

/**
 * The prompt saved in Braintrust, and whether Braintrust could be reached at all. Braintrust sometimes answers 502 for a moment (seen 2026-11-10): a server error or a network failure is tried
 * twice more, then the last copy that was read is used, and the failure is not remembered as "no such prompt" (that made every call to the prompt fail for a minute, reported as "not set up").
 */
export async function lookupManagedPrompt(config: BraintrustConfig, slug: string, fetchImpl: typeof fetch = fetch): Promise<{ value: ManagedPrompt | null; reachable: boolean }> {
  const key = `${config.apiUrl}|${config.project}|${slug}`
  const hit = cache.get(key)
  if (hit && Date.now() - hit.at < TTL_MS) return { value: hit.value, reachable: true }
  for (let attempt = 0; attempt <= RETRIES; attempt++) {
    try {
      const response = await fetchImpl(`${config.apiUrl}/v1/prompt?project_name=${encodeURIComponent(config.project)}&slug=${encodeURIComponent(slug)}&limit=1`, {
        headers: { authorization: `Bearer ${config.apiKey}` },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      })
      if (response.ok) {
        const value = managedFromResponse(await response.json())
        cache.set(key, { at: Date.now(), value })
        return { value, reachable: true }
      }
      console.error(`Braintrust prompt ${slug}: HTTP ${response.status}`)
      // A request Braintrust refuses (not a server error or a rate limit) will not get better by asking again: no prompt, as before.
      if (response.status < 500 && response.status !== 429) {
        cache.set(key, { at: Date.now(), value: null })
        return { value: null, reachable: true }
      }
    } catch (err) {
      console.error(`Braintrust prompt ${slug}:`, err instanceof Error ? err.name : 'error')
    }
    if (attempt < RETRIES) await new Promise((resolve) => setTimeout(resolve, RETRY_MS * (attempt + 1)))
  }
  return { value: hit?.value ?? null, reachable: false }
}
