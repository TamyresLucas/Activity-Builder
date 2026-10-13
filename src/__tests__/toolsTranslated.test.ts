import { describe, expect, it, vi } from 'vitest'
import { seedActivityFor } from '../data/seed'
import { createToolRunner, serializeForChat, systemInstructionFor } from '../ai/tools'
import { translatedView } from '../translation'
import type { Activity } from '../types'

const seed = seedActivityFor('ai-interview')
const choiceNumber = seed.questions.findIndex((q) => q.options.length >= 3) + 1
const choice = seed.questions[choiceNumber - 1]
const activity: Activity = {
  ...seed,
  options: { ...seed.options, language: 'en-US', translateTo: 'es-ES' },
  translations: { 'es-ES': { welcomeTitle: 'Bienvenido', questions: { [choice.id]: { text: '¿Cuál?', options: choice.options.map((o) => `es:${o}`) } } } },
}

/** A chat run while the Spanish translation is shown: raw edits go to the default version, wording goes to what is shown. */
const setup = () => {
  const raw = vi.fn()
  const shown = vi.fn()
  const view = translatedView(activity, 'es-ES')
  const run = createToolRunner(() => activity, raw, { getView: () => view, dispatch: shown, name: 'Spanish' }, 'English')
  return { raw, shown, run }
}

describe('chat edits while a translation is shown', () => {
  it('make the structure changes the editor locks in the default language version, and say so', () => {
    const { raw, shown, run } = setup()
    expect(run('add_question', { kind: 'open-end', text: 'New question' })).toMatchObject({ ok: true, appliedTo: 'the English (default language) version' })
    expect(run('delete_question', { number: 1 })).toMatchObject({ ok: true, appliedTo: 'the English (default language) version' })
    expect(run('move_question', { number: 2, to: 1 })).toMatchObject({ ok: true })
    expect(run('change_question_type', { number: choiceNumber, kind: 'open-end' })).toMatchObject({ ok: true })
    expect(raw).toHaveBeenCalledTimes(4)
    expect(shown).not.toHaveBeenCalled()
  })

  it('send wording to the translation and settings to the default version, and report both', () => {
    const { raw, shown, run } = setup()
    const result = run('update_question', { number: choiceNumber, text: 'Nuevo texto', label: 'Nueva etiqueta', ai_context: 'probe' })
    expect(result).toMatchObject({ ok: true, appliedTo: 'the English (default language) version and the Spanish translation' })
    expect(raw).toHaveBeenCalledWith({ type: 'UPDATE_QUESTION', id: choice.id, updates: { label: 'Nueva etiqueta', aiContext: 'probe' } })
    expect(shown).toHaveBeenCalledWith({ type: 'UPDATE_QUESTION', id: choice.id, updates: { text: 'Nuevo texto' } })
  })

  it('ignore probes on a closed question: only open questions can be probed where an AI moderator asks', () => {
    const { raw, run } = setup()
    run('update_question', { number: choiceNumber, follow_ups: 4 })
    expect(raw).not.toHaveBeenCalled()
  })

  it('treat one choice reworded as wording, and any other change to the choices as structure', () => {
    const { raw, shown, run } = setup()
    const shownOptions = choice.options.map((o) => `es:${o}`)
    run('update_question', { number: choiceNumber, options: shownOptions.map((o, i) => (i === 0 ? 'Otra palabra' : o)) })
    expect(shown).toHaveBeenCalledTimes(1)
    expect(raw).not.toHaveBeenCalled()
    run('update_question', { number: choiceNumber, options: [...choice.options, 'A new choice'] })
    expect(raw).toHaveBeenCalledWith({ type: 'UPDATE_QUESTION', id: choice.id, updates: { options: [...choice.options, 'A new choice'] } })
  })

  it('send the welcome and goodbye wording to the translation, and the goal and name to the default version', () => {
    const { raw, shown, run } = setup()
    expect(run('update_summary', { welcome: 'Hola', goal: 'New goal' })).toMatchObject({ ok: true, appliedTo: 'the English (default language) version and the Spanish translation' })
    expect(shown).toHaveBeenCalledWith({ type: 'UPDATE_META', updates: { welcome: 'Hola' } })
    expect(raw).toHaveBeenCalledWith({ type: 'UPDATE_META', updates: { goal: 'New goal' } })
  })
})

describe('chat edits in the default language', () => {
  it('say which version they were made in when the activity has more than one language, and say nothing otherwise', () => {
    const raw = vi.fn()
    expect(createToolRunner(() => activity, raw, null, 'English')('update_question', { number: choiceNumber, text: 'New' })).toMatchObject({ appliedTo: 'the English (default language) version' })
    expect(createToolRunner(() => activity, raw)('update_question', { number: choiceNumber, text: 'New' })).toEqual({ ok: true })
    expect(createToolRunner(() => activity, raw)('add_question', { kind: 'open-end', text: 'x' })).not.toHaveProperty('appliedTo')
  })
})

describe('what the assistant is told', () => {
  it('names the default language and the others, says structure changes are made in the default, and mentions the shown translation', () => {
    const text = systemInstructionFor('ai-interview', { defaultName: 'English', others: ['Spanish'], shown: 'Spanish' })
    expect(text).toMatch(/English \(the default language\) and Spanish/)
    expect(text).toMatch(/ALWAYS made in the English version only/)
    expect(text).toMatch(/looking at the Spanish translation/)
    expect(systemInstructionFor('ai-interview', { defaultName: 'English', others: ['Spanish'], shown: null })).toMatch(/looking at the English version/)
    expect(systemInstructionFor('ai-interview', { defaultName: 'English', others: [], shown: null })).not.toMatch(/more than one language/)
    expect(systemInstructionFor('ai-interview')).not.toMatch(/more than one language/)
  })

  it('is shown the default version, plus the translation when one is shown', () => {
    expect(serializeForChat(activity)).toBe(serializeForChat(activity, activity, 'Spanish'))
    const both = serializeForChat(activity, translatedView(activity, 'es-ES'), 'Spanish')
    expect(both).toContain('The Spanish translation the researcher is looking at')
    expect(both).toContain('¿Cuál?')
    expect(both).toContain(choice.text)
  })
})
