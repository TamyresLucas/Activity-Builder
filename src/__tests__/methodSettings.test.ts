import { describe, expect, it } from 'vitest'
import { buildActivity, type Proposal } from '../ai/intake'
import { DEFAULT_OPTIONS } from '../options'
import { applyMethodSettings, matchesMethodSettings, setsVideo } from '../researchTypes'
import { settingsSteps } from '../intake/steps'
import { activityReducer } from '../state/activityReducer'
import { seedActivity } from '../data/seed'

const proposal = (over: Partial<Proposal> = {}): Proposal => ({ name: 'Study', goal: 'Understand why people stay.', audience: 'US adults', objectives: ['Understand why.', 'Identify what.'], questions: [], settings: {}, intro: '', outro: '', clarifications: [], ...over })

describe('the settings a research method starts with (Master Configuration Matrix)', () => {
  it('Discovery: a respondent limit, video, questions in order, computer and mobile', () => {
    const o = applyMethodSettings({ ...DEFAULT_OPTIONS, randomizeOrder: true, computer: false }, undefined, 'discovery-interviews', 'ai-interview')
    expect(o).toMatchObject({ limitRespondents: true, respondentLimit: 20, endDate: '', recordVideo: true, randomizeOrder: false, computer: true, mobile: true })
  })
  it('Churn & Exit: no end date and no limit, audio only', () => {
    const o = applyMethodSettings({ ...DEFAULT_OPTIONS, limitRespondents: true, endDate: '2030-01-01T00:00:00.000Z', recordVideo: true }, undefined, 'churn-exit', 'ai-interview')
    expect(o).toMatchObject({ limitRespondents: false, endDate: '', recordVideo: false, computer: true, mobile: true })
  })
  it('Diary: an end date about two weeks away, video, mobile only', () => {
    const o = applyMethodSettings(DEFAULT_OPTIONS, undefined, 'diary-checkins', 'ai-interview')
    expect(o).toMatchObject({ limitRespondents: true, respondentLimit: 25, recordVideo: true, computer: false, mobile: true })
    const days = (new Date(o.endDate).getTime() - Date.now()) / 86_400_000
    expect(days).toBeGreaterThan(13)
    expect(days).toBeLessThan(15)
  })
  it('Concept validation: computer only; usability: a limit and computer only', () => {
    expect(applyMethodSettings(DEFAULT_OPTIONS, undefined, 'concept-validation', 'ai-interview')).toMatchObject({ respondentLimit: 40, computer: true, mobile: false, randomizeOrder: false })
    expect(applyMethodSettings(DEFAULT_OPTIONS, undefined, 'moderated-usability', 'ai-interview')).toMatchObject({ respondentLimit: 8 })
    // A live interview recruits 20% above the cap to absorb cancellations.
    expect(applyMethodSettings(DEFAULT_OPTIONS, undefined, 'moderated-usability', 'live-interview').respondentLimit).toBe(10)
  })
  it('sets only what the data collection mode has: a self-paced activity gets the end and the randomizing, never video or devices', () => {
    const o = applyMethodSettings({ ...DEFAULT_OPTIONS, recordVideo: false, computer: true, mobile: true }, undefined, 'preference-tradeoff', 'self-paced')
    expect(o).toMatchObject({ limitRespondents: true, respondentLimit: 100, randomizeOrder: true, recordVideo: false, computer: true, mobile: true })
    expect(applyMethodSettings(DEFAULT_OPTIONS, undefined, 'diary-checkins', 'self-paced')).toMatchObject({ computer: true, mobile: true, recordVideo: false })
  })
  it('never changes what the researcher stated or confirmed, and leaves a method without a profile alone', () => {
    expect(applyMethodSettings(DEFAULT_OPTIONS, undefined, 'churn-exit', 'ai-interview', ['recordVideo']).recordVideo).toBe(DEFAULT_OPTIONS.recordVideo)
    expect(applyMethodSettings(DEFAULT_OPTIONS, undefined, 'unknown', 'self-paced')).toEqual(DEFAULT_OPTIONS)
    expect(applyMethodSettings(DEFAULT_OPTIONS, undefined, 'unknown', 'ai-interview')).toEqual(DEFAULT_OPTIONS)
  })
  it('the reviewed adjustments: sensitive studies are audio only, transactional feedback never ends, information architecture randomizes on a computer, multilingual limits count each language', () => {
    expect(applyMethodSettings(DEFAULT_OPTIONS, undefined, 'sensitive-studies', 'ai-interview')).toMatchObject({ recordVideo: false, respondentLimit: 12 })
    expect(applyMethodSettings({ ...DEFAULT_OPTIONS, endDate: '2030-01-01T00:00:00.000Z' }, undefined, 'transactional-feedback', 'ai-interview')).toMatchObject({ endDate: '', limitRespondents: false, recordVideo: false })
    expect(applyMethodSettings(DEFAULT_OPTIONS, undefined, 'information-architecture', 'self-paced')).toMatchObject({ respondentLimit: 40, randomizeOrder: true })
    expect(applyMethodSettings({ ...DEFAULT_OPTIONS, language: 'en-US', translateTo: 'es-ES' }, undefined, 'multilingual-research', 'ai-interview').respondentLimit).toBe(40)
    expect(applyMethodSettings({ ...DEFAULT_OPTIONS, language: 'en-US', translateTo: 'none' }, undefined, 'multilingual-research', 'ai-interview').respondentLimit).toBe(20)
  })
  it('a study built with a research method starts with its settings, and the researcher’s own answer to the recording wins', () => {
    const built = buildActivity(proposal(), 'ai-interview', 'P', { language: 'en-US', researchType: 'churn-exit' }, 'as-written')
    expect(built.options).toMatchObject({ recordVideo: false, limitRespondents: false })
    const own = buildActivity(proposal(), 'ai-interview', 'P', { language: 'en-US', researchType: 'churn-exit', recordVideo: true }, 'as-written')
    expect(own.options.recordVideo).toBe(true)
  })
  it('the intake does not ask about video when the method sets it, and still does when it does not', () => {
    expect(setsVideo('churn-exit', 'ai-interview')).toBe(true)
    expect(setsVideo('unknown', 'ai-interview')).toBe(false)
    expect(setsVideo('churn-exit', 'self-paced')).toBe(false)
    expect(settingsSteps('ai-interview', proposal(), 'as-written')).toContain('video')
  })
})

describe('settings that no longer suit the assigned method', () => {
  const churn = () => {
    const a = { ...seedActivity(), audienceSelection: undefined, method: 'ai-interview' as const, researchType: 'churn-exit' as const, inferredResearchType: true }
    return { ...a, options: applyMethodSettings(a.options, undefined, 'churn-exit', 'ai-interview') }
  }
  const change = (a: ReturnType<typeof churn>, options: Partial<typeof DEFAULT_OPTIONS>) => activityReducer({ activity: a, past: [] }, { type: 'UPDATE_META', updates: { options: { ...a.options, ...options } } }).activity
  it('turns on video for a churn study and the method becomes Custom', () => {
    const a = change(churn(), { recordVideo: true })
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
    expect(change({ ...a, options: { ...a.options, recordVideo: true } }, { translateTo: 'none' }).researchType).toBe('churn-exit')
  })
  it('keeps the method when the change still suits it (a limit inside the recommended range), and when it comes with a new method', () => {
    const a = { ...seedActivity(), audienceSelection: undefined, method: 'ai-interview' as const, researchType: 'discovery-interviews' as const }
    const fit = { ...a, options: applyMethodSettings(a.options, undefined, 'discovery-interviews', 'ai-interview') }
    expect(activityReducer({ activity: fit, past: [] }, { type: 'UPDATE_META', updates: { options: { ...fit.options, respondentLimit: 28 } } }).activity.researchType).toBe('discovery-interviews')
    // Outside the recommended range (15 to 30) the settings no longer suit it.
    expect(activityReducer({ activity: fit, past: [] }, { type: 'UPDATE_META', updates: { options: { ...fit.options, respondentLimit: 200 } } }).activity.researchType).toBe('unknown')
    const switched = activityReducer({ activity: fit, past: [] }, { type: 'UPDATE_META', updates: { researchType: 'churn-exit', options: applyMethodSettings(fit.options, 'discovery-interviews', 'churn-exit', 'ai-interview') } }).activity
    expect(switched.researchType).toBe('churn-exit')
  })
})

describe('a study that targets several audience profiles', () => {
  it('multiplies the respondent limit by the number of profiles, and the range with it', () => {
    expect(applyMethodSettings(DEFAULT_OPTIONS, undefined, 'discovery-interviews', 'ai-interview', [], 1).respondentLimit).toBe(20)
    expect(applyMethodSettings(DEFAULT_OPTIONS, undefined, 'discovery-interviews', 'ai-interview', [], 3).respondentLimit).toBe(60)
    const three = applyMethodSettings(DEFAULT_OPTIONS, undefined, 'discovery-interviews', 'ai-interview', [], 3)
    expect(matchesMethodSettings(three, 'discovery-interviews', 'ai-interview', 3)).toBe(true)
    expect(matchesMethodSettings(three, 'discovery-interviews', 'ai-interview', 1)).toBe(false)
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

describe('the Inferred tags on the goal and the objectives in the builder', () => {
  const brief = (questions: Proposal['questions']) => proposal({ questions, inferredBrief: true, inferredFields: ['goal', 'objectives'] })
  it('are gone in Auto when the cards were in the chat (no questions): moving on confirmed them', () => {
    expect(buildActivity(brief([]), 'ai-interview', 'P', { language: 'en-US' }, 'review').inferredBrief).toBeUndefined()
  })
  it('stay in Auto when the researcher brought questions, because the AI wrote the brief silently', () => {
    expect(buildActivity(brief([{ text: 'Why did you subscribe?', kind: 'open-end' }]), 'ai-interview', 'P', { language: 'en-US' }, 'review').inferredBrief).toEqual(['goal', 'objectives'])
  })
  it('are not set in Manual, where the study plan was in front of the researcher', () => {
    expect(buildActivity(brief([{ text: 'Why did you subscribe?', kind: 'open-end' }]), 'ai-interview', 'P', { language: 'en-US' }, 'as-written').inferredBrief).toBeUndefined()
  })
})
