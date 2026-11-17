import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { FEATURES } from '../features'
import { seedActivityFor } from '../data/seed'
import { createToolRunner, describeUndo, toolDeclarationsFor } from '../ai/tools'
import { activityReducer, type ActivityState } from '../state/activityReducer'
import type { ActivityAction } from '../state/activityReducer'

const seed = seedActivityFor('ai-interview')

/** A reducer behind the runner, as the app has: the runner dispatches, and its history is the reducer's. */
function setup() {
  let state: ActivityState = { activity: seed, past: [] }
  const dispatch = vi.fn((action: ActivityAction) => {
    state = activityReducer(state, action)
  })
  const run = createToolRunner(() => state.activity, dispatch, null, null, () => state.past[state.past.length - 1])
  return { run, dispatch, state: () => state }
}

describe('the chat assistant can undo the last change that can be undone', () => {
  it('is one of the tools the assistant is given', () => {
    expect(toolDeclarationsFor('ai-interview').some((d) => d.name === 'undo_last_change')).toBe(true)
  })

  it('brings back a question it deleted in this run, and says which', () => {
    const { run, state } = setup()
    const text = seed.questions[1].text
    expect(run('delete_question', { number: 2 })).toMatchObject({ ok: true })
    expect(state().activity.questions).toHaveLength(seed.questions.length - 1)
    const out = run('undo_last_change', {})
    expect(out).toMatchObject({ ok: true })
    expect(String(out.undone)).toContain('Restored the deleted question 2')
    expect(String(out.undone)).toContain(text.slice(0, 20))
    expect(state().activity.questions.map((q) => q.id)).toEqual(seed.questions.map((q) => q.id))
  })

  it('undoes a change made earlier, from the app’s own history', () => {
    // The researcher deleted the first question by hand: the runner has done nothing yet.
    let state: ActivityState = activityReducer({ activity: seed, past: [] }, { type: 'DELETE_QUESTION', id: seed.questions[0].id })
    const dispatch = vi.fn((action: ActivityAction) => {
      state = activityReducer(state, action)
    })
    const run = createToolRunner(() => state.activity, dispatch, null, null, () => state.past[state.past.length - 1])
    const out = run('undo_last_change', {})
    expect(out).toMatchObject({ ok: true })
    expect(String(out.undone)).toContain('Restored the deleted question 1')
    expect(dispatch).toHaveBeenCalledWith({ type: 'UNDO' })
    expect(state.activity.questions).toHaveLength(seed.questions.length)
  })

  it('moves back a question that was moved, and changes a type back', () => {
    const { run, state } = setup()
    run('move_question', { number: 1, to: 3 })
    expect(String(run('undo_last_change', {}).undone)).toBe('Put the questions back in their earlier order.')
    expect(state().activity.questions.map((q) => q.id)).toEqual(seed.questions.map((q) => q.id))
    const open = seed.questions.findIndex((q) => q.kind === 'open-end') + 1
    run('change_question_type', { number: open, kind: 'rating' })
    expect(String(run('undo_last_change', {}).undone)).toContain(`question ${open} back to`)
    expect(state().activity.questions[open - 1].kind).toBe('open-end')
  })

  it('says there is nothing to undo for any other change, and does not touch the study', () => {
    const { run, dispatch, state } = setup()
    run('update_question', { number: 1, text: 'A different wording of the first question.' })
    dispatch.mockClear()
    const out = run('undo_last_change', {})
    expect(out).toMatchObject({ ok: false })
    expect(String(out.error)).toContain('only deleting, moving or retyping')
    expect(dispatch).not.toHaveBeenCalled()
    expect(state().activity.questions[0].text).toBe('A different wording of the first question.')
  })

  it('describes what an undo took back', () => {
    const fewer = { ...seed, questions: seed.questions.slice(1) }
    expect(describeUndo(fewer, seed)).toContain('Restored the deleted question 1')
  })
})

// The chat's undo is off in the prototype (Zolin, 2026-11-17): the tests above run with it on, as it will be once the study has saved versions.
beforeAll(() => { FEATURES.chatUndo = true })
afterAll(() => { FEATURES.chatUndo = false })
