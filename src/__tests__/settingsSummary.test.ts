import { describe, expect, it } from 'vitest'
import type { Proposal } from '../ai/intake'
import { settingsSummary } from '../intake/settingsSummary'

const proposal = (settings: Proposal['settings'] = {}): Proposal => ({
  name: 'Why people cancel',
  goal: 'Understand why subscribers cancel.',
  audience: 'US adults.',
  objectives: ['Understand what triggers cancellation.', 'Identify what would bring them back.'],
  questions: [],
  settings,
  intro: '',
  outro: '',
  clarifications: [],
})

describe('the one message that lists how the study would be set up', () => {
  it('names the most relevant research method, the language and the recording', () => {
    const s = settingsSummary('ai-interview', proposal(), 'as-written', ['concept-testing', 'churn-exit-interviews'])!
    expect(s.researchType).toBe('concept-testing')
    expect(s.lines[0]).toBe('Research method: Concept Testing')
    expect(s.lines[1]).toBe('Translate from: English')
    expect(s.said).toBe(s.lines.join(', '))
  })
  it('uses the language the researcher stated', () => {
    const s = settingsSummary('ai-interview', proposal({ language: { value: 'es-ES', stated: true } }), 'as-written', ['concept-testing'])!
    expect(s.language).toBe('es-ES')
    expect(s.lines).toContain('Translate from: Spanish')
  })
  it('leaves out the recording: every built-in research method sets it itself, so it is never asked', () => {
    const s = settingsSummary('ai-interview', proposal({ recordVideo: { value: false, stated: true } }), 'as-written', ['concept-testing'])!
    expect(s.recordVideo).toBeUndefined()
    expect(s.lines.some((l) => l.startsWith('Video'))).toBe(false)
  })
  it('leaves out the recording when it is not asked in this data collection mode', () => {
    const s = settingsSummary('self-paced', proposal(), 'as-written', ['concept-testing'])
    expect(s?.recordVideo).toBeUndefined()
    expect(s?.lines.some((l) => l.startsWith('Video'))).toBeFalsy()
  })
  it('offers nothing in Auto (the method is not asked), without a proposal, or when no built-in method fits', () => {
    expect(settingsSummary('ai-interview', proposal(), 'review', ['concept-testing'])).toBeNull()
    expect(settingsSummary('ai-interview', null, 'as-written', ['concept-testing'])).toBeNull()
    expect(settingsSummary('ai-interview', proposal(), 'as-written', [])).toBeNull()
  })
})
