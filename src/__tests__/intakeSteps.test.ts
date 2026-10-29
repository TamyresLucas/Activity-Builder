import { describe, expect, it } from 'vitest'
import type { Proposal } from '../ai/intake'
import { settingsSteps } from '../intake/steps'

const proposal = (settings: Proposal['settings'] = {}): Proposal => ({ name: 'n', goal: 'g', audience: 'a', questions: [], settings, intro: '', outro: '', clarifications: [] })

describe('settingsSteps', () => {
  it('asks the research method first (every method), then the language, and the video for an AI-led interview only', () => {
    expect(settingsSteps('ai-interview', proposal())).toEqual(['researchType', 'language', 'video'])
    expect(settingsSteps('self-paced', proposal())).toEqual(['researchType', 'language'])
    expect(settingsSteps('live-interview', proposal())).toEqual(['researchType', 'language'])
  })

  it('skips the language when it was read from the researcher’s own text', () => {
    const known = proposal({ language: { value: 'es-ES', stated: true } })
    expect(settingsSteps('ai-interview', known)).toEqual(['researchType', 'video'])
    expect(settingsSteps('self-paced', known)).toEqual(['researchType'])
  })

  it('still asks for a language the AI only guessed', () => {
    expect(settingsSteps('self-paced', proposal({ language: { value: 'es-ES', stated: false } }))).toEqual(['researchType', 'language'])
  })

  it('asks nothing in Auto mode: the project’s settings fill in what was not said', () => {
    expect(settingsSteps('ai-interview', proposal(), 'review')).toEqual([])
    expect(settingsSteps('self-paced', proposal({ language: { value: 'es-ES', stated: false } }), 'review')).toEqual([])
  })
})
