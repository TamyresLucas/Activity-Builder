import { describe, expect, it, beforeAll, afterAll } from 'vitest'
import type { Proposal } from '../ai/intake'
import { settingsSteps } from '../intake/steps'
import { enableAllFeatures, restoreFeatures } from '../features'

// These tests cover the parts switched off in the prototype (2026-11-13): they run with them on, so the behaviour is kept for when they come back.
beforeAll(enableAllFeatures)
afterAll(restoreFeatures)

const proposal = (settings: Proposal['settings'] = {}, over: Partial<Proposal> = {}): Proposal => ({ name: 'n', goal: 'g', audience: 'a', questions: [], settings, intro: '', outro: '', clarifications: [], ...over })

describe('settingsSteps', () => {
  it('asks only for the research method (every data collection mode): the language is read from what was written and the recording follows from the method', () => {
    expect(settingsSteps('ai-interview', proposal())).toEqual(['researchType'])
    expect(settingsSteps('self-paced', proposal())).toEqual(['researchType'])
    expect(settingsSteps('live-interview', proposal())).toEqual(['researchType'])
    expect(settingsSteps('ai-interview', proposal({ language: { value: 'es-ES', stated: false } }))).toEqual(['researchType'])
  })

  it('asks which language to translate from only when what was written is in more than one', () => {
    expect(settingsSteps('ai-interview', proposal({}, { languageConflict: true }))).toEqual(['researchType', 'language'])
    expect(settingsSteps('self-paced', proposal({}, { languageConflict: true }))).toEqual(['researchType', 'language'])
  })

  it('does not ask again once the researcher stated the language', () => {
    expect(settingsSteps('ai-interview', proposal({ language: { value: 'es-ES', stated: true } }, { languageConflict: true }))).toEqual(['researchType'])
  })

  it('asks nothing in Auto mode: the project’s settings fill in what was not said', () => {
    expect(settingsSteps('ai-interview', proposal(), 'review')).toEqual([])
    expect(settingsSteps('self-paced', proposal({}, { languageConflict: true }), 'review')).toEqual([])
    // When the AI could not tell which method fits (Not sure), Improve it asks for it, with every method that works with the mode; the researcher can skip.
    expect(settingsSteps('ai-interview', proposal({}, { researchType: 'unknown' }), 'review')).toEqual(['researchType'])
    expect(settingsSteps('ai-interview', proposal({}, { researchType: 'concept-testing' }), 'review')).toEqual([])
  })
})
