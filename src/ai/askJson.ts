import type { Content } from '@google/genai'
import { noteAiResult } from './availability'
import { feedbackHints } from './feedback'

/** Posts a conversation to the server function and parses its JSON reply. Throws when the service or the JSON fails. */
/** `learn` adds what the researcher has confirmed and rejected among the AI's earlier inferences, for calls that infer things. */
export async function askJson<T>(systemInstruction: string, contents: Content[], learn = false): Promise<T> {
  try {
    const response = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ contents, systemInstruction: learn ? `${systemInstruction}${feedbackHints()}` : systemInstruction, functionDeclarations: [], json: true }),
    })
    const reply = (await response.json().catch(() => ({}))) as { text?: string; error?: string }
    if (!response.ok) throw new Error(reply.error ?? 'upstream_failed')
    noteAiResult()
    const text = (reply.text ?? '').trim().replace(/^```(?:json)?\s*|\s*```$/g, '')
    return JSON.parse(text) as T
  } catch (err) {
    // A reply that isn't JSON is the model's slip, not the service being down; anything else is the service.
    if (!(err instanceof SyntaxError)) noteAiResult(err instanceof TypeError ? new Error('unreachable') : err)
    throw err
  }
}
