import { describe, expect, it, vi } from 'vitest'
import { seedActivityFor } from '../data/seed'
import { STRUCTURE_TOOLS, createToolRunner, systemInstructionFor, toolDeclarationsFor } from '../ai/tools'

const activity = seedActivityFor('ai-interview')
const choice = activity.questions.findIndex((q) => q.options.length >= 2) + 1

describe('the chat assistant in a translation', () => {
  it('is not offered the tools that change the structure, and is told what is locked', () => {
    const names = (t?: string | null) => toolDeclarationsFor('ai-interview', t).map((d) => d.name)
    for (const tool of STRUCTURE_TOOLS) {
      expect(names()).toContain(tool)
      expect(names('Spanish')).not.toContain(tool)
    }
    expect(names('Spanish')).toContain('update_question')
    expect(systemInstructionFor('ai-interview', 'Spanish')).toMatch(/must NOT add, delete, move or retype/)
    expect(systemInstructionFor('ai-interview')).not.toMatch(/translation/)
  })

  it('refuses structure tools even if the model calls them anyway, without changing anything', () => {
    const dispatch = vi.fn()
    const run = createToolRunner(() => activity, dispatch, 'Spanish')
    for (const [tool, args] of [['add_question', { kind: 'open-end', text: 'x' }], ['delete_question', { number: 1 }], ['move_question', { number: 1, to: 2 }], ['change_question_type', { number: 1, kind: 'open-end' }]] as const) {
      expect(run(tool, args)).toMatchObject({ ok: false })
    }
    expect(dispatch).not.toHaveBeenCalled()
  })

  it('lets it reword a question and one choice, but not change settings or the choices themselves', () => {
    const dispatch = vi.fn()
    const run = createToolRunner(() => activity, dispatch, 'Spanish')
    const options = activity.questions[choice - 1].options
    expect(run('update_question', { number: choice, text: 'Nuevo texto' })).toEqual({ ok: true })
    expect(run('update_question', { number: choice, options: options.map((o, i) => (i === 0 ? 'Cambiado' : o)) })).toEqual({ ok: true })
    expect(dispatch).toHaveBeenCalledTimes(2)
    dispatch.mockClear()

    // Settings, and adding, removing or reordering choices, are dropped.
    expect(run('update_question', { number: choice, follow_ups: 4, ai_context: 'x', label: 'y' })).toMatchObject({ ok: false, ignored: ['label', 'follow_ups', 'ai_context'] })
    expect(run('update_question', { number: choice, options: [...options, 'Extra'] })).toMatchObject({ ok: false, ignored: ['options'] })
    expect(run('update_question', { number: choice, options: [...options].reverse() })).toMatchObject({ ok: false, ignored: ['options'] })
    expect(dispatch).not.toHaveBeenCalled()

    // A mixed request applies only the wording and reports what it left alone.
    const mixed = run('update_question', { number: choice, text: 'Texto', follow_ups: 5 })
    expect(mixed).toMatchObject({ ok: true, ignored: ['follow_ups'] })
    expect(dispatch).toHaveBeenCalledTimes(1)
    expect(dispatch.mock.calls[0][0]).toEqual({ type: 'UPDATE_QUESTION', id: activity.questions[choice - 1].id, updates: { text: 'Texto' } })
  })

  it('changes nothing about how it works in the written language', () => {
    const dispatch = vi.fn()
    const run = createToolRunner(() => activity, dispatch)
    expect(run('update_question', { number: choice, follow_ups: 4 })).toEqual({ ok: true })
    expect(run('delete_question', { number: 1 })).toMatchObject({ ok: true })
    expect(dispatch).toHaveBeenCalledTimes(2)
  })
})
