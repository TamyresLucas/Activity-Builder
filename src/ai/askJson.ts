import type { Content } from '@google/genai'
import { aiError, noteAiResult } from './availability'
import { feedbackHints } from './feedback'

/** Which class of model the server uses when Braintrust's models are set up: understanding and routing (light), or writing and judging what respondents read (writing). */
export type Tier = 'light' | 'writing'

/** Posts a conversation to the server function and parses its JSON reply. Throws when the service or the JSON fails. */
/** `learn` adds what the researcher has confirmed and rejected among the AI's earlier inferences, for calls that infer things. */
/** The prompt as it is managed in Braintrust: its slug (see promptRegistry.ts) and the values the code fills in. The text sent along is the one in the code, used when Braintrust has no such prompt. */
export interface Managed {
  slug: string
  vars?: Record<string, unknown>
}

export async function askJson<T>(systemInstruction: string, contents: Content[], learn = false, tier: Tier = 'light', managed?: Managed | null): Promise<T> {
  try {
    const response = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ contents, systemInstruction: learn ? `${systemInstruction}${feedbackHints()}` : systemInstruction, functionDeclarations: [], json: true, tier, ...(managed ? { prompt: { slug: managed.slug, vars: managed.vars ?? {}, suffix: learn ? feedbackHints() : '' } } : {}) }),
    })
    const reply = (await response.json().catch(() => ({}))) as { text?: string; error?: string; resetAt?: number }
    if (!response.ok) throw aiError(reply)
    noteAiResult()
    const text = (reply.text ?? '').trim().replace(/^```(?:json)?\s*|\s*```$/g, '')
    return JSON.parse(text) as T
  } catch (err) {
    // A reply that isn't JSON is the model's slip, not the service being down; anything else is the service.
    if (!(err instanceof SyntaxError)) noteAiResult(err instanceof TypeError ? new Error('unreachable') : err)
    throw err
  }
}
