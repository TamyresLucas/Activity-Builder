import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { buildActivity, confirmedSettingsText, type Proposal } from '../ai/intake'
import { createToolRunner } from '../ai/tools'
import { creationSummary } from '../creationSummary'
import { blankQuestion, seedActivity, seedActivityFor } from '../data/seed'
import { DEFAULT_OPTIONS, otherLanguage } from '../options'
import { allFindings } from '../quality/evaluate'
import { chooseResearchType } from '../intake/researchType'
import { settingsSteps } from '../intake/steps'
import { RESEARCH_TYPES, TYPE_TEMPLATES, addCustomResearchType, allResearchTypes, applyDevices, detectResearchType, deviceReason, fitsMode, isResearchTypeId, rankResearchTypes, researchTypeChoices, researchTypeInfo, researchTypeSummary, type ResearchTypeInfo } from '../researchTypes'
import { activityReducer, type ActivityAction, type ActivityState } from '../state/activityReducer'
import { WRITTEN_WELCOME_LENGTH, type Activity } from '../types'
import { FEATURES, enableAllFeatures, restoreFeatures } from '../features'

// These tests cover the parts switched off in the prototype (2026-11-13): they run with them on, so the behaviour is kept for when they come back.
beforeAll(enableAllFeatures)
afterAll(restoreFeatures)

/**
 * The built-in list has no device restriction and no desktop-only screen recording, so the tests of those rules register two types of their own (offered with every data collection mode, like a type the
 * researcher defines) and take them out again.
 */
const TEST_TYPES: ResearchTypeInfo[] = [
  { id: 'test-mobile', label: 'Mobile Pack Testing', device: 'mobile', suited: ['open-ended', 'closed-ended'], excludes: ['screen-recording'], features: ['stimuli', 'camera-flip'] },
  { id: 'test-desktop', label: 'Desktop Site Testing', device: 'desktop', suited: ['screen-recording', 'open-ended', 'closed-ended'], excludes: [], features: ['stimuli', 'url'] },
]
beforeAll(() => {
  RESEARCH_TYPES.splice(RESEARCH_TYPES.length - 1, 0, ...TEST_TYPES)
})
afterAll(() => {
  for (const t of TEST_TYPES) RESEARCH_TYPES.splice(RESEARCH_TYPES.indexOf(t), 1)
})
const BUILT_IN = () => RESEARCH_TYPES.filter((t) => !t.id.startsWith('test-'))

const proposal = (over: Partial<Proposal> = {}): Proposal => ({
  name: 'Pack study',
  goal: 'Understand how shoppers react to the new pack.',
  audience: 'Adults who buy snacks.',
  intro: '',
  outro: '',
  clarifications: [],
  settings: {},
  questions: [{ text: 'What is your first impression of this pack?', kind: 'open-end', label: 'First impression', context: 'Listen for the first reaction.', followUps: 2, stated: [] }],
  ...over,
})

const TYPE_TABLE: [string, string, 'any' | 'mobile' | 'desktop'][] = [
  ['concept-testing', 'Concept Testing', 'any'],
  ['message-testing', 'Message Testing', 'any'],
  ['naming-testing', 'Naming Testing', 'any'],
  ['ad-testing', 'Ad Testing', 'any'],
  ['packaging-testing', 'Packaging Testing', 'mobile'],
  ['unboxing', 'Unboxing', 'mobile'],
  ['usability-testing', 'Usability Testing', 'desktop'],
  ['prototype-testing', 'Prototype Testing', 'desktop'],
  ['website-digital-journeys', 'Website / Digital Journeys', 'any'],
  ['digital-shop-along', 'Digital Shop-along', 'desktop'],
  ['ethnography-shop-along', 'Ethnography Shop-along', 'mobile'],
  ['in-home-usage-testing', 'In-Home Usage Testing', 'mobile'],
  ['taste-sensory-testing', 'Taste / Sensory Testing', 'any'],
  ['onboarding-first-use', 'Onboarding / First-Use', 'any'],
  ['consumer-empathy', 'Consumer Empathy', 'any'],
  ['jobs-to-be-done', 'Jobs-to-Be-Done', 'any'],
  ['churn-exit-interviews', 'Churn / Exit Interviews', 'any'],
  ['customer-satisfaction', 'Customer Satisfaction', 'any'],
  ['brand-perception', 'Brand Perception', 'any'],
  ['pricing-value', 'Pricing / Value', 'any'],
  ['diary-study', 'Diary Study', 'mobile'],
  ['customer-journey', 'Customer Journey / Path to Purchase', 'any'],
  ['win-loss', 'Win / Loss Interviews', 'any'],
  ['employee-experience', 'Employee Experience', 'any'],
  ['usage-attitudes', 'Usage & Attitudes', 'any'],
  ['card-sorting', 'Card Sorting', 'any'],
  ['co-creation', 'Co-creation / Ideation', 'any'],
]

describe('the 27 study types', () => {
  it('has the 27 types (the 18 of the product docs and 9 added 2026-11-10), in order, ending with the unknown case', () => {
    const list = BUILT_IN()
    expect(list).toHaveLength(28)
    expect(list.map((t) => t.id)).toEqual([...TYPE_TABLE.map(([id]) => id), 'unknown'])
    expect(list.map((t) => t.label).slice(0, 27)).toEqual(TYPE_TABLE.map(([, label]) => label))
    expect(new Set(list.map((t) => t.id)).size).toBe(28)
  })
  it('offers every type with the AI Interview mode only', () => {
    for (const [id] of TYPE_TABLE) {
      expect(researchTypeInfo(id).modes, id).toEqual(['ai-interview'])
      expect(fitsMode(id, 'ai-interview'), id).toBe(true)
      expect(fitsMode(id, 'live-interview'), id).toBe(false)
      expect(fitsMode(id, 'self-paced'), id).toBe(false)
    }
    expect(allResearchTypes('ai-interview').filter((t) => !t.custom && !t.id.startsWith('test-'))).toHaveLength(28)
    expect(allResearchTypes('live-interview').filter((t) => !t.custom && !t.id.startsWith('test-')).map((t) => t.id)).toEqual(['unknown'])
    expect(allResearchTypes('self-paced').filter((t) => !t.custom && !t.id.startsWith('test-')).map((t) => t.id)).toEqual(['unknown'])
  })
  it('gives each type a one-sentence description and says what it needs from the researcher', () => {
    for (const [id] of TYPE_TABLE) {
      const t = researchTypeInfo(id)
      expect(t.description?.length, id).toBeGreaterThan(30)
      expect(t.description?.match(/[.!?]/g)?.length, id).toBe(1)
      expect(Array.isArray(t.needs), id).toBe(true)
    }
    expect(researchTypeInfo('usability-testing').needs).toEqual([{ kind: 'url', asked: true }, { kind: 'task-length', asked: true }])
    expect(researchTypeInfo('naming-testing').needs?.find((n) => n.kind === 'stimuli')?.asked).toBe(false)
    expect(researchTypeInfo('in-home-usage-testing').needs?.[0]).toMatchObject({ kind: 'session-count', asked: false })
    expect(researchTypeInfo('website-digital-journeys').needs?.[0]).toMatchObject({ kind: 'url', asked: false })
    for (const id of ['unboxing', 'consumer-empathy', 'jobs-to-be-done', 'churn-exit-interviews', 'customer-satisfaction']) expect(researchTypeInfo(id).needs, id).toEqual([])
  })
  it('sets the device per the table (Website: any, desktop with a link)', () => {
    for (const [id, , device] of TYPE_TABLE) expect(researchTypeInfo(id).device, id).toBe(device)
    expect(researchTypeInfo('website-digital-journeys').deviceWithUrl).toBe('desktop')
    expect(researchTypeInfo('taste-sensory-testing').features).toContain('camera-flip')
  })
  it('a template is 3 to 8 questions with at most one closed question, and none fails the built-in wording checks', () => {
    for (const [id] of TYPE_TABLE) {
      const t = researchTypeInfo(id)
      expect(t.template?.length, id).toBeGreaterThanOrEqual(3)
      expect(t.template?.length, id).toBeLessThanOrEqual(8)
      expect(TYPE_TEMPLATES[id as keyof typeof TYPE_TEMPLATES], id).toBe(t.template)
      expect(t.template!.filter((q) => q.kind === 'rating' || q.kind === 'select-one' || q.kind === 'select-multiple').length, id).toBeLessThanOrEqual(1)
      for (const q of t.template!) {
        if (q.kind === 'rating') expect(q.scale?.lowLabel && q.scale?.highLabel, `${id}: ${q.text}`).toBeTruthy()
        if (q.kind === 'select-one') expect(q.options?.length, `${id}: ${q.text}`).toBeGreaterThanOrEqual(2)
        if (q.kind === 'screen-recording') expect(t.device === 'desktop' || id === 'website-digital-journeys', id).toBe(true)
      }
    }
    expect(researchTypeInfo('unknown').template).toBeUndefined()
  })
  it('detects a few phrases', () => {
    expect(detectResearchType('We want to run a packaging test on the new pouch')).toBe('packaging-testing')
    expect(detectResearchType('An unboxing of the starter kit')).toBe('unboxing')
    expect(detectResearchType('A usability test of our checkout')).toBe('usability-testing')
    expect(detectResearchType('Why customers churn after the trial')).toBe('churn-exit-interviews')
    expect(detectResearchType('A concept test of three new snack ideas')).toBe('concept-testing')
    expect(detectResearchType('Onboarding of new app users')).toBe('onboarding-first-use')
    expect(detectResearchType('A sensory panel on the new sauce')).toBe('taste-sensory-testing')
    expect(rankResearchTypes('We want people to try the prototype in Figma and do tasks')[0]).toBe('prototype-testing')
  })
  it('carries the device restriction and excluded types', () => {
    expect(researchTypeInfo('test-mobile').device).toBe('mobile')
    expect(researchTypeInfo('test-desktop').device).toBe('desktop')
    for (const id of ['usability-testing', 'prototype-testing', 'digital-shop-along', 'website-digital-journeys']) expect(researchTypeInfo(id).excludes, id).toEqual([])
    expect(researchTypeInfo('packaging-testing').excludes).toEqual(['screen-recording'])
    expect(researchTypeInfo('unknown').suited).toEqual(['open-ended'])
  })
  it('says what a type sets, in one line', () => {
    expect(researchTypeSummary('test-mobile')).toBe('Devices: mobile only. Suited to open-ended, closed-ended questions. no screen recording. Useful: stimuli, camera flip.')
    expect(deviceReason('concept-testing')).toBeNull()
    expect(deviceReason('test-desktop')).toBe('Set by the research method: Desktop Site Testing is desktop only.')
  })
})

describe('a method is offered only with its data collection mode', () => {
  it('lists the 27 types with the AI Interview mode only, with Not sure last in every mode', () => {
    expect(allResearchTypes('ai-interview').map((t) => t.id)).toEqual(expect.arrayContaining(TYPE_TABLE.map(([id]) => id)))
    for (const mode of ['live-interview', 'self-paced'] as const) for (const [id] of TYPE_TABLE) expect(allResearchTypes(mode).map((t) => t.id)).not.toContain(id)
    for (const mode of ['live-interview', 'ai-interview', 'self-paced'] as const) expect(allResearchTypes(mode).at(-1)?.id).toBe('unknown')
  })
  it('always offers Not sure and the methods the researcher defined', () => {
    const custom = addCustomResearchType('Packaging walkthrough', 'Respondents walk through a pack.')
    for (const mode of ['live-interview', 'ai-interview', 'self-paced'] as const) {
      const ids = allResearchTypes(mode).map((t) => t.id)
      expect(ids, mode).toContain('unknown')
      expect(ids, mode).toContain(custom.id)
      expect(fitsMode(custom.id, mode)).toBe(true)
      expect(fitsMode('unknown', mode)).toBe(true)
    }
    expect(fitsMode('churn-exit-interviews', 'self-paced')).toBe(false)
    expect(fitsMode('churn-exit-interviews', 'ai-interview')).toBe(true)
  })
  it('the choices, the rules’ ranking and the rules’ reading all follow the mode', () => {
    expect(researchTypeChoices([], 'self-paced').map((c) => c.id)).not.toContain('churn-exit-interviews')
    expect(researchTypeChoices(['churn-exit-interviews'], 'self-paced').map((c) => c.id)).not.toContain('churn-exit-interviews')
    expect(rankResearchTypes('Why do subscribers cancel? A churn study.', 'self-paced')).not.toContain('churn-exit-interviews')
    expect(rankResearchTypes('Why do subscribers cancel? A churn study.', 'ai-interview')[0]).toBe('churn-exit-interviews')
    expect(detectResearchType('A churn study: why do subscribers cancel?', 'self-paced')).toBeUndefined()
    expect(detectResearchType('A churn study: why do subscribers cancel?', 'ai-interview')).toBe('churn-exit-interviews')
  })
})

describe('the research method step is always asked in Manual', () => {
  it('is asked first, in every mode of data collection', () => {
    for (const mode of ['live-interview', 'ai-interview', 'self-paced'] as const) expect(settingsSteps(mode, proposal({ questions: [] }), 'as-written')[0]).toBe('researchType')
  })
  it('is asked even when the proposal has questions (typed or from a document), and is the only thing asked', () => {
    for (const mode of ['live-interview', 'ai-interview', 'self-paced'] as const) expect(settingsSteps(mode, proposal(), 'as-written')[0]).toBe('researchType')
    expect(settingsSteps('ai-interview', proposal(), 'as-written')).toEqual(['researchType'])
  })
  it('always has Custom to pick, for every mode', () => {
    for (const mode of ['live-interview', 'ai-interview', 'self-paced'] as const) expect(researchTypeChoices([], mode).map((t) => t.label)).toContain('Custom')
  })
  it('Auto asks nothing either way', () => {
    expect(settingsSteps('ai-interview', proposal({ questions: [] }), 'review')).toEqual([])
  })
})

describe('devices follow the research method', () => {
  it('a mobile-only type switches Computer off; a desktop-only one switches Mobile off', () => {
    expect(applyDevices(DEFAULT_OPTIONS, undefined, 'test-mobile')).toMatchObject({ computer: false, mobile: true })
    expect(applyDevices(DEFAULT_OPTIONS, undefined, 'test-desktop')).toMatchObject({ computer: true, mobile: false })
  })
  it('an unrestricted type leaves the devices alone, except to give back what the earlier type switched off', () => {
    const custom = { ...DEFAULT_OPTIONS, computer: false }
    expect(applyDevices(custom, undefined, 'concept-testing')).toBe(custom)
    expect(applyDevices(custom, 'concept-testing', 'churn-exit-interviews')).toBe(custom)
    expect(applyDevices(applyDevices(DEFAULT_OPTIONS, undefined, 'test-mobile'), 'test-mobile', 'concept-testing')).toMatchObject({ computer: true, mobile: true })
  })
})

describe('detecting the research method by rules', () => {
  it('names a method only when exactly one method’s wording is present', () => {
    expect(detectResearchType('A churn study: why do subscribers cancel?')).toBe('churn-exit-interviews')
    expect(detectResearchType('We want a packaging test of the new pouch')).toBe('packaging-testing')
    expect(detectResearchType('A message test of three taglines')).toBe('message-testing')
    expect(detectResearchType('Jobs-to-be-done discovery on expense reports')).toBe('jobs-to-be-done')
    expect(detectResearchType('Customer satisfaction study of our delivery service')).toBe('customer-satisfaction')
    expect(detectResearchType('A brand perception study of our bank')).toBe('brand-perception')
    expect(detectResearchType('Willingness to pay for the premium plan')).toBe('pricing-value')
    expect(detectResearchType('A two-week diary study of commuting')).toBe('diary-study')
    expect(detectResearchType('Map the path to purchase for running shoes')).toBe('customer-journey')
    expect(detectResearchType('Map the customer journey for running shoes')).toBe('customer-journey')
    expect(detectResearchType('Win/loss interviews with recent prospects')).toBe('win-loss')
    expect(detectResearchType('An employee wellbeing study for the support team')).toBe('employee-experience')
    expect(detectResearchType('Usage and attitudes of frozen desserts')).toBe('usage-attitudes')
    expect(detectResearchType('A card sort for the help centre menu')).toBe('card-sorting')
    expect(detectResearchType('Ideation sessions for a new snack')).toBe('co-creation')
    expect(detectResearchType('Understand why subscribers stay with the meal kit service')).toBeUndefined()
    expect(detectResearchType('A churn study and an unboxing study for the launch')).toBeUndefined()
  })
})

describe('building a study sets its research method', () => {
  const noQuestions = (over: Partial<Proposal> = {}) => proposal({ questions: [], ...over })
  it('uses the AI’s method, tags it Inferred and applies the device restriction', () => {
    const a = buildActivity(noQuestions({ researchType: 'test-mobile' }), 'ai-interview', 'P')
    expect(a.researchType).toBe('test-mobile')
    expect(a.inferredResearchType).toBe(true)
    expect(a.options).toMatchObject({ computer: false, mobile: true })
  })
  it('reads the method by rules from the brief when the AI named none, and falls back to Not sure when nothing is clear', () => {
    expect(buildActivity(noQuestions({ name: 'Churn study of the meal kit' }), 'ai-interview', 'P').researchType).toBe('churn-exit-interviews')
    const none = buildActivity(noQuestions({ name: 'Subscriber study', goal: 'Understand why subscribers stay.' }), 'ai-interview', 'P')
    expect(none.researchType).toBe('unknown')
    expect(none.inferredResearchType).toBeUndefined()
  })
  it('the method is mandatory without questions: the researcher’s pick wins and is no longer Inferred, even Not sure', () => {
    const picked = buildActivity(noQuestions({ researchType: 'concept-testing' }), 'ai-interview', 'P', { language: 'en-US', researchType: 'test-mobile' }, 'as-written')
    expect(picked.researchType).toBe('test-mobile')
    expect(picked.inferredResearchType).toBeUndefined()
    expect(picked.options).toMatchObject({ computer: false, mobile: true })
    const notSure = buildActivity(noQuestions({ researchType: 'concept-testing' }), 'ai-interview', 'P', { language: 'en-US', researchType: 'unknown' }, 'as-written')
    expect(notSure.researchType).toBe('unknown')
    expect(notSure.inferredResearchType).toBeUndefined()
  })
  it('a study that starts from questions gets the method the AI assigned (tagged Inferred), or Custom when none was', () => {
    const a = buildActivity(proposal({ researchType: 'concept-testing' }), 'ai-interview', 'P')
    expect(a.researchType).toBe('concept-testing')
    expect(a.inferredResearchType).toBe(true)
    const custom = buildActivity(proposal({ researchType: 'unknown' }), 'ai-interview', 'P')
    expect(custom.researchType).toBe('unknown')
    expect(custom.inferredResearchType).toBeUndefined()
  })
  it('the confirmed settings read back the research method as the researcher’s message', () => {
    expect(confirmedSettingsText({ language: 'en-US', researchType: 'churn-exit-interviews', recordVideo: true })).toBe('* Research method: Churn / Exit Interviews\n* Translate from: English\n* Record audio and video')
  })
  it('keeps the AI’s "unknown" and applies no device restriction', () => {
    const a = buildActivity(noQuestions({ researchType: 'unknown' }), 'ai-interview', 'P')
    expect(a.researchType).toBe('unknown')
    expect(a.options).toMatchObject({ computer: true, mobile: true })
  })
  it('keeps a method only when the data collection mode offers it, and the devices follow it only where the mode has devices', () => {
    const selfPaced = buildActivity(noQuestions({ researchType: 'test-mobile' }), 'self-paced', 'P')
    expect(selfPaced.researchType).toBe('test-mobile')
    expect(selfPaced.options).toMatchObject({ computer: true, mobile: true })
    // One of another mode is dropped (the 27 types are for AI Interview only).
    expect(buildActivity(noQuestions({ researchType: 'churn-exit-interviews' }), 'self-paced', 'P').researchType).toBe('unknown')
    expect(buildActivity(noQuestions({ researchType: 'concept-testing' }), 'live-interview', 'P').researchType).toBe('unknown')
    expect(buildActivity(noQuestions(), 'live-interview', 'P').researchType).toBe('unknown')
  })
  it('is the same in Manual and Auto: questions are never changed by it', () => {
    const manual = buildActivity(proposal({ researchType: 'concept-testing' }), 'ai-interview', 'P', undefined, 'as-written')
    expect(manual.researchType).toBe('concept-testing')
    expect(manual.questions.map((q) => q.text)).toEqual(['What is your first impression of this pack?'])
  })
})

describe('choosing a research method', () => {
  const state = (a: Activity): ActivityState => ({ activity: a, past: [] })
  it('choosing one makes it the researcher’s own; a thumbs up keeps the AI’s and drops the tag', () => {
    const a = { ...seedActivity(), researchType: 'concept-testing' as const, inferredResearchType: true }
    expect(activityReducer(state(a), { type: 'UPDATE_META', updates: { researchType: 'churn-exit-interviews' } }).activity.inferredResearchType).toBeUndefined()
    const kept = activityReducer(state(a), { type: 'UPDATE_META', updates: { inferredResearchType: undefined } }).activity
    expect(kept.researchType).toBe('concept-testing')
    expect(kept.inferredResearchType).toBeUndefined()
  })
})

describe('quality rules from the research method', () => {
  const withKind = (researchType: Activity['researchType'], options?: Partial<Activity['options']>): Activity => {
    const base = seedActivity()
    return { ...base, researchType, options: { ...base.options, ...options }, questions: [{ ...blankQuestion('screen-recording'), id: 's', text: 'Show me how you would find the pricing page.', aiContext: 'Watch for where they look first.' }] }
  }
  const rules = (a: Activity) => allFindings(a).map((f) => f.rule)
  it('QLT-RT warns about a screen recording in a study that excludes it, but never blocks', () => {
    const f = allFindings(withKind('test-mobile')).find((x) => x.rule === 'QLT-RT')
    expect(f?.severity).toBe('warning')
    expect(f?.target).toBe('s')
    expect(f?.headline).toBe('A Screen recording question doesn’t suit Mobile Pack Testing.')
    expect(rules(withKind('unknown'))).toContain('QLT-RT')
  })
  it('QLT-RT is quiet for a desktop type, with no type, and for questions the type allows', () => {
    expect(rules(withKind('test-desktop'))).not.toContain('QLT-RT')
    expect(rules(withKind(undefined))).not.toContain('QLT-RT')
    const open = { ...withKind('test-mobile'), questions: [{ ...blankQuestion('open-end'), id: 'o', text: 'What is your first impression of this pack?', aiContext: 'Listen for the first reaction.' }] }
    expect(rules(open)).not.toContain('QLT-RT')
  })
  it('QLT-DEV warns when a screen recording question has no computer to run on', () => {
    expect(allFindings(withKind('test-desktop', { computer: false })).find((x) => x.rule === 'QLT-DEV')?.severity).toBe('warning')
    expect(rules(withKind('test-desktop', { computer: true }))).not.toContain('QLT-DEV')
    expect(rules({ ...seedActivityFor('self-paced'), questions: [] })).not.toContain('QLT-DEV')
  })
})

describe('the chat sets the research method', () => {
  const run = (a: Activity) => {
    let current = a
    const dispatch = (action: ActivityAction) => (current = activityReducer({ activity: current, past: [] }, action).activity)
    return { call: createToolRunner(() => current, dispatch), get: () => current }
  }
  it('sets a valid type and the devices that follow it', () => {
    const { call, get } = run(seedActivity())
    expect(call('update_summary', { research_type: 'test-mobile' }).ok).toBe(true)
    expect(get().researchType).toBe('test-mobile')
    expect(get().options.computer).toBe(false)
    expect(get().inferredResearchType).toBeUndefined()
  })
  it('refuses an unknown method, and one that belongs to another data collection mode', () => {
    expect(run(seedActivity()).call('update_summary', { research_type: 'astrology' }).ok).toBe(false)
    const selfPaced = run(seedActivityFor('self-paced'))
    expect(selfPaced.call('update_summary', { research_type: 'churn-exit-interviews' }).ok).toBe(false)
    expect(selfPaced.get().researchType).toBe('unknown')
  })
  it('ignores the research type while the Research method selector is hidden (Tamy, 2026-12-02)', () => {
    restoreFeatures()
    try {
      const { call, get } = run(seedActivity())
      const before = get().options
      call('update_summary', { research_type: 'churn-exit-interviews' })
      expect(get().researchType).not.toBe('churn-exit-interviews')
      expect(get().options).toEqual(before)
    } finally {
      enableAllFeatures()
    }
  })
  it('sets one of the 27 types in an AI interview, with the devices that follow it', () => {
    const { call, get } = run(seedActivity())
    expect(call('update_summary', { research_type: 'usability-testing' }).ok).toBe(true)
    expect(get().researchType).toBe('usability-testing')
    expect(get().options).toMatchObject({ computer: true, mobile: false })
  })
})

describe('what the AI says on landing', () => {
  const a = { name: 'Pack study', method: 'ai-interview' as const, options: DEFAULT_OPTIONS, questions: [] }
  it('says which type it read when it chose it, and that it can be changed', () => {
    const inferred = { ...a, researchType: 'churn-exit-interviews' as const, inferredResearchType: true }
    expect(creationSummary(inferred, 'your notes', null)).toContain('I read this as Churn / Exit Interviews. You can change the research method in Settings.')
    expect(creationSummary(inferred, 'your notes', { wroteBrief: false, fromProject: [] })).toContain('I read this as Churn / Exit Interviews.')
  })
  it('says when no type fits, and says nothing when the researcher picked it or none was set', () => {
    expect(creationSummary({ ...a, researchType: 'unknown', inferredResearchType: true }, 'your notes', null)).toContain('open-ended')
    expect(creationSummary({ ...a, researchType: 'churn-exit-interviews' }, 'your notes', null)).not.toContain('research method')
    expect(creationSummary({ ...a }, 'your notes', null)).not.toContain('research method')
  })
})

describe('translating is on by default when there is a second language', () => {
  it('new studies are in English with nothing to translate into (English only, 2026-11-17)', () => {
    // English only (2026-11-17): nothing to translate into. This file turns every switched-off part on, so it is turned off here.
    const was = FEATURES.otherLanguages
    FEATURES.otherLanguages = false
    expect(otherLanguage('en-US')).toBe('none')
    const a = buildActivity(proposal(), 'ai-interview', 'P')
    expect(a.options).toMatchObject({ language: 'en-US', defaultLanguage: 'en-US', translateTo: 'none' })
    FEATURES.otherLanguages = was
  })
  it('follows the language the study is written in, and keeps what the researcher stated', () => {
    const spanish = buildActivity(proposal({ settings: { language: { value: 'es-ES', stated: false } } }), 'ai-interview', 'P')
    expect(spanish.options).toMatchObject({ language: 'es-ES', defaultLanguage: 'es-ES', translateTo: 'en-US' })
    const stated = buildActivity(proposal({ settings: { translateTo: { value: 'none', stated: true } } }), 'ai-interview', 'P')
    expect(stated.options.translateTo).toBe('none')
  })
})

describe('the welcome and goodbye of a new study', () => {
  const noQuestions = (over: Partial<Proposal> = {}) => proposal({ questions: [], ...over })
  it('are written to suit the research method when the researcher gave none', () => {
    const a = buildActivity(noQuestions({ researchType: 'concept-testing' }), 'ai-interview', 'P')
    expect(a.welcome).toContain('You will see a few ideas')
    expect(a.goodbye).toContain('your reactions to the ideas')
    expect(a.welcome.length).toBeLessThanOrEqual(WRITTEN_WELCOME_LENGTH)
  })
  it('name the device when the method restricts it', () => {
    const a = buildActivity(noQuestions({ researchType: 'test-mobile' }), 'ai-interview', 'P')
    expect(a.welcome).toContain('Please join on your phone.')
  })
  it('keep what the researcher wrote exactly, and write only the missing one', () => {
    const own = 'Hello! We would love your thoughts on these ideas.'
    const a = buildActivity(noQuestions({ researchType: 'concept-testing', welcome: own }), 'ai-interview', 'P')
    expect(a.welcome).toBe(own)
    expect(a.goodbye).toContain('your reactions to the ideas')
    const both = buildActivity(noQuestions({ researchType: 'concept-testing', welcome: own, goodbye: 'Bye now!' }), 'ai-interview', 'P')
    expect([both.welcome, both.goodbye]).toEqual([own, 'Bye now!'])
  })
  it('follow the method the researcher picked, not only the one the AI read', () => {
    const a = buildActivity(noQuestions({ researchType: 'concept-testing' }), 'ai-interview', 'P', { language: 'en-US', researchType: 'churn-exit-interviews' }, 'as-written')
    expect(a.welcome).toContain('what led to your decision')
    expect(a.welcome).not.toContain('You will see a few ideas')
  })
})

describe('every research method is available for every method (user, 2026-10-27)', () => {
  it('lists all the methods, the list’s then the ones defined, Not sure last', () => {
    const ids = allResearchTypes().map((t) => t.id)
    expect(ids.slice(0, RESEARCH_TYPES.length - 1)).toEqual(RESEARCH_TYPES.filter((t) => t.id !== 'unknown').map((t) => t.id))
    expect(ids.at(-1)).toBe('unknown')
  })

  it('lets the researcher define a type: it is offered with the others, read by the AI, and the same name is the same type', () => {
    const before = allResearchTypes().length
    const made = addCustomResearchType('Gift unwrapping', 'Respondents unwrap a gift and say what they feel.')
    expect(made).toMatchObject({ label: 'Gift unwrapping', description: 'Respondents unwrap a gift and say what they feel.', custom: true, device: 'any' })
    expect(allResearchTypes()).toHaveLength(before + 1)
    expect(isResearchTypeId(made.id)).toBe(true)
    expect(researchTypeInfo(made.id).label).toBe('Gift unwrapping')
    expect(addCustomResearchType('  gift   unwrapping ')).toBe(made)
    expect(allResearchTypes().at(-1)?.id).toBe('unknown')
  })
})

describe('the choices of the research method step', () => {
  it('lists the most relevant first, the rest in the table’s order, the types defined, and Not sure last', () => {
    const choices = researchTypeChoices(['churn-exit-interviews', 'jobs-to-be-done'])
    expect(choices.map((c) => c.id).slice(0, 2)).toEqual(['churn-exit-interviews', 'jobs-to-be-done'])
    expect(choices[0].suggested).toBe(true)
    expect(choices.filter((c) => c.suggested)).toHaveLength(1)
    expect(choices.at(-1)?.id).toBe('unknown')
    expect(choices.map((c) => c.id).sort()).toEqual(allResearchTypes().map((t) => t.id).sort())
  })

  it('keeps the table’s order and suggests nothing when nothing was ranked', () => {
    const choices = researchTypeChoices()
    expect(choices.some((c) => c.suggested)).toBe(false)
    expect(choices.map((c) => c.id)).toEqual(allResearchTypes().map((t) => t.id))
    // Not sure is never ranked, and a type that does not exist or is repeated is ignored.
    expect(researchTypeChoices(['unknown', 'nonsense', 'churn-exit-interviews', 'churn-exit-interviews']).map((c) => c.id).slice(0, 2)).toEqual(['churn-exit-interviews', 'concept-testing'])
  })

  it('ranks by rules from what the brief says: a phrase first, then the words of each type, and types defined by the researcher too', () => {
    expect(rankResearchTypes('A packaging test: how the new pack looks on the shelf.')[0]).toBe('packaging-testing')
    expect(rankResearchTypes('Understand why subscribers cancel their subscription and what would keep them.')[0]).toBe('churn-exit-interviews')
    expect(rankResearchTypes('Hello')).toEqual([])
    addCustomResearchType('Wine tasting evenings', 'Respondents taste wines at home and describe the evening.')
    expect(rankResearchTypes('We want people to describe an evening of wines at home')).toContain(allResearchTypes().find((t) => t.label === 'Wine tasting evenings')!.id)
  })
})

describe('Auto names the research method once the data collection mode is chosen', () => {
  const noQuestions = { name: 'Checkout study', goal: 'Understand how people use our new checkout.', questions: [] }
  it('asks the AI, with the brief and the mode, and keeps what it says', async () => {
    const ask = vi.fn(async (_brief: string, _method: string) => 'concept-testing' as const)
    expect(await chooseResearchType(noQuestions, 'ai-interview', ask)).toEqual({ type: 'concept-testing' })
    // research-type-choice says why (since 2026-11-04): the reason comes back with the type, never with unknown.
    expect(await chooseResearchType(noQuestions, 'ai-interview', async () => ({ type: 'concept-testing' as const, reason: 'You want reactions to a new idea' }))).toEqual({ type: 'concept-testing', reason: 'You want reactions to a new idea' })
    expect(await chooseResearchType(noQuestions, 'ai-interview', async () => ({ type: 'unknown' as const, reason: 'x' }))).toEqual({ type: 'unknown' })
    expect(ask.mock.calls[0][0]).toContain('Checkout study')
    // A Not sure the first message was read with is not a named method: the AI is asked again, and a type it names now counts.
    const again = vi.fn(async () => 'usability-testing' as const)
    expect(await chooseResearchType({ ...noQuestions, researchType: 'unknown' }, 'ai-interview', again)).toEqual({ type: 'usability-testing' })
    expect(again).toHaveBeenCalled()
    expect(ask.mock.calls[0][1]).toBe('ai-interview')
  })
  it('does not ask again when the AI already named one while it read the first message', async () => {
    const ask = vi.fn(async () => 'churn-exit-interviews' as const)
    expect(await chooseResearchType({ ...noQuestions, researchType: 'concept-testing' }, 'ai-interview', ask)).toEqual({ type: 'concept-testing' })
    expect(ask).not.toHaveBeenCalled()
  })
  it('ignores a method the AI named that does not fit the mode, and asks again for that mode', async () => {
    const ask = vi.fn(async () => 'jobs-to-be-done' as const)
    expect(await chooseResearchType({ ...noQuestions, researchType: 'churn-exit-interviews' }, 'live-interview', ask)).toEqual({ type: 'jobs-to-be-done' })
    expect(ask).toHaveBeenCalledTimes(1)
  })
  it('names one for a study that starts from questions too (the AI assigns it; nothing is asked of the researcher)', async () => {
    const ask = vi.fn(async () => 'concept-testing' as const)
    const withQuestions = { ...noQuestions, questions: [{ text: 'How do you pay?', kind: 'open-end' as const }] }
    expect(await chooseResearchType(withQuestions, 'ai-interview', ask)).toEqual({ type: 'concept-testing' })
    expect(ask).toHaveBeenCalledTimes(1)
  })
  it('is Custom when no method fits the content', async () => {
    expect(await chooseResearchType({ ...noQuestions, questions: [{ text: 'How do you pay?', kind: 'open-end' as const }] }, 'ai-interview', async () => 'unknown')).toEqual({ type: 'unknown' })
  })
  it('reads the brief by rules when no model answers (only methods of the mode), and is Not sure when they find nothing', async () => {
    const down = async () => {
      throw new Error('daily_limit')
    }
    expect((await chooseResearchType({ ...noQuestions, goal: 'A churn study of the meal kit: why do subscribers cancel?' }, 'ai-interview', down)).type).toBe('churn-exit-interviews')
    expect((await chooseResearchType({ ...noQuestions, goal: 'A churn study of the meal kit: why do subscribers cancel?' }, 'self-paced', down)).type).toBe('unknown')
    expect((await chooseResearchType(noQuestions, 'ai-interview', down)).type).toBe('unknown')
  })
})
