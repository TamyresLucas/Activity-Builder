import type { Content } from '@google/genai'

/** Posts a conversation to the server function and parses its JSON reply. Throws when the service or the JSON fails. */
export async function askJson<T>(systemInstruction: string, contents: Content[]): Promise<T> {
  const response = await fetch('/api/chat', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ contents, systemInstruction, functionDeclarations: [], json: true }),
  })
  const reply = (await response.json().catch(() => ({}))) as { text?: string; error?: string }
  if (!response.ok) throw new Error(reply.error ?? 'upstream_failed')
  const text = (reply.text ?? '').trim().replace(/^```(?:json)?\s*|\s*```$/g, '')
  return JSON.parse(text) as T
}
