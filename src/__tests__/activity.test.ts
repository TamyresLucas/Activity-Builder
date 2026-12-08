import { describe, expect, it } from 'vitest'
import { createToolRunner } from '../ai/tools'
import { seedActivities, seedActivity, seedActivityFor } from '../data/seed'
import { isKindAvailable } from '../methods'
import { activityReducer, type ActivityAction, type ActivityState } from '../state/activityReducer'
import { NAME_LENGTH, fitName } from '../types'

const fresh = (): ActivityState => ({ activity: seedActivity(), past: [] })

describe('activityReducer', () => {
  it('adds, updates and deletes a question', () => {
    let s = fresh()
    const n = s.activity.questions.length
    s = activityReducer(s, { type: 'ADD_QUESTION' })
    expect(s.activity.questions).toHaveLength(n + 1)
    const id = s.activity.questions[n].id
    s = activityReducer(s, { type: 'UPDATE_QUESTION', id, updates: { text: 'Hi' } })
    expect(s.activity.questions[n].text).toBe('Hi')
    s = activityReducer(s, { type: 'DELETE_QUESTION', id })
    expect(s.activity.questions).toHaveLength(n)
  })

  it('undoes a delete', () => {
    let s = fresh()
    const first = s.activity.questions[0]
    s = activityReducer(s, { type: 'DELETE_QUESTION', id: first.id })
    s = activityReducer(s, { type: 'UNDO' })
    expect(s.activity.questions[0].id).toBe(first.id)
  })

  it('moves a question and keeps others in order', () => {
    let s = fresh()
    const ids = s.activity.questions.map((q) => q.id)
    s = activityReducer(s, { type: 'MOVE_QUESTION', id: ids[0], toIndex: 2 })
    expect(s.activity.questions.map((q) => q.id)).toEqual([ids[1], ids[2], ids[0], ...ids.slice(3)])
  })

  it('ignores duplicate/blank tags and returns the same state for no-ops', () => {
    const s = fresh()
    expect(activityReducer(s, { type: 'ADD_TAG', tag: 'Canada' })).toBe(s)
    expect(activityReducer(s, { type: 'ADD_TAG', tag: '  ' })).toBe(s)
  })

  it('gives choice questions options when switching away from open-end', () => {
    let s = fresh()
    const open = s.activity.questions.find((q) => q.kind === 'open-end')!
    s = activityReducer(s, { type: 'CHANGE_KIND', id: open.id, kind: 'select-one' })
    expect(s.activity.questions.find((q) => q.id === open.id)!.options.length).toBeGreaterThanOrEqual(2)
  })
})

describe('goodbye message', () => {
  it('the sample study has a goodbye message', () => {
    expect(seedActivity().goodbye.length).toBeGreaterThan(0)
  })

  it('UPDATE_META edits it without touching the welcome message', () => {
    const s = fresh()
    const next = activityReducer(s, { type: 'UPDATE_META', updates: { goodbye: 'Bye!' } })
    expect(next.activity.goodbye).toBe('Bye!')
    expect(next.activity.welcome).toBe(s.activity.welcome)
  })

  it('UPDATE_META keeps the files attached to the study, and an emptied list stays a list (so the creation chat\'s names do not come back)', () => {
    const files = [{ name: 'guide.docx', type: 'DOCX', text: 'Q1.' }, { name: 'brief.pdf', type: 'PDF', text: 'Brief.' }]
    const kept = activityReducer(fresh(), { type: 'UPDATE_META', updates: { attachedFiles: files } })
    expect(kept.activity.attachedFiles).toEqual(files)
    const removed = activityReducer(kept, { type: 'UPDATE_META', updates: { attachedFiles: files.filter((f) => f.name !== 'guide.docx') } })
    expect(removed.activity.attachedFiles?.map((f) => f.name)).toEqual(['brief.pdf'])
    expect(activityReducer(removed, { type: 'UPDATE_META', updates: { attachedFiles: [] } }).activity.attachedFiles).toEqual([])
  })
})

describe('Gemini tool runner', () => {
  const setup = () => {
    let state = fresh()
    const dispatch = (a: ActivityAction) => {
      state = activityReducer(state, a)
    }
    return { run: createToolRunner(() => state.activity, dispatch), get: () => state.activity }
  }

  it('lets later calls in one turn see earlier ones', () => {
    const { run, get } = setup()
    const total = get().questions.length
    run('add_question', { kind: 'open-end', text: 'New one' })
    const res = run('update_question', { number: total + 1, text: 'Edited' })
    expect(res.ok).toBe(true)
    expect(get().questions[total].text).toBe('Edited')
  })

  // Context for AI handoff, 2026-12-08: a question the chat added without guidance showed Guidance missing.
  it('gives a probed question the chat adds without guidance the rule-written guidance', () => {
    const { run, get } = setup()
    const total = get().questions.length
    run('add_question', { kind: 'open-end', text: 'What made you cancel?' })
    expect(get().questions[total].aiContext.length).toBeGreaterThanOrEqual(20)
    run('add_question', { kind: 'open-end', text: 'Why?', ai_context: 'Listen for the main reason they give and probe for an example.' })
    expect(get().questions[total + 1].aiContext).toBe('Listen for the main reason they give and probe for an example.')
  })

  it('clamps follow-ups and rejects bad question numbers', () => {
    const { run, get } = setup()
    run('update_question', { number: 1, follow_ups: 99 })
    expect(get().questions[0].followUps).toBe(5)
    expect(run('delete_question', { number: 99 }).ok).toBe(false)
  })

  // Zolin's log review, 2026-11-19: deleting five questions took five calls.
  it('deletes several questions in one call, by their numbers before any is deleted', () => {
    const { run, get } = setup()
    const before = get().questions.map((q) => q.id)
    expect(run('delete_question', { numbers: [1, 3] })).toMatchObject({ ok: true, deleted: 2 })
    expect(get().questions.map((q) => q.id)).toEqual(before.filter((_, i) => i !== 0 && i !== 2))
    // Both fields sent, one empty: only real numbers count.
    expect(run('delete_question', { number: 0, numbers: [1] }).ok).toBe(true)
    expect(run('delete_question', { numbers: [1, 99] }).ok).toBe(false)
    expect(get().questions).toHaveLength(before.length - 3)
  })

  it('lets the AI update the goodbye message', () => {
    const { run, get } = setup()
    expect(run('update_summary', { goodbye: 'See you soon.' }).ok).toBe(true)
    expect(get().goodbye).toBe('See you soon.')
  })

  it('updates summary tags and moves questions', () => {
    const { run, get } = setup()
    run('update_summary', { add_tags: ['UK'], remove_tags: ['Canada'] })
    expect(get().audience).toContain('UK')
    expect(get().audience).not.toContain('Canada')
    const first = get().questions[0].id
    run('move_question', { number: 1, to: 3 })
    expect(get().questions[2].id).toBe(first)
  })
})

describe('switching studies', () => {
  it('loads another study and clears undo history', () => {
    let state = fresh()
    state = activityReducer(state, { type: 'DELETE_QUESTION', id: state.activity.questions[0].id })
    expect(state.past.length).toBe(1)
    const other = seedActivityFor('self-paced')
    state = activityReducer(state, { type: 'LOAD_ACTIVITY', activity: other })
    expect(state.activity).toBe(other)
    expect(state.past).toEqual([])
  })

  it('has one sample study per data collection mode, each valid for its method', () => {
    const all = seedActivities()
    expect(all.map((a) => a.method)).toEqual(['ai-interview', 'self-paced', 'live-interview'])
    for (const a of all) for (const q of a.questions) expect(isKindAvailable(a.method, q.kind)).toBe(true)
  })
})

describe('study name length', () => {
  it('fits a name to 3–50 characters', () => {
    expect(fitName('  Checkout   flow  ')).toBe('Checkout flow')
    expect(fitName('ab')).toBe('')
    expect(fitName('abc')).toBe('abc')
    const long = fitName('Why subscribers stay with us instead of leaving for a cheaper competitor next year')
    expect(long.length).toBeLessThanOrEqual(NAME_LENGTH.max)
    expect(long.endsWith(' ')).toBe(false)
    expect(fitName('x'.repeat(80))).toHaveLength(NAME_LENGTH.max)
  })

  it('applies the limits to every edit, and keeps the old name when the new one is too short', () => {
    const s = fresh()
    const before = s.activity.name
    expect(activityReducer(s, { type: 'UPDATE_META', updates: { name: 'ab' } }).activity.name).toBe(before)
    expect(activityReducer(s, { type: 'UPDATE_META', updates: { name: 'Pilot' } }).activity.name).toBe('Pilot')
    expect(activityReducer(s, { type: 'UPDATE_META', updates: { name: 'y'.repeat(70) } }).activity.name).toHaveLength(NAME_LENGTH.max)
  })
})
