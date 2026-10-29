/// <reference types="node" />
import type { FallbackConfig } from './openrouter.js'

/**
 * The models Braintrust's guided-setup prompts specify, asked first (before Gemini and the free fallbacks) over the OpenAI-style chat API that Braintrust's AI
 * proxy speaks (https://www.braintrust.dev/docs/guides/proxy). Zolin, 2026-10-29: use Braintrust's models, mainly to control cost. The prompts stay in the code and
 * `api/chat.ts` stays the entry point; only the model that answers changes. Every call is logged in Braintrust by the proxy.
 *
 * Two classes of model, as in Braintrust's stages: understanding and routing (`light`: Stages 0 to 2) and writing or judging what respondents read (`writing`: Stages 3A to 4).
 * There is no default model id (they change): the provider is on only when BRAINTRUST_API_KEY and both models are set.
 * Variables: BRAINTRUST_API_KEY, BRAINTRUST_MODEL_LIGHT, BRAINTRUST_MODEL_WRITING; optional BRAINTRUST_BASE_URL (default the proxy), BRAINTRUST_REASONING_LIGHT and
 * BRAINTRUST_REASONING_WRITING (the OpenAI `reasoning_effort`: none, low, medium or high; left out when not set).
 * Unlike the OpenRouter fallback, these models are not free: they are called only because someone set them up.
 */

export type Tier = 'light' | 'writing'

export interface BraintrustConfig {
  apiKey: string
  baseUrl: string
  models: Record<Tier, string>
  reasoning: Partial<Record<Tier, string>>
}

const PROXY_URL = 'https://api.braintrust.dev/v1/proxy'
const EFFORTS = ['none', 'low', 'medium', 'high']

export function braintrustFromEnv(env: Record<string, string | undefined>): BraintrustConfig | undefined {
  const apiKey = env.BRAINTRUST_API_KEY?.trim()
  const light = env.BRAINTRUST_MODEL_LIGHT?.trim()
  const writing = env.BRAINTRUST_MODEL_WRITING?.trim()
  if (!apiKey || !light || !writing) return undefined
  const effort = (v: string | undefined) => (v && EFFORTS.includes(v.trim()) ? v.trim() : undefined)
  return {
    apiKey,
    baseUrl: (env.BRAINTRUST_BASE_URL?.trim() || PROXY_URL).replace(/\/+$/, ''),
    models: { light, writing },
    reasoning: { light: effort(env.BRAINTRUST_REASONING_LIGHT), writing: effort(env.BRAINTRUST_REASONING_WRITING) },
  }
}

/** The provider for one request, with the model of its class. */
export const braintrustFor = (config: BraintrustConfig, tier: Tier): FallbackConfig => ({
  apiKey: config.apiKey,
  baseUrl: config.baseUrl,
  models: [config.models[tier]],
  name: 'braintrust',
  ...(config.reasoning[tier] ? { reasoningEffort: config.reasoning[tier] } : {}),
})
