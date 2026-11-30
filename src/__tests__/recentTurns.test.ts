import { describe, expect, it } from 'vitest'
import type { Content } from '@google/genai'
import { MAX_SENT_PARTS, recentTurns } from '../ai/recentTurns'
import { runIntakeAgent, type AskAgent } from '../ai/intakeAgent'

// One chat turn as the New study chat keeps it: the researcher's message, a tool call, its result, the reply.
const turn = (n: number): Content[] => [
  { role: 'user', parts: [{ text: `The plan now: …\n\nThe researcher says:\nmessage ${n}` }] },
  { role: 'model', parts: [{ functionCall: { name: 'update_plan', args: { reply: `reply ${n}` } } }] },
  { role: 'user', parts: [{ functionResponse: { name: 'update_plan', response: { ok: true } } }] },
  { role: 'model', parts: [{ text: `reply ${n}` }] },
]

describe('a long chat still reaches the model (Tamy, 2026-11-30: "I am only getting The AI didn\'t answer")', () => {
  it('sends only the recent turns, starting at a researcher message', () => {
    const history = Array.from({ length: 40 }, (_, i) => turn(i)).flat()
    expect(history.length).toBeGreaterThan(100)
    const sent = recentTurns(history)
    expect(sent.length).toBeLessThanOrEqual(MAX_SENT_PARTS)
    expect(sent[0].role).toBe('user')
    expect(sent[0].parts?.[0].text).toMatch(/message \d+/)
    expect(sent.at(-1)).toBe(history.at(-1))
  })

  it('sends a short chat whole', () => {
    const history = [turn(1), turn(2)].flat()
    expect(recentTurns(history)).toBe(history)
  })

  it('keeps every turn of a long New study chat under the server limit of 100 parts', async () => {
    const history: Content[] = Array.from({ length: 40 }, (_, i) => turn(i)).flat()
    let sentParts = 0
    const ask: AskAgent = async (contents) => {
      sentParts = contents.length
      return { content: { role: 'model', parts: [{ text: 'I’ll keep that in mind.' }] }, text: 'I’ll keep that in mind.', functionCalls: [] }
    }
    await runIntakeAgent({ text: 'One more thing: the brand is FitLife.', previous: null, pending: null, mode: 'as-written', source: 'x', planShown: true }, history, ask)
    expect(sentParts).toBeGreaterThan(0)
    expect(sentParts).toBeLessThanOrEqual(100)
  })
})
