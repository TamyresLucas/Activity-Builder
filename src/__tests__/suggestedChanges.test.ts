import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../ai/askJson', () => ({ askJson: vi.fn() }))
import { askJson } from '../ai/askJson'
import { improveContent } from '../ai/improve'
import { createToolRunner, serializeForChat } from '../ai/tools'
import { blankQuestion, seedActivity } from '../data/seed'
import { activityReducer } from '../state/activityReducer'
import { applyAndRecord, applySuggestions } from '../suggestions'
import type { Activity } from '../types'

const study = (): Activity => ({
  ...seedActivity(),
  method: 'ai-interview',
  goal: 'We want to know how students use the new library and what would make it better for them.',
  audienceDescription: 'US students who used the library this semester.',
  welcome: 'Hi! A few questions about campus. Taking part is voluntary, answers are confidential and the call is recorded.',
  goodbye: 'Thanks for your time and your answers!',
  learningObjectives: [
    { id: 'o1', text: 'Understand how students use the library.' },
    { id: 'o2', text: 'Identify improvements students want.' },
  ],
  questions: [
    { ...blankQuestion('open-end'), id: 'a', text: 'What do you like about the library?', aiContext: 'Listen for what drives satisfaction and probe for examples.', objectiveId: 'o1' },
    { ...blankQuestion('select-one'), id: 'b', text: 'Which improvement matters most?', options: ['Longer hours', 'more seating', 'Better kit'], aiContext: 'Note the choice and probe for why.', objectiveId: 'o2' },
    { ...blankQuestion('open-end'), id: 'c', text: 'What are your favorite things about the library?', aiContext: 'Listen for what drives satisfaction and probe for examples.', objectiveId: 'o1' },
  ],
  improvements: undefined,
  suggestedChanges: undefined,
})

const reply = (over: Record<string, unknown>) => vi.mocked(askJson).mockResolvedValue({ goal: null, objectives: null, welcome: null, goodbye: null, questions: [], combine: [], ...over } as never)
beforeEach(() => vi.mocked(askJson).mockReset())

describe('minor changes are applied, major ones wait for the researcher (Auto)', () => {
  it('applies a minor change to the researcher’s words and holds a major one', async () => {
    reply({
      questions: [
        { n: 1, text: 'What do you like most about the library?', options: null, reason: 'Clearer wording.', size: 'major' },
        { n: 2, text: null, options: ['Longer hours', 'More seating', 'Better kit'], reason: 'Capital letter.', size: 'minor' },
      ],
    })
    const out = await improveContent(study(), { record: ['q:a', 'q:b'], silent: [] })
    expect(out.questions[0].text).toBe('What do you like about the library?')
    expect(out.questions[1].options).toEqual(['Longer hours', 'More seating', 'Better kit'])
    expect(out.suggestedChanges).toHaveLength(1)
    expect(out.suggestedChanges![0]).toMatchObject({ key: 'q:a:text', label: 'Question 1', size: 'major', original: 'What do you like about the library?', improved: 'What do you like most about the library?' })
  })
  it('holds a change with no size, as major', async () => {
    reply({ questions: [{ n: 1, text: 'What do you like most about the library?', options: null, reason: 'x' }] })
    const out = await improveContent(study(), { record: ['q:a'], silent: [] })
    expect(out.questions[0].text).toBe('What do you like about the library?')
    expect(out.suggestedChanges?.[0].size).toBe('major')
  })
  it('writes the AI’s own words whatever the size', async () => {
    reply({ questions: [{ n: 1, text: 'What do you like most about the library?', options: null, reason: 'x', size: 'major' }] })
    const out = await improveContent(study(), { record: [], silent: ['q:a'] })
    expect(out.questions[0].text).toBe('What do you like most about the library?')
    expect(out.suggestedChanges).toBeUndefined()
  })
  it('only suggests, even a minor change, for what the researcher wrote when asked to', async () => {
    reply({
      goal: { text: 'Understand how satisfied students are with the new campus facilities and which improvements matter most to them, so the university can prioritize its next investments in them.', reason: 'Says why it matters.', size: 'major' },
      questions: [{ n: 2, text: null, options: ['Longer hours', 'More seating', 'Better kit'], reason: 'Capital letter.', size: 'minor' }],
    })
    const a = study()
    const out = await improveContent(a, { record: [], silent: [], suggest: ['goal', 'q:b'] })
    expect(out.goal).toBe(a.goal)
    expect(out.questions[1].options).toEqual(a.questions[1].options)
    expect(out.suggestedChanges?.map((s) => s.key).sort()).toEqual(['goal', 'q:b:options'])
    expect(out.improvements).toBeUndefined()
  })
})

describe('two questions that ask for the same thing', () => {
  const combine = { n: 1, with: 3, text: 'What do you like most about the library?', reason: 'Both ask what they like.' }
  it('are suggested as one question, always as a major change, and only when both are the researcher’s', async () => {
    reply({ combine: [combine] })
    const out = await improveContent(study(), { record: ['q:a', 'q:c'], silent: [] })
    expect(out.suggestedChanges).toHaveLength(1)
    expect(out.suggestedChanges![0]).toMatchObject({ key: 'combine:a:c', label: 'Questions 1 and 3', size: 'major', improved: 'What do you like most about the library?' })
    expect(out.questions).toHaveLength(3)
    reply({ combine: [combine] })
    expect((await improveContent(study(), { record: ['q:a'], silent: ['q:c'] })).suggestedChanges).toBeUndefined()
  })
  it('ignores a combine that names the same question twice, goes backwards or reuses a question', async () => {
    reply({ combine: [{ ...combine, with: 1 }, { ...combine, n: 3, with: 1 }, { ...combine, n: 5 }, combine, { n: 1, with: 2, text: 'What do you like most about the library?', reason: 'x' }] })
    const out = await improveContent(study(), { record: ['q:a', 'q:b', 'q:c'], silent: [] })
    expect(out.suggestedChanges?.map((s) => s.key)).toEqual(['combine:a:c'])
  })
})

describe('what the researcher answers', () => {
  const held = async () => {
    reply({
      questions: [{ n: 1, text: 'What do you like most about the library?', options: null, reason: 'Clearer.', size: 'major' }, { n: 2, text: null, options: ['Longer hours', 'More seating', 'Better kit'], reason: 'Capital.', size: 'major' }],
      combine: [{ n: 1, with: 3, text: 'What do you like most about the library?', reason: 'Both ask what they like.' }],
    })
    return improveContent(study(), { record: [], silent: [], suggest: ['q:a', 'q:b', 'q:c'] })
  }
  it('applies all of them, the combine first (a wording change written for the old text of a joined question is left out), and clears the list', async () => {
    const { activity, applied } = applySuggestions(await held())
    expect(applied.map((s) => s.key).sort()).toEqual(['combine:a:c', 'q:b:options'])
    expect(activity.questions.map((q) => q.id)).toEqual(['a', 'b'])
    expect(activity.questions[0].text).toBe('What do you like most about the library?')
    expect(activity.questions[0].objectiveId).toBe('o1')
    expect(activity.questions[1].options).toEqual(['Longer hours', 'More seating', 'Better kit'])
    expect(activity.suggestedChanges).toBeUndefined()
  })
  it('applies only the ones named and drops the rest', async () => {
    const a = await held()
    const second = a.suggestedChanges!.find((s) => s.key === 'q:b:options')!
    const { activity, applied } = applySuggestions(a, [second.id])
    expect(applied.map((s) => s.key)).toEqual(['q:b:options'])
    expect(activity.questions).toHaveLength(3)
    expect(activity.questions[0].text).toBe('What do you like about the library?')
    expect(activity.suggestedChanges).toBeUndefined()
  })
  it('never overwrites what the researcher wrote in the meantime', async () => {
    const a = await held()
    const edited = { ...a, questions: a.questions.map((q) => (q.id === 'a' ? { ...q, text: 'My own wording of this question?' } : q)) }
    const { activity } = applySuggestions(edited)
    expect(activity.questions[0].text).toBe('My own wording of this question?')
  })
  it('works through the reducer: applying can be undone, dismissing changes nothing', async () => {
    const a = await held()
    const applied = activityReducer({ activity: a, past: [] }, { type: 'APPLY_SUGGESTIONS' })
    expect(applied.activity.questions).toHaveLength(2)
    expect(activityReducer(applied, { type: 'UNDO' }).activity.questions).toHaveLength(3)
    const dismissed = activityReducer({ activity: a, past: [] }, { type: 'DISMISS_SUGGESTIONS' })
    expect(dismissed.activity.suggestedChanges).toBeUndefined()
    expect(dismissed.activity.questions).toEqual(a.questions)
  })
})

describe('the chat assistant applies the suggested improvements the researcher accepts', () => {
  const withSuggestions = async () => {
    reply({
      questions: [{ n: 1, text: 'What do you like most about the library?', options: null, reason: 'Clearer.', size: 'major' }, { n: 2, text: null, options: ['Longer hours', 'More seating', 'Better kit'], reason: 'Capital.', size: 'major' }],
    })
    return improveContent(study(), { record: [], silent: [], suggest: ['q:a', 'q:b'] })
  }
  const setup = async () => {
    let state = { activity: await withSuggestions(), past: [] as Activity[] }
    const dispatch = vi.fn((action: Parameters<typeof activityReducer>[1]) => {
      state = activityReducer(state, action)
    })
    return { run: createToolRunner(() => state.activity, dispatch, null, null, () => state.past[state.past.length - 1]), state: () => state, dispatch }
  }

  it('is told about them, numbered, so it can map "only the first" to a number', async () => {
    const text = serializeForChat((await setup()).state().activity)
    expect(text).toContain('Suggested improvements waiting for the researcher')
    expect(text).toContain('1. Question 1 (major): "What do you like about the library?" -> "What do you like most about the library?"')
    expect(text).toContain('2. Question 2: answer options (major)')
  })
  it('applies the ones named and drops the rest', async () => {
    const { run, state } = await setup()
    const out = run('apply_improvements', { numbers: [2] })
    expect(out).toMatchObject({ ok: true })
    expect(state().activity.questions[1].options).toEqual(['Longer hours', 'More seating', 'Better kit'])
    expect(state().activity.questions[0].text).toBe('What do you like about the library?')
    expect(state().activity.suggestedChanges).toBeUndefined()
  })
  it('applies all of them when the researcher accepts everything', async () => {
    const { run, state } = await setup()
    expect(run('apply_improvements', { all: true })).toMatchObject({ ok: true })
    expect(state().activity.questions[0].text).toBe('What do you like most about the library?')
  })
  it('does nothing without numbers or all, and says so; and has nothing to apply once answered', async () => {
    const { run, dispatch, state } = await setup()
    expect(run('apply_improvements', {})).toMatchObject({ ok: false })
    expect(run('apply_improvements', { numbers: [9] })).toMatchObject({ ok: false })
    expect(dispatch).not.toHaveBeenCalled()
    expect(run('dismiss_improvements', {})).toMatchObject({ ok: true })
    expect(state().activity.suggestedChanges).toBeUndefined()
    expect(state().activity.questions[0].text).toBe('What do you like about the library?')
    expect(run('apply_improvements', { all: true })).toMatchObject({ ok: false })
  })
  it('says undo is not available in the first release, and offers to make the change back by hand (Zolin, 2026-11-17)', async () => {
    const { run } = await setup()
    run('apply_improvements', { all: true })
    const out = run('undo_last_change', {}) as { ok: boolean; error: string }
    expect(out.ok).toBe(false)
    expect(out.error).toMatch(/not available/)
    expect(out.error).toMatch(/by hand/)
  })
  it('can be undone, once the chat has undo again', async () => {
    const { FEATURES } = await import('../features')
    FEATURES.chatUndo = true
    const { run, state } = await setup()
    run('apply_improvements', { all: true })
    expect(run('undo_last_change', {})).toMatchObject({ ok: true })
    FEATURES.chatUndo = false
    expect(state().activity.questions[0].text).toBe('What do you like about the library?')
  })
})

describe('who wrote it decides the size, over the model’s', () => {
  it('applies a change to what the AI wrote as a minor one, even when the model calls it major', async () => {
    reply({
      goal: { text: 'Understand how satisfied students are with the new campus facilities and which improvements matter most to them, so the university can prioritize its next investments in them.', reason: 'Says why.', size: 'major' },
      questions: [{ n: 1, text: 'What do you like most about the library?', options: null, reason: 'Clearer.', size: 'major' }],
    })
    const a = study()
    const ai: Activity = { ...a, inferred: ['goal'], questions: a.questions.map((q) => (q.id === 'a' ? { ...q, inferred: ['text'] } : q)) }
    const out = await improveContent(ai, { record: ['goal', 'q:a'], silent: [] })
    expect(out.goal).not.toBe(a.goal)
    expect(out.questions[0].text).toBe('What do you like most about the library?')
    expect(out.suggestedChanges).toBeUndefined()
  })
  it('holds a change to a welcome the researcher gave as a major one, even when the model calls it minor', async () => {
    reply({ welcome: { text: 'Hello! A few questions about campus. Taking part is voluntary, answers are confidential and the call is recorded.', reason: 'Warmer.', size: 'minor' } })
    const out = await improveContent(study(), { record: ['welcome'], silent: [] })
    expect(out.welcome).toBe(study().welcome)
    expect(out.suggestedChanges?.[0]).toMatchObject({ key: 'welcome', size: 'major' })
  })
  it('applies a welcome the AI wrote as a minor one', async () => {
    reply({ welcome: { text: 'Hello! A few questions about campus. Taking part is voluntary, answers are confidential and the call is recorded.', reason: 'Warmer.', size: 'major' } })
    const out = await improveContent({ ...study(), inferred: ['welcome'] }, { record: ['welcome'], silent: [] })
    expect(out.welcome).toContain('Hello!')
    expect(out.suggestedChanges).toBeUndefined()
  })
  it('follows the model once the researcher has confirmed or edited it (it left the list)', async () => {
    reply({ questions: [{ n: 1, text: 'What do you like most about the library?', options: null, reason: 'Clearer.', size: 'major' }] })
    const out = await improveContent(study(), { record: ['q:a'], silent: [] })
    expect(out.questions[0].text).toBe('What do you like about the library?')
    expect(out.suggestedChanges?.[0].size).toBe('major')
  })
})

describe('Improve it on landing', () => {
  it('applies what is held and records it, so the Inferred tag can revert it; a combine is applied but not recorded', () => {
    const held: Activity = {
      ...study(),
      suggestedChanges: [
        { id: 's1', key: 'q:a:text', label: 'Question 1', original: 'What do you like about the library?', improved: 'What do you like most about the library?', reason: 'Clearer.', size: 'major' },
        { id: 's2', key: 'combine:a:c', label: 'Questions 1 and 3', original: 'What do you like about the library?\nWhat are your favorite things about the library?', improved: 'What do you like most about the library?', reason: 'Same answer.', size: 'major' },
      ],
    }
    const landed = applyAndRecord(held)
    expect(landed.suggestedChanges).toBeUndefined()
    expect(landed.questions.map((q) => q.id)).toEqual(['a', 'b'])
    expect(landed.questions[0].text).toBe('What do you like most about the library?')
    expect(Object.keys(landed.improvements ?? {}).some((k) => k.startsWith('combine:'))).toBe(false)
    // Nothing held: the study lands as it is.
    const plain = study()
    expect(applyAndRecord(plain)).toBe(plain)
  })

  it('records a change it applies with the researcher\'s words', () => {
    const held: Activity = { ...study(), suggestedChanges: [{ id: 's1', key: 'goal', label: 'Research goal', original: study().goal, improved: 'Understand how students use the new library, to decide what to improve first.', reason: 'Says why it matters.', size: 'major' }] }
    const landed = applyAndRecord(held)
    expect(landed.goal).toBe('Understand how students use the new library, to decide what to improve first.')
    expect(landed.improvements?.goal).toEqual({ original: study().goal, improved: landed.goal, reason: 'Says why it matters.' })
  })
})


describe('carryReviewed (Build study makes the changes the review showed, Tamy 2026-12-08)', () => {
  it('moves each change onto the built question with the same wording, and drops one whose question is gone', async () => {
    const { carryReviewed } = await import('../suggestions')
    const texts = new Map([['p1', 'How do you feel when you eat chips?'], ['p2', 'Tell me about your snacks.'], ['p3', 'Removed question?']])
    const base = { id: 'x', label: 'Question', original: 'o', improved: 'i', reason: 'r', size: 'major' as const }
    const out = carryReviewed(
      [{ ...base, key: 'q:p1:guidance' }, { ...base, key: 'q:p2:text' }, { ...base, key: 'combine:p1:p2' }, { ...base, key: 'q:p3:text' }, { ...base, key: 'goal' }],
      texts,
      [{ id: 'b2', text: 'Tell me about your snacks.' }, { id: 'b1', text: 'How do you feel when you eat chips?' }],
    )
    expect(out.map((c) => c.key)).toEqual(['q:b1:guidance', 'q:b2:text', 'combine:b1:b2', 'goal'])
  })
})
