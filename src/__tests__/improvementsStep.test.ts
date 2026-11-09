import { describe, expect, it } from 'vitest'
import { chosenIds, parseImprovementReply, suggestionsText } from '../intake/improvements'
import { improveWho } from '../intake/improvePlan'
import { buildActivity, type Proposal } from '../ai/intake'
import type { SuggestedChange } from '../types'

const change = (n: number, over: Partial<SuggestedChange> = {}): SuggestedChange => ({ id: `s${n}`, key: `q:${n}:text`, label: `Question ${n}`, original: `Old ${n}`, improved: `New ${n}`, reason: 'Clearer.', size: 'major', ...over })

describe('the answer to "as written, or with these improvements"', () => {
  it.each([
    ['Build as written', { kind: 'asWritten' }],
    ['Build with these improvements', { kind: 'all' }],
    ['as written please', { kind: 'asWritten' }],
    ['keep them as I wrote them', { kind: 'asWritten' }],
    ["don't change anything", { kind: 'asWritten' }],
    ['none', { kind: 'asWritten' }],
    ['all', { kind: 'all' }],
    ['yes, apply them', { kind: 'all' }],
    ['go ahead', { kind: 'all' }],
    ['only 1 and 3', { kind: 'some', numbers: [1, 3] }],
    ['just the first two', { kind: 'some', numbers: [1] }],
    ['1, 2', { kind: 'some', numbers: [1, 2] }],
    ['apply the second', { kind: 'some', numbers: [2] }],
    ['all except 2', { kind: 'some', numbers: [1, 3] }],
    ['everything but 1 and 3', { kind: 'some', numbers: [2] }],
    ['skip 1, 2 and 3', { kind: 'asWritten' }],
  ])('%s', (text, expected) => {
    expect(parseImprovementReply(text, 3)).toEqual(expected)
  })
  it('is null for something else, or an improvement that is not in the list', () => {
    expect(parseImprovementReply('what is a learning objective?', 3)).toBeNull()
    expect(parseImprovementReply('only 4', 3)).toBeNull()
    expect(parseImprovementReply('only 0', 3)).toBeNull()
    expect(parseImprovementReply('   ', 3)).toBeNull()
  })
  it('maps a choice to the improvements it keeps', () => {
    const list = [change(1), change(2), change(3)]
    expect(chosenIds({ kind: 'all' }, list)).toBeUndefined()
    expect(chosenIds({ kind: 'asWritten' }, list)).toEqual([])
    expect(chosenIds({ kind: 'some', numbers: [1, 3] }, list)).toEqual(['s1', 's3'])
  })
})

describe('the improvements as the AI says them', () => {
  it('numbers them, shows before and after, and asks before building', () => {
    const text = suggestionsText([change(1, { size: 'minor' }), change(2)])
    expect(text).toContain('I reviewed what you wrote and have 2 suggestions')
    expect(text).toContain('1. Question 1 (small fix)\n   Now: Old 1\n   Suggested: New 1')
    expect(text).toContain('2. Question 2\n')
    expect(text).toContain('as written, or with these improvements')
    expect(text).toContain('“only 1 and 3”')
    expect(suggestionsText([change(1)])).toContain('a suggestion')
  })
})

const proposal = (over: Partial<Proposal> = {}): Proposal => ({
  name: 'Meal kit',
  goal: 'Understand why subscribers cancel.',
  audience: 'US adults.',
  objectives: ['Understand what triggers cancellation.', 'Identify what would bring them back.'],
  questions: [{ text: 'Why did you cancel?', kind: 'open-end' }, { text: 'What would bring you back?', kind: 'open-end' }],
  settings: {},
  intro: '',
  outro: '',
  clarifications: [],
  welcome: 'Hello friend, thanks for joining.',
  ...over,
})

describe('what improve-content is asked to look at when a study is created', () => {
  const study = (p: Proposal) => buildActivity(p, 'ai-interview', 'P')
  it('Manual: everything the researcher brought is only suggested, what the AI wrote is written', () => {
    const p = proposal({ inferredBrief: true, inferredFields: ['objectives'] })
    const a = study(p)
    const who = improveWho(a, p, 'Here are my questions.', 'as-written', false)
    expect(who.silent).toEqual(['objectives'])
    expect(who.record).toEqual([])
    expect(who.suggest).toEqual(['goal', ...a.questions.map((q) => `q:${q.id}`), 'welcome'])
  })
  it('Auto: what the researcher brought is improved and recorded', () => {
    const p = proposal()
    const who = improveWho(study(p), p, '', 'review', false)
    expect(who.suggest).toEqual([])
    expect(who.record).toContain('goal')
    expect(who.record).toContain('welcome')
  })
  it('suggests nothing when they said to build as written, or when the study came from a template', () => {
    const p = proposal()
    expect(improveWho(study(p), p, 'Build them exactly as written.', 'as-written', false).suggest).toEqual([])
    expect(improveWho(study(p), proposal({ asWritten: true }), '', 'as-written', false).suggest).toEqual([])
    const blank = proposal({ questions: [] })
    const who = improveWho(study(blank), blank, '', 'as-written', true)
    expect(who.suggest).toEqual([])
    expect(who.record).toEqual([])
  })
  it('does not review again the questions the AI drafted in the chat, only the researcher\'s own', () => {
    const p = proposal({ questions: [{ text: 'Why did you cancel?', kind: 'open-end' }, { text: 'What would bring you back?', kind: 'open-end', byAssistant: true }] })
    const a = study(p)
    const who = improveWho(a, p, 'Draft the questions.', 'as-written', false)
    expect(who.suggest).toContain(`q:${a.questions[0].id}`)
    expect([...who.suggest!, ...who.record, ...who.silent]).not.toContain(`q:${a.questions[1].id}`)
    const auto = improveWho(a, p, '', 'review', false)
    expect([...auto.suggest!, ...auto.record, ...auto.silent]).not.toContain(`q:${a.questions[1].id}`)
  })
  it('treats objectives picked from the AI\'s draft as the AI\'s: written, not suggested', () => {
    const p = proposal({ objectivesPicked: true })
    const who = improveWho(study(p), p, '', 'as-written', false)
    expect(who.silent).toContain('objectives')
    expect(who.suggest).not.toContain('objectives')
  })
  it('never leaves fewer than two learning objectives: the AI writes the others', () => {
    const p = proposal({ objectives: ['Understand what triggers cancellation.'] })
    expect(improveWho(study(p), p, '', 'as-written', false).silent).toContain('objectives')
  })
})
