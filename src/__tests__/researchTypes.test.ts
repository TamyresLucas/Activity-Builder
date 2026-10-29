import { describe, expect, it, vi } from 'vitest'
import { buildActivity, confirmedSettingsText, type Proposal } from '../ai/intake'
import { createToolRunner } from '../ai/tools'
import { creationSummary } from '../creationSummary'
import { blankQuestion, seedActivity, seedActivityFor } from '../data/seed'
import { DEFAULT_OPTIONS, otherLanguage } from '../options'
import { allFindings } from '../quality/evaluate'
import { chooseResearchType } from '../intake/researchType'
import { RESEARCH_TYPES, TYPE_TEMPLATES, addCustomResearchType, allResearchTypes, applyDevices, detectResearchType, deviceReason, isResearchTypeId, rankResearchTypes, researchTypeChoices, researchTypeInfo, researchTypeSummary } from '../researchTypes'
import { activityReducer, type ActivityAction, type ActivityState } from '../state/activityReducer'
import type { Activity } from '../types'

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

describe('the research method table (docs/research-types.md)', () => {
  it('has the 14 rows of the Use Cases table, ending with the unknown case', () => {
    expect(RESEARCH_TYPES).toHaveLength(14)
    expect(RESEARCH_TYPES.at(-1)?.id).toBe('unknown')
    expect(new Set(RESEARCH_TYPES.map((t) => t.id)).size).toBe(14)
  })
  it('carries each row’s device restriction and excluded types', () => {
    expect(researchTypeInfo('packaging').device).toBe('mobile')
    expect(researchTypeInfo('usability').device).toBe('desktop')
    expect(researchTypeInfo('concept').device).toBe('any')
    for (const id of ['usability', 'website-journey', 'digital-shop-along'] as const) expect(researchTypeInfo(id).excludes).toEqual([])
    for (const t of RESEARCH_TYPES.filter((t) => t.device !== 'desktop')) expect(t.excludes).toEqual(['screen-recording'])
    expect(RESEARCH_TYPES.filter((t) => t.device === 'mobile').map((t) => t.id).sort()).toEqual(['ethnography-shop-along', 'in-home', 'packaging', 'unboxing'])
    expect(researchTypeInfo('unknown').suited).toEqual(['open-ended'])
  })
  it('says what a type sets, in one line', () => {
    expect(researchTypeSummary('packaging')).toBe('Devices: mobile only. Suited to open-ended, closed-ended questions. no screen recording. Useful: stimuli, camera flip.')
    expect(deviceReason('concept')).toBeNull()
    expect(deviceReason('usability')).toBe('Set by the research method: Usability / Prototype Testing is desktop only.')
  })
})

describe('devices follow the research method', () => {
  it('a mobile-only type switches Computer off; a desktop-only one switches Mobile off', () => {
    expect(applyDevices(DEFAULT_OPTIONS, undefined, 'packaging')).toMatchObject({ computer: false, mobile: true })
    expect(applyDevices(DEFAULT_OPTIONS, undefined, 'usability')).toMatchObject({ computer: true, mobile: false })
  })
  it('an unrestricted type leaves the devices alone, except to give back what the earlier type switched off', () => {
    const custom = { ...DEFAULT_OPTIONS, computer: false }
    expect(applyDevices(custom, undefined, 'concept')).toBe(custom)
    expect(applyDevices(custom, 'concept', 'churn')).toBe(custom)
    expect(applyDevices(applyDevices(DEFAULT_OPTIONS, undefined, 'packaging'), 'packaging', 'concept')).toMatchObject({ computer: true, mobile: true })
  })
})

describe('detecting the research method by rules', () => {
  it('names a type only when exactly one type’s wording is present', () => {
    expect(detectResearchType('We want a packaging test of the new snack bag')).toBe('packaging')
    expect(detectResearchType('Usability testing of our checkout prototype')).toBe('usability')
    expect(detectResearchType('A churn study: why do subscribers cancel?')).toBe('churn')
    expect(detectResearchType('An unboxing of the starter kit')).toBe('unboxing')
    expect(detectResearchType('Digital shop-a-long on our store')).toBe('digital-shop-along')
    expect(detectResearchType('Understand why subscribers stay with the meal kit service')).toBeUndefined()
    expect(detectResearchType('Packaging test and ad testing for the launch')).toBeUndefined()
  })
})

describe('building a study sets its research method', () => {
  it('uses the AI’s type, tags it Inferred and applies the device restriction', () => {
    const a = buildActivity(proposal({ researchType: 'packaging' }), 'ai-interview', 'P')
    expect(a.researchType).toBe('packaging')
    expect(a.inferredResearchType).toBe(true)
    expect(a.options).toMatchObject({ computer: false, mobile: true })
  })
  it('reads the type by rules from the brief when the AI named none, and falls back to Not sure when nothing is clear', () => {
    expect(buildActivity(proposal({ name: 'Usability test of the checkout' }), 'ai-interview', 'P').researchType).toBe('usability')
    const none = buildActivity(proposal({ name: 'Subscriber study', goal: 'Understand why subscribers stay.', questions: [] }), 'ai-interview', 'P')
    expect(none.researchType).toBe('unknown')
    expect(none.inferredResearchType).toBe(true)
  })
  it('the type is mandatory for an AI-led interview: the researcher’s pick wins and is no longer Inferred, even Not sure', () => {
    const picked = buildActivity(proposal({ researchType: 'concept' }), 'ai-interview', 'P', { language: 'en-US', researchType: 'packaging' }, 'as-written')
    expect(picked.researchType).toBe('packaging')
    expect(picked.inferredResearchType).toBeUndefined()
    expect(picked.options).toMatchObject({ computer: false, mobile: true })
    const notSure = buildActivity(proposal({ researchType: 'concept' }), 'ai-interview', 'P', { language: 'en-US', researchType: 'unknown' }, 'as-written')
    expect(notSure.researchType).toBe('unknown')
    expect(notSure.inferredResearchType).toBeUndefined()
  })
  it('the confirmed settings read back the research method as the researcher’s message', () => {
    expect(confirmedSettingsText({ language: 'en-US', researchType: 'packaging', recordVideo: true })).toBe('* Research method: Packaging Testing\n* Default language: English\n* Record audio and video')
  })
  it('keeps the AI’s "unknown" and applies no device restriction', () => {
    const a = buildActivity(proposal({ researchType: 'unknown' }), 'ai-interview', 'P')
    expect(a.researchType).toBe('unknown')
    expect(a.options).toMatchObject({ computer: true, mobile: true })
  })
  it('every method has a research method, and the devices follow it only where the method has devices', () => {
    const selfPaced = buildActivity(proposal({ researchType: 'packaging' }), 'self-paced', 'P')
    expect(selfPaced.researchType).toBe('packaging')
    expect(selfPaced.inferredResearchType).toBe(true)
    expect(selfPaced.options).toMatchObject({ computer: true, mobile: true })
    expect(buildActivity(proposal({ researchType: 'concept' }), 'live-interview', 'P').researchType).toBe('concept')
    expect(buildActivity(proposal({}), 'live-interview', 'P').researchType).toBe('unknown')
  })
  it('keeps the type whatever the method: every type is available for every method', () => {
    expect(buildActivity(proposal({ researchType: 'usability' }), 'self-paced', 'P').researchType).toBe('usability')
    expect(buildActivity(proposal({ researchType: 'usability' }), 'ai-interview', 'P').researchType).toBe('usability')
    expect(buildActivity(proposal({}), 'self-paced', 'P', { language: 'en-US', researchType: 'usability' }, 'as-written').researchType).toBe('usability')
  })
  it('is the same in Manual and Auto: questions are never changed by it', () => {
    const manual = buildActivity(proposal({ researchType: 'concept' }), 'ai-interview', 'P', undefined, 'as-written')
    expect(manual.researchType).toBe('concept')
    expect(manual.questions.map((q) => q.text)).toEqual(['What is your first impression of this pack?'])
  })
})

describe('choosing a research method', () => {
  const state = (a: Activity): ActivityState => ({ activity: a, past: [] })
  it('choosing one makes it the researcher’s own; a thumbs up keeps the AI’s and drops the tag', () => {
    const a = { ...seedActivity(), researchType: 'concept' as const, inferredResearchType: true }
    expect(activityReducer(state(a), { type: 'UPDATE_META', updates: { researchType: 'churn' } }).activity.inferredResearchType).toBeUndefined()
    const kept = activityReducer(state(a), { type: 'UPDATE_META', updates: { inferredResearchType: undefined } }).activity
    expect(kept.researchType).toBe('concept')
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
    const f = allFindings(withKind('packaging')).find((x) => x.rule === 'QLT-RT')
    expect(f?.severity).toBe('warning')
    expect(f?.target).toBe('s')
    expect(f?.headline).toBe('A Screen recorded study question doesn’t suit Packaging Testing.')
    expect(rules(withKind('unknown'))).toContain('QLT-RT')
  })
  it('QLT-RT is quiet for a desktop type, with no type, and for questions the type allows', () => {
    expect(rules(withKind('usability'))).not.toContain('QLT-RT')
    expect(rules(withKind(undefined))).not.toContain('QLT-RT')
    const open = { ...withKind('packaging'), questions: [{ ...blankQuestion('open-end'), id: 'o', text: 'What is your first impression of this pack?', aiContext: 'Listen for the first reaction.' }] }
    expect(rules(open)).not.toContain('QLT-RT')
  })
  it('QLT-DEV warns when a screen recording question has no computer to run on', () => {
    expect(allFindings(withKind('usability', { computer: false })).find((x) => x.rule === 'QLT-DEV')?.severity).toBe('warning')
    expect(rules(withKind('usability', { computer: true }))).not.toContain('QLT-DEV')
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
    expect(call('update_summary', { research_type: 'packaging' }).ok).toBe(true)
    expect(get().researchType).toBe('packaging')
    expect(get().options.computer).toBe(false)
    expect(get().inferredResearchType).toBeUndefined()
  })
  it('refuses an unknown type, and sets any other on any method', () => {
    expect(run(seedActivity()).call('update_summary', { research_type: 'astrology' }).ok).toBe(false)
    const set = run(seedActivityFor('self-paced'))
    expect(set.call('update_summary', { research_type: 'usability' }).ok).toBe(true)
    expect(set.get().researchType).toBe('usability')
  })
  it('sets a type on any method that can do it, leaving the devices alone where the method has none', () => {
    const { call, get } = run(seedActivityFor('self-paced'))
    expect(call('update_summary', { research_type: 'concept' }).ok).toBe(true)
    expect(get().researchType).toBe('concept')
    expect(get().options).toMatchObject({ computer: true, mobile: true })
  })
})

describe('what the AI says on landing', () => {
  const a = { name: 'Pack study', method: 'ai-interview' as const, options: DEFAULT_OPTIONS, questions: [] }
  it('says which type it read when it chose it, and that it can be changed', () => {
    const inferred = { ...a, researchType: 'packaging' as const, inferredResearchType: true }
    expect(creationSummary(inferred, 'your notes', null)).toContain('I read this as Packaging Testing. You can change the research method in Settings.')
    expect(creationSummary(inferred, 'your notes', { wroteBrief: false, fromProject: [] })).toContain('I read this as Packaging Testing.')
  })
  it('says when no type fits, and says nothing when the researcher picked it or none was set', () => {
    expect(creationSummary({ ...a, researchType: 'unknown', inferredResearchType: true }, 'your notes', null)).toContain('open-ended')
    expect(creationSummary({ ...a, researchType: 'packaging' }, 'your notes', null)).not.toContain('research method')
    expect(creationSummary({ ...a }, 'your notes', null)).not.toContain('research method')
  })
})

describe('translating is on by default when there is a second language', () => {
  it('new studies translate into the other language, and the default language is the written one', () => {
    expect(DEFAULT_OPTIONS.translateTo).toBe('es-ES')
    expect(otherLanguage('en-US')).toBe('es-ES')
    expect(otherLanguage('es-ES')).toBe('en-US')
    const a = buildActivity(proposal(), 'ai-interview', 'P')
    expect(a.options).toMatchObject({ language: 'en-US', defaultLanguage: 'en-US', translateTo: 'es-ES' })
  })
  it('follows the language the study is written in, and keeps what the researcher stated', () => {
    const spanish = buildActivity(proposal({ settings: { language: { value: 'es-ES', stated: false } } }), 'ai-interview', 'P')
    expect(spanish.options).toMatchObject({ language: 'es-ES', defaultLanguage: 'es-ES', translateTo: 'en-US' })
    const stated = buildActivity(proposal({ settings: { translateTo: { value: 'none', stated: true } } }), 'ai-interview', 'P')
    expect(stated.options.translateTo).toBe('none')
  })
})

describe('the welcome and goodbye of a new study', () => {
  it('are written to suit the research method when the researcher gave none', () => {
    const a = buildActivity(proposal({ researchType: 'packaging' }), 'ai-interview', 'P')
    expect(a.welcome).toContain('You will look at a package')
    expect(a.welcome).toContain('Please join on your phone.')
    expect(a.goodbye).toContain('your reactions to the packaging')
    expect(a.welcome.length).toBeLessThanOrEqual(500)
  })
  it('keep what the researcher wrote exactly, and write only the missing one', () => {
    const own = 'Hello! We would love your thoughts on this pack.'
    const a = buildActivity(proposal({ researchType: 'packaging', welcome: own }), 'ai-interview', 'P')
    expect(a.welcome).toBe(own)
    expect(a.goodbye).toContain('your reactions to the packaging')
    const both = buildActivity(proposal({ researchType: 'packaging', welcome: own, goodbye: 'Bye now!' }), 'ai-interview', 'P')
    expect([both.welcome, both.goodbye]).toEqual([own, 'Bye now!'])
  })
  it('follow the type the researcher picked, not only the one the AI read', () => {
    const a = buildActivity(proposal({ researchType: 'concept' }), 'ai-interview', 'P', { language: 'en-US', researchType: 'usability' }, 'as-written')
    expect(a.welcome).toContain('You will try out a website or prototype')
    expect(a.welcome).toContain('Please join on a computer.')
  })
})

describe('every research method is available for every method (user, 2026-10-27)', () => {
  it('lists all the types, the table’s then the ones defined, Not sure last', () => {
    const ids = allResearchTypes().map((t) => t.id)
    expect(ids.slice(0, RESEARCH_TYPES.length - 1)).toEqual(RESEARCH_TYPES.filter((t) => t.id !== 'unknown').map((t) => t.id))
    expect(ids.at(-1)).toBe('unknown')
  })

  it('gives every type of the table a template: what such a study asks about', () => {
    for (const t of RESEARCH_TYPES.filter((x) => x.id !== 'unknown')) {
      expect(t.template?.length, t.id).toBeGreaterThanOrEqual(5)
      expect(TYPE_TEMPLATES[t.id as keyof typeof TYPE_TEMPLATES]).toBe(t.template)
    }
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
    const choices = researchTypeChoices(['packaging', 'ad'])
    expect(choices.map((c) => c.id).slice(0, 2)).toEqual(['packaging', 'ad'])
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
    expect(researchTypeChoices(['unknown', 'nonsense', 'ad', 'ad']).map((c) => c.id).slice(0, 2)).toEqual(['ad', 'concept'])
  })

  it('ranks by rules from what the brief says: a phrase first, then the words of each type, and types defined by the researcher too', () => {
    expect(rankResearchTypes('A packaging test of the new snack bag on the shelf.')[0]).toBe('packaging')
    expect(rankResearchTypes('Understand why subscribers cancel their subscription and what would keep them.')[0]).toBe('churn')
    expect(rankResearchTypes('Hello')).toEqual([])
    addCustomResearchType('Wine tasting evenings', 'Respondents taste wines at home and describe the evening.')
    expect(rankResearchTypes('We want people to describe an evening of wines at home')).toContain(allResearchTypes().find((t) => t.label === 'Wine tasting evenings')!.id)
  })
})

describe('Auto names the research method once the method is chosen', () => {
  const brief = { name: 'Checkout study', goal: 'Understand how people use our new checkout.', questions: [{ text: 'How do you pay?', kind: 'open-end' as const }] }
  it('asks the AI, with the brief, and keeps what it says when the method can do it', async () => {
    const ask = vi.fn(async (_brief: string) => 'concept' as const)
    expect(await chooseResearchType(brief, ask)).toEqual({ type: 'concept' })
    expect(ask.mock.calls[0][0]).toContain('How do you pay?')
  })
  it('does not ask again when the AI already named one while it read the first message', async () => {
    const ask = vi.fn(async (_brief: string) => 'churn' as const)
    expect(await chooseResearchType({ ...brief, researchType: 'ad' }, ask)).toEqual({ type: 'ad' })
    expect(ask).not.toHaveBeenCalled()
  })
  it('names the type whatever the method: every type is available for every method', async () => {
    expect(await chooseResearchType(brief, async () => 'usability')).toEqual({ type: 'usability' })
  })
  it('reads the brief by rules when no model answers, and is Not sure when they find nothing', async () => {
    const down = async () => {
      throw new Error('daily_limit')
    }
    expect((await chooseResearchType({ ...brief, goal: 'A packaging test of the new snack bag.' }, down)).type).toBe('packaging')
    expect((await chooseResearchType(brief, down)).type).toBe('unknown')
  })
})
