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
  const key = `${config.apiUrl}|${config.project}|${slug}`
  const hit = cache.get(key)
  if (hit && Date.now() - hit.at < TTL_MS) return hit.value
  let value: ManagedPrompt | null = null
  try {
    const response = await fetchImpl(`${config.apiUrl}/v1/prompt?project_name=${encodeURIComponent(config.project)}&slug=${encodeURIComponent(slug)}&limit=1`, {
      headers: { authorization: `Bearer ${config.apiKey}` },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
    if (response.ok) value = managedFromResponse(await response.json())
    else console.error(`Braintrust prompt ${slug}: HTTP ${response.status}`)
  } catch (err) {
    console.error(`Braintrust prompt ${slug}:`, err instanceof Error ? err.name : 'error')
  }
  cache.set(key, { at: Date.now(), value })
  return value
}
