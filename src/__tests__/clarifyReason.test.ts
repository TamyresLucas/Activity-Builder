import { describe, expect, it, vi } from 'vitest'
vi.mock('../ai/askJson', () => ({ askJson: vi.fn() }))
import { askJson } from '../ai/askJson'
import { clarifyIntake } from '../ai/intake'
import { advanceIntake, type IntakeAi } from '../intake/flow'

// The assistant says why it asks the focus question (Tamy, 2026-11-06), in the message before it.
const REASON = 'After analyzing your document, I noticed a mix of system, management and policy topics, so I could not clearly identify the focus of your study.'

describe('the reason intake-clarify gives for its question', () => {
  it('is read from the model answer, trimmed, and left out when empty', async () => {
    vi.mocked(askJson).mockResolvedValueOnce({ enough: false, question: 'Which area should the interview focus on?', reason: `  ${REASON} `, choices: [] } as never)
    expect((await clarifyIntake('x', 0)).reason).toBe(REASON)
    vi.mocked(askJson).mockResolvedValueOnce({ enough: false, question: 'Which area?', reason: '  ' } as never)
    expect('reason' in (await clarifyIntake('x', 0))).toBe(false)
  })

  it('opens the first clarifying message, before "Before I draft your study plan…"', async () => {
    const ai: IntakeAi = {
      fromDocument: vi.fn(),
      options: vi.fn(),
      full: vi.fn(),
      clarify: vi.fn(async () => ({ enough: false, question: 'Which area should the interview focus on?', reason: REASON })),
    } as unknown as IntakeAi
    const { pending } = await advanceIntake({ text: 'help me figure out my study', previous: null, pending: null, mode: 'as-written', source: 'x' } as never, ai)
    expect(pending?.intro).toBe(`${REASON} Before I draft your study plan, I need a bit more context to get started.`)
  })
})
