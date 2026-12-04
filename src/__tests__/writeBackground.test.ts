import { afterEach, describe, expect, it, vi } from 'vitest'
import * as ask from '../ai/askJson'
import { backgroundWriteMessage, writeBackground } from '../ai/writeBackground'
import { contentKey } from '../builtContent'
import type { Activity } from '../types'

const study = {
  name: 'Meal kits',
  goal: 'Understand why subscribers stay or switch',
  audienceDescription: 'Meal kit subscribers',
  learningObjectives: [{ id: 'o1', text: 'Find the main reasons to stay' }],
  questions: [{ id: 'q1', kind: 'open-end', text: 'Why did you subscribe?' }],
  attachedFiles: [{ name: 'Brief.pdf', type: 'PDF', text: 'HelloFresh and Blue Apron lead the market.' }],
  options: { language: 'English' },
} as unknown as Activity

afterEach(() => vi.restoreAllMocks())

describe('writeBackground', () => {
  it('sends the study and the attached documents', () => {
    const m = backgroundWriteMessage(study)
    expect(m).toContain('Research goal: Understand why subscribers stay or switch')
    expect(m).toContain('1. Why did you subscribe?')
    expect(m).toContain('HelloFresh and Blue Apron')
  })
  it('returns what the model wrote', async () => {
    const text = 'Decision: whether to invest in recipe variety or price cuts to keep subscribers (assumed, confirm). Listen for the moment they nearly cancelled.'
    vi.spyOn(ask, 'askJson').mockResolvedValue({ text })
    expect(await writeBackground(study)).toBe(text)
  })
  it('returns nothing when no model answers or the text is too short, so the rules text stays', async () => {
    vi.spyOn(ask, 'askJson').mockRejectedValueOnce(new Error('down')).mockResolvedValueOnce({ text: 'Short.' })
    expect(await writeBackground(study)).toBe('')
    expect(await writeBackground(study)).toBe('')
  })
})

describe('contentKey', () => {
  it('ignores a background context still tagged Inferred, and counts the researcher’s own', () => {
    const base = { ...study, questions: [], welcome: '', goodbye: '', inferred: ['background'] } as unknown as Activity
    expect(contentKey({ ...base, backgroundContext: 'a' })).toBe(contentKey({ ...base, backgroundContext: 'b' }))
    expect(contentKey({ ...base, inferred: undefined, backgroundContext: 'a' })).not.toBe(contentKey({ ...base, inferred: undefined, backgroundContext: 'b' }))
  })
})
