import { describe, expect, it, onTestFinished } from 'vitest'
import { enableAllFeatures, restoreFeatures } from '../features'
import { buildActivity, type Proposal } from '../ai/intake'
import { DEFAULT_OPTIONS } from '../options'
import { METHOD_SETTINGS, RESEARCH_TYPES, applyMethodSettings, matchesMethodSettings, researchTypeInfo, setsVideo, type BuiltInResearchTypeId } from '../researchTypes'
import { settingsSteps } from '../intake/steps'
import { activityReducer } from '../state/activityReducer'
import { seedActivity } from '../data/seed'

const proposal = (over: Partial<Proposal> = {}): Proposal => ({ name: 'Study', goal: 'Understand why people stay.', audience: 'US adults', objectives: ['Understand why.', 'Identify what.'], questions: [], settings: {}, intro: '', outro: '', clarifications: [], ...over })

describe('the settings a research method starts with (Master Configuration Matrix)', () => {
  it('Jobs-to-Be-Done: a respondent limit, video, questions in order, computer and mobile', () => {
    const o = applyMethodSettings({ ...DEFAULT_OPTIONS, randomizeOrder: true, computer: false }, undefined, 'jobs-to-be-done', 'ai-interview')
    expect(o).toMatchObject({ limitRespondents: true, respondentLimit: 20, endDate: '', recordVideo: true, randomizeOrder: false, computer: true, mobile: true })
  })
  it('Churn / Exit: no end date and no limit, video on like every method', () => {
    const o = applyMethodSettings({ ...DEFAULT_OPTIONS, limitRespondents: true, endDate: '2030-01-01T00:00:00.000Z', recordVideo: false }, undefined, 'churn-exit-interviews', 'ai-interview')
    expect(o).toMatchObject({ limitRespondents: false, endDate: '', recordVideo: true, computer: true, mobile: true })
  })
  it('the devices follow each type’s device column, in the type and in its settings', () => {
    const mobile = ['packaging-testing', 'unboxing', 'ethnography-shop-along', 'in-home-usage-testing']
    const desktop = ['usability-testing', 'prototype-testing', 'digital-shop-along']
    for (const id of mobile) {
      expect(METHOD_SETTINGS[id as BuiltInResearchTypeId]?.devices, id).toBe('mobile')
      expect(applyMethodSettings(DEFAULT_OPTIONS, undefined, id, 'ai-interview'), id).toMatchObject({ computer: false, mobile: true })
    }
    for (const id of desktop) {
      expect(METHOD_SETTINGS[id as BuiltInResearchTypeId]?.devices, id).toBe('computer')
      expect(applyMethodSettings(DEFAULT_OPTIONS, undefined, id, 'ai-interview'), id).toMatchObject({ computer: true, mobile: false })
    }
    for (const t of RESEARCH_TYPES.filter((x) => x.id !== 'unknown')) {
      const expected = { any: 'both', mobile: 'mobile', desktop: 'computer' }[t.device]
      expect(METHOD_SETTINGS[t.id as BuiltInResearchTypeId]?.devices, t.id).toBe(expected)
    }
  })
  it('a type that is desktop with a link and any device without one sets both devices, and keeps the device with a link', () => {
    expect(researchTypeInfo('website-digital-journeys')).toMatchObject({ device: 'any', deviceWithUrl: 'desktop' })
    expect(applyMethodSettings({ ...DEFAULT_OPTIONS, computer: false }, undefined, 'website-digital-journeys', 'ai-interview')).toMatchObject({ computer: true, mobile: true })
  })
  it('Concept Testing starts with a limit of 40, video and questions in order; usability with a smaller limit', () => {
    expect(applyMethodSettings(DEFAULT_OPTIONS, undefined, 'concept-testing', 'ai-interview')).toMatchObject({ respondentLimit: 40, computer: true, mobile: true, randomizeOrder: false })
    expect(applyMethodSettings(DEFAULT_OPTIONS, undefined, 'usability-testing', 'ai-interview')).toMatchObject({ respondentLimit: 15 })
  })
  it('never changes what the researcher stated or confirmed, and leaves a method without a profile alone', () => {
    expect(applyMethodSettings(DEFAULT_OPTIONS, undefined, 'churn-exit-interviews', 'ai-interview', ['recordVideo']).recordVideo).toBe(DEFAULT_OPTIONS.recordVideo)
    expect(applyMethodSettings(DEFAULT_OPTIONS, undefined, 'unknown', 'self-paced')).toEqual(DEFAULT_OPTIONS)
    expect(applyMethodSettings(DEFAULT_OPTIONS, undefined, 'unknown', 'ai-interview')).toEqual(DEFAULT_OPTIONS)
  })
  it('sets only what the data collection mode has: a self-paced study gets the end and the limit, never video or devices', () => {
    const o = applyMethodSettings({ ...DEFAULT_OPTIONS, recordVideo: false, computer: true, mobile: true }, undefined, 'concept-testing', 'self-paced')
    expect(o).toMatchObject({ limitRespondents: true, respondentLimit: 40, recordVideo: false, computer: true, mobile: true })
  })
  it('every method starts with video recording on (Tamy, 2026-12-18), and Churn / Exit never ends', () => {
    for (const [id, preset] of Object.entries(METHOD_SETTINGS)) expect(preset?.video, id).toBe(true)
    expect(applyMethodSettings({ ...DEFAULT_OPTIONS, recordVideo: false }, undefined, 'naming-testing', 'ai-interview')).toMatchObject({ recordVideo: true, respondentLimit: 40 })
    expect(applyMethodSettings({ ...DEFAULT_OPTIONS, endDate: '2030-01-01T00:00:00.000Z' }, undefined, 'churn-exit-interviews', 'ai-interview')).toMatchObject({ endDate: '', limitRespondents: false, recordVideo: true })
  })
  it('a study built with a research method starts with its settings, and the researcher’s own answer to the recording wins', () => {
    // The research method is off in the prototype (`FEATURES.researchMethod`): on here, as the method's settings only apply with it.
    enableAllFeatures()
    onTestFinished(() => { restoreFeatures() })
    const built = buildActivity(proposal(), 'ai-interview', 'P', { language: 'en-US', researchType: 'churn-exit-interviews' }, 'as-written')
    expect(built.options).toMatchObject({ recordVideo: true, limitRespondents: false })
    const own = buildActivity(proposal(), 'ai-interview', 'P', { language: 'en-US', researchType: 'churn-exit-interviews', recordVideo: false }, 'as-written')
    expect(own.options.recordVideo).toBe(false)
  })
  it('records video unless the researcher asked for audio only: the AI’s guess of audio only is ignored (Tamy, 2026-12-18)', () => {
    const guessed = buildActivity(proposal({ settings: { recordVideo: { value: false, stated: false } } }), 'ai-interview', 'P', undefined, 'review')
    expect(guessed.options.recordVideo).toBe(true)
    const asked = buildActivity(proposal({ settings: { recordVideo: { value: false, stated: true } } }), 'ai-interview', 'P', undefined, 'review')
    expect(asked.options.recordVideo).toBe(false)
  })
  it('the intake never asks about video: the method sets it, and Custom takes the project’s', () => {
    expect(setsVideo('churn-exit-interviews', 'ai-interview')).toBe(true)
    expect(setsVideo('unknown', 'ai-interview')).toBe(false)
    expect(setsVideo('churn-exit-interviews', 'self-paced')).toBe(false)
    expect(settingsSteps('ai-interview', proposal(), 'as-written')).not.toContain('video')
  })
})

describe('settings that no longer suit the assigned method', () => {
  const churn = () => {
    const a = { ...seedActivity(), audienceSelection: undefined, method: 'ai-interview' as const, researchType: 'churn-exit-interviews' as const, inferredResearchType: true }
    return { ...a, options: applyMethodSettings(a.options, undefined, 'churn-exit-interviews', 'ai-interview') }
  }
  const change = (a: ReturnType<typeof churn>, options: Partial<typeof DEFAULT_OPTIONS>) => activityReducer({ activity: a, past: [] }, { type: 'UPDATE_META', updates: { options: { ...a.options, ...options } } }).activity
  it('turns off video for a churn study and the method becomes Custom', () => {
    const a = change(churn(), { recordVideo: false })
    expect(a.researchType).toBe('unknown')
    expect(a.inferredResearchType).toBeUndefined()
  })
  it('the same for an end date, randomizing or a device the method does not use', () => {
    expect(change(churn(), { endDate: '2030-01-01T00:00:00.000Z' }).researchType).toBe('unknown')
    expect(change(churn(), { randomizeOrder: true }).researchType).toBe('unknown')
    expect(change(churn(), { mobile: false }).researchType).toBe('unknown')
  })
  it('keeps the method when the change is to something the method does not set (the language)', () => {
    const a = churn()
    expect(change({ ...a, options: { ...a.options, recordVideo: false } }, { translateTo: 'none' }).researchType).toBe('churn-exit-interviews')
  })
  it('keeps the method when the change still suits it (a limit inside the recommended range), and when it comes with a new method', () => {
    const a = { ...seedActivity(), audienceSelection: undefined, method: 'ai-interview' as const, researchType: 'jobs-to-be-done' as const }
    const fit = { ...a, options: applyMethodSettings(a.options, undefined, 'jobs-to-be-done', 'ai-interview') }
    expect(activityReducer({ activity: fit, past: [] }, { type: 'UPDATE_META', updates: { options: { ...fit.options, respondentLimit: 24 } } }).activity.researchType).toBe('jobs-to-be-done')
    // Outside the recommended range (15 to 25) the settings no longer suit it.
    expect(activityReducer({ activity: fit, past: [] }, { type: 'UPDATE_META', updates: { options: { ...fit.options, respondentLimit: 200 } } }).activity.researchType).toBe('unknown')
    const switched = activityReducer({ activity: fit, past: [] }, { type: 'UPDATE_META', updates: { researchType: 'churn-exit-interviews', options: applyMethodSettings(fit.options, 'jobs-to-be-done', 'churn-exit-interviews', 'ai-interview') } }).activity
    expect(switched.researchType).toBe('churn-exit-interviews')
  })
})

describe('a study that targets several audience profiles', () => {
  it('multiplies the respondent limit by the number of profiles, and the range with it', () => {
    expect(applyMethodSettings(DEFAULT_OPTIONS, undefined, 'jobs-to-be-done', 'ai-interview', [], 1).respondentLimit).toBe(20)
    expect(applyMethodSettings(DEFAULT_OPTIONS, undefined, 'jobs-to-be-done', 'ai-interview', [], 3).respondentLimit).toBe(60)
    const three = applyMethodSettings(DEFAULT_OPTIONS, undefined, 'jobs-to-be-done', 'ai-interview', [], 3)
    expect(matchesMethodSettings(three, 'jobs-to-be-done', 'ai-interview', 3)).toBe(true)
    expect(matchesMethodSettings(three, 'jobs-to-be-done', 'ai-interview', 1)).toBe(false)
  })
})

describe('the audience profile the AI writes', () => {
  it('has no assumption note, and the chat tags it Inferred when the AI wrote it', async () => {
    const { plainAudience } = await import('../ai/intake')
    expect(plainAudience('Adults in the US who subscribed to a meal kit. Assumption: the US market is assumed.')).toBe('Adults in the US who subscribed to a meal kit.')
    expect(plainAudience('Assumption: US adults who cook at home.')).toBe('US adults who cook at home.')
    expect(plainAudience('Students and staff who use the renovated rooms.')).toBe('Students and staff who use the renovated rooms.')
  })
})

/** The parts of the brief in the list (the welcome and goodbye the AI wrote are in it too, but have no tag). */
const briefTags = (a: { inferred?: string[] }) => {
  const fields = a.inferred?.filter((f) => f !== 'welcome' && f !== 'goodbye' && f !== 'background')
  return fields?.length ? fields : undefined
}

describe('the Inferred tags on the goal and the objectives in the builder', () => {
  const brief = (questions: Proposal['questions']) => proposal({ questions, inferredBrief: true, inferredFields: ['goal', 'objectives'] })
  it('are gone in Auto when the cards were in the chat (no questions): moving on confirmed them', () => {
    expect(briefTags(buildActivity(brief([]), 'ai-interview', 'P', { language: 'en-US' }, 'review'))).toBeUndefined()
  })
  it('stay in Auto when the researcher brought questions, because the AI wrote the brief silently', () => {
    expect(briefTags(buildActivity(brief([{ text: 'Why did you subscribe?', kind: 'open-end' }]), 'ai-interview', 'P', { language: 'en-US' }, 'review'))).toEqual(['goal', 'objectives'])
  })
  it('are not set in Manual, where the study plan was in front of the researcher', () => {
    expect(briefTags(buildActivity(brief([{ text: 'Why did you subscribe?', kind: 'open-end' }]), 'ai-interview', 'P', { language: 'en-US' }, 'as-written'))).toBeUndefined()
  })
})
