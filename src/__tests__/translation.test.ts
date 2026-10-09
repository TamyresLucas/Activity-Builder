import { describe, expect, it } from 'vitest'
import { seedActivityFor } from '../data/seed'
import { routeAction, translatedView } from '../translation'
import type { Activity } from '../types'

const base = seedActivityFor('ai-interview')
const choice = base.questions.find((q) => q.kind === 'select-one') ?? base.questions[0]
const activity: Activity = {
  ...base,
  options: { ...base.options, language: 'en-US', translateTo: 'es-ES' },
  welcomeTitle: 'Welcome',
  questions: base.questions.map((q) => (q.id === choice.id ? { ...q, text: 'Which one?', options: ['A', 'B', 'C'] } : q)),
  translations: { 'es-ES': { welcomeTitle: 'Bienvenido', questions: { [choice.id]: { text: '¿Cuál?', options: ['Uno', 'Dos', 'Tres'] } } } },
}

describe('the translated view', () => {
  it('swaps in the respondent-facing text and leaves structure and settings alone', () => {
    const view = translatedView(activity, 'es-ES')
    expect(view.welcomeTitle).toBe('Bienvenido')
    expect(view.welcome).toBe(activity.welcome)
    const q = view.questions.find((x) => x.id === choice.id)!
    expect([q.text, q.options]).toEqual(['¿Cuál?', ['Uno', 'Dos', 'Tres']])
    expect(view.questions.map((x) => x.id)).toEqual(activity.questions.map((x) => x.id))
    expect(view.options).toBe(activity.options)
  })

  it('shows the written language for the source language, for no language, and when there is no translation yet', () => {
    expect(translatedView(activity, 'en-US')).toBe(activity)
    expect(translatedView(activity, null)).toBe(activity)
    expect(translatedView(activity, 'fr-FR')).toBe(activity)
  })

  it('ignores translated options that no longer line up with the question', () => {
    const drifted = { ...activity, translations: { 'es-ES': { questions: { [choice.id]: { options: ['Uno'] } } } } }
    expect(translatedView(drifted, 'es-ES').questions.find((x) => x.id === choice.id)!.options).toEqual(['A', 'B', 'C'])
  })
})

describe('edits made while viewing a translation', () => {
  const edit = (updates: object) => routeAction(activity, 'es-ES', { type: 'UPDATE_QUESTION', id: choice.id, updates })

  it('go to the translation, not the written text', () => {
    const [set, ...more] = edit({ text: '¿Cuál prefieres?' })
    expect(more).toEqual([])
    expect(set).toMatchObject({ type: 'PATCH_TRANSLATION', language: 'es-ES' })
    expect((set as { patch: { questions: Record<string, { text: string }> } }).patch.questions[choice.id].text).toBe('¿Cuál prefieres?')
  })

  it('send welcome edits to the translation and other settings to the activity', () => {
    const actions = routeAction(activity, 'es-ES', { type: 'UPDATE_META', updates: { welcome: 'Hola', welcomeMinutes: 3 } })
    expect(actions.map((a) => a.type)).toEqual(['PATCH_TRANSLATION', 'UPDATE_META'])
    expect(actions[1]).toEqual({ type: 'UPDATE_META', updates: { welcomeMinutes: 3 } })
  })

  it('editing an option label changes only the translation', () => {
    const actions = edit({ options: ['Uno', 'Dos!', 'Tres'] })
    expect(actions.map((a) => a.type)).toEqual(['PATCH_TRANSLATION'])
  })

  it('drops changes to which options exist or their order: the structure is locked', () => {
    expect(edit({ options: ['Uno', 'Nuevo', 'Dos', 'Tres'] })).toEqual([])
    expect(edit({ options: ['Uno', 'Tres'] })).toEqual([])
    expect(edit({ options: ['Tres', 'Uno', 'Dos'] })).toEqual([])
  })

  it('keeps a separate consent form for each language', () => {
    const consent = { name: 'consentimiento.pdf' }
    const actions = routeAction(activity, 'es-ES', { type: 'UPDATE_META', updates: { consentForm: consent } })
    expect(actions.map((a) => a.type)).toEqual(['PATCH_TRANSLATION'])
    const withForm = { ...activity, consentForm: { name: 'consent.pdf' }, translations: { 'es-ES': { ...activity.translations!['es-ES'], consentForm: consent } } }
    expect(translatedView(withForm, 'es-ES').consentForm).toEqual(consent)
    expect(translatedView(withForm, null).consentForm).toEqual({ name: 'consent.pdf' })
    expect(translatedView(activity, 'es-ES').consentForm).toBeUndefined()
  })

  it('pass through unchanged without a translation in view, and for structure and settings', () => {
    const action = { type: 'UPDATE_QUESTION', id: choice.id, updates: { text: 'x' } } as const
    expect(routeAction(activity, null, action)).toEqual([action])
    expect(routeAction(activity, 'en-US', action)).toEqual([action])
    const move = { type: 'MOVE_QUESTION', id: choice.id, toIndex: 0 } as const
    expect(routeAction(activity, 'es-ES', move)).toEqual([move])
    expect(edit({ followUps: 3 })).toEqual([{ type: 'UPDATE_QUESTION', id: choice.id, updates: { followUps: 3 } }])
  })
})

describe('several translation edits in a row', () => {
  it('merge into the translation instead of overwriting each other', async () => {
    const { activityReducer } = await import('../state/activityReducer')
    let state: import('../state/activityReducer').ActivityState = { activity, past: [] }
    // Two edits routed from the same (now stale) activity, as when the chat makes several changes in one turn.
    for (const action of [
      ...routeAction(activity, 'es-ES', { type: 'UPDATE_QUESTION', id: choice.id, updates: { text: 'Uno' } }),
      ...routeAction(activity, 'es-ES', { type: 'UPDATE_META', updates: { welcome: 'Hola' } }),
      ...routeAction(activity, 'es-ES', { type: 'UPDATE_META', updates: { goodbye: 'Adiós' } }),
    ]) state = activityReducer(state, action)
    const t = state.activity.translations!['es-ES']
    expect([t.questions[choice.id].text, t.questions[choice.id].options, t.welcome, t.goodbye, t.welcomeTitle]).toEqual(['Uno', ['Uno', 'Dos', 'Tres'], 'Hola', 'Adiós', 'Bienvenido'])
    expect(t.edited).toEqual(expect.arrayContaining(['welcome', 'goodbye']))
  })
})
