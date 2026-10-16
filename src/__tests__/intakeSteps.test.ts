import { describe, expect, it } from 'vitest'
import type { Proposal } from '../ai/intake'
import { settingsSteps } from '../intake/steps'

const proposal = (settings: Proposal['settings'] = {}): Proposal => ({ name: 'n', goal: 'g', audience: 'a', questions: [], settings, intro: '', outro: '', clarifications: [] })

describe('settingsSteps', () => {
  it('asks the language, and the video for an AI interview only', () => {
    expect(settingsSteps('ai-interview', proposal(), 'review')).toEqual(['language', 'video'])
    expect(settingsSteps('self-paced', proposal(), 'review')).toEqual(['language'])
  })

  it('skips the language when it was read from the researcher’s own text', () => {
    const known = proposal({ language: { value: 'es-ES', stated: true } })
    expect(settingsSteps('ai-interview', known, 'review')).toEqual(['video'])
    expect(settingsSteps('self-paced', known, 'review')).toEqual([])
  })

  it('still asks for a language the AI only guessed', () => {
    expect(settingsSteps('self-paced', proposal({ language: { value: 'es-ES', stated: false } }), 'review')).toEqual(['language'])
  })
})
