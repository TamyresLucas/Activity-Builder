/// <reference types="node" />
import type { FallbackConfig } from './openrouter.js'
import type { ManagedPrompt } from './prompts.js'

/**
 * Braintrust: where the prompts are managed (Zolin and the team, 2026-10-29: the prompts and their models are managed in Braintrust from now on). The server reads the
 * saved prompt by slug (`server/prompts.ts`), renders it with the values the code gives, and asks the model saved with it over Braintrust's AI proxy, which speaks the
 * OpenAI-style chat API and logs every call. `api/chat.ts` stays the entry point; when Braintrust has no such prompt or cannot be reached, the text in the code is used.
 *
 * There is no default model id (they change): a prompt saved without a model, and any call with no saved prompt, uses the model of its class when one is set.
 * Two classes, as in Braintrust's stages: understanding and routing (`light`) and writing or judging what respondents read (`writing`).
 * Variables: BRAINTRUST_API_KEY (the provider is on only when it is set); optional BRAINTRUST_PROJECT_NAME (default the guided setup project), BRAINTRUST_API_URL,
 * BRAINTRUST_BASE_URL (the proxy), BRAINTRUST_LOGS (off: no call is logged), BRAINTRUST_MODEL_LIGHT, BRAINTRUST_MODEL_WRITING, and BRAINTRUST_REASONING_LIGHT / _WRITING (the OpenAI `reasoning_effort`: none,
 * low, medium or high). Unlike the OpenRouter fallback, these models are not free: they are called only because someone set them up.
 */

export type Tier = 'light' | 'writing'

export interface BraintrustConfig {
  apiKey: string
  /** The REST API, to read the saved prompts. */
  apiUrl: string
  /** The AI proxy, to ask the models. */
  baseUrl: string
  project: string
  models: Partial<Record<Tier, string>>
  reasoning: Partial<Record<Tier, string>>
  /** Whether every AI call is logged in the project (`server/braintrustLog.ts`). On unless BRAINTRUST_LOGS=off. */
  log?: boolean
}

export const DEFAULT_PROJECT = 'AI Guided Setup - AI Interviews'
const API_URL = 'https://api.braintrust.dev'
const PROXY_URL = 'https://api.braintrust.dev/v1/proxy'
const EFFORTS = ['none', 'low', 'medium', 'high']

export function braintrustFromEnv(env: Record<string, string | undefined>): BraintrustConfig | undefined {
  const apiKey = env.BRAINTRUST_API_KEY?.trim()
  if (!apiKey) return undefined
  const effort = (v: string | undefined) => (v && EFFORTS.includes(v.trim()) ? v.trim() : undefined)
  const model = (v: string | undefined) => v?.trim() || undefined
  return {
    apiKey,
    apiUrl: (env.BRAINTRUST_API_URL?.trim() || API_URL).replace(/\/+$/, ''),
    baseUrl: (env.BRAINTRUST_BASE_URL?.trim() || PROXY_URL).replace(/\/+$/, ''),
    project: env.BRAINTRUST_PROJECT_NAME?.trim() || DEFAULT_PROJECT,
    models: { light: model(env.BRAINTRUST_MODEL_LIGHT), writing: model(env.BRAINTRUST_MODEL_WRITING) },
    reasoning: { light: effort(env.BRAINTRUST_REASONING_LIGHT), writing: effort(env.BRAINTRUST_REASONING_WRITING) },
    log: env.BRAINTRUST_LOGS?.trim().toLowerCase() !== 'off',
  }
}

/**
 * The provider for one request: the model saved with the prompt, else the model of its class; none when there is neither. A call that writes plan content (`writes`) uses the model saved in the
 * prompt's metadata for that (`writing_model`, with its `writing_effort`) when there is one, so a prompt can answer on a cheaper model by default and on the stronger one only where it writes.
 */
export function braintrustFor(config: BraintrustConfig, tier: Tier, managed?: ManagedPrompt | null, writes = false): FallbackConfig | undefined {
  const writing = writes && managed?.writingModel ? managed.writingModel : undefined
  const model = writing || managed?.model || config.models[tier]
  if (!model) return undefined
  // The writing model brings its own effort: the default model's effort is not carried over to it.
  const reasoningEffort = (writing ? managed?.writingEffort : managed?.reasoningEffort) || config.reasoning[tier]
  return {
    apiKey: config.apiKey,
    baseUrl: config.baseUrl,
    models: [model],
    name: 'braintrust',
    ...(reasoningEffort ? { reasoningEffort } : {}),
    ...(managed?.temperature !== undefined ? { temperature: managed.temperature } : {}),
  }
}
