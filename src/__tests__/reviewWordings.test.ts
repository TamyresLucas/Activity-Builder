import { describe, expect, it } from 'vitest'
import { blankQuestion, seedActivity } from '../data/seed'
import { builtInIssues, withWordings } from '../ai/useGeminiChat'
import type { Activity } from '../types'

const study = (texts: string[]): Activity => ({ ...seedActivity(), questions: texts.map((text) => ({ ...blankQuestion('open-end'), text })) })

// A review note that asks for new wording carries it, so the step shows it against the current text (Tamy, 2026-12-01).
describe('the review writes the new wording of a rewording note', () => {
  it('takes the AI note’s replacement in place, with no AI', async () => {
    const a = study(['If you answered yes to the last question, tell us why.'])
    let asked = 0
    const [out] = await withWordings(a, [{ number: 1, quote: 'If you answered yes to the last question', replacement: 'Thinking about your answer to the last question' } as { number: number; quote: string; replacement: string; suggestion?: string }], async () => (asked++, null))
    expect(out.suggestion).toBe('Thinking about your answer to the last question, tell us why.')
    expect(asked).toBe(0)
  })

  it('asks for the wording of a built-in note that asks to reword (ERR-14)', async () => {
    const a = study(['Do you ever think about cancelling? You mentioned it earlier.'])
    const issues = builtInIssues(a, [])
    expect(issues[0].reword?.rule).toBe('ERR-14')
    const [out] = await withWordings(a, issues, async (_a, [f]) => ({ kind: 'question-text', questionId: f.target, value: 'Have you ever thought about cancelling? Tell me about that time.' }))
    expect(out.suggestion).toBe('Have you ever thought about cancelling? Tell me about that time.')
  })

  it('leaves the note without wording when none can be written', async () => {
    const a = study(['Do you ever think about cancelling? You mentioned it earlier.'])
    const [out] = await withWordings(a, builtInIssues(a, []), async () => {
      throw new Error('busy')
    })
    expect(out.suggestion).toBeUndefined()
  })
})
