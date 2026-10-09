import { beforeEach, describe, expect, it, vi } from 'vitest'

const askJson = vi.fn()
vi.mock('../ai/askJson', () => ({ askJson: (...args: unknown[]) => askJson(...args) }))

import { planTranslation, snapshot, sourceKey, translateActivity } from '../ai/translate'
import { seedActivityFor } from '../data/seed'
import type { Activity } from '../types'

const seed = seedActivityFor('ai-interview')
const choice = seed.questions.find((q) => q.kind === 'select-one') ?? seed.questions[0]
const other = seed.questions.find((q) => q.id !== choice.id && q.kind === 'open-end')!

/** An activity whose Spanish translation is complete and up to date. */
const translated = (): Activity => {
  const a: Activity = {
    ...seed,
    options: { ...seed.options, language: 'en-US', translateTo: 'es-ES' },
    welcomeTitle: 'Welcome',
    welcome: 'Thanks for joining',
    goodbyeTitle: 'Thanks',
    goodbye: 'See you',
    questions: seed.questions.map((q) => (q.id === choice.id ? { ...q, text: 'Which?', options: ['A', 'B', 'C'] } : q)),
  }
  return {
    ...a,
    translations: {
      'es-ES': {
        welcomeTitle: 'Bienvenido',
        welcome: 'Gracias por unirse',
        goodbyeTitle: 'Gracias',
        goodbye: 'Hasta pronto',
        questions: Object.fromEntries(
          a.questions.map((q) => [
            q.id,
            {
              text: `es:${q.text}`,
              ...(q.kind === 'rating' ? { lowLabel: `es:${q.rating.lowLabel}`, highLabel: `es:${q.rating.highLabel}` } : {}),
              ...(['select-one', 'select-multiple', 'ranking'].includes(q.kind) ? { options: q.id === choice.id ? ['Uno', 'Dos', 'Tres'] : q.options.map((o) => `es:${o}`) } : {}),
            },
          ]),
        ),
        sources: snapshot(a),
      },
    },
  }
}
const edit = (a: Activity, fn: (q: Activity['questions'][number]) => Activity['questions'][number], id: string): Activity => ({ ...a, questions: a.questions.map((q) => (q.id === id ? fn(q) : q)) })

describe('what needs translating', () => {
  it('is nothing when nothing changed', () => {
    expect(planTranslation(translated(), 'es-ES').payload).toBeNull()
  })

  it('is only the text that changed since it was translated', () => {
    const a = edit(translated(), (q) => ({ ...q, text: 'Which one?' }), other.id)
    const { payload } = planTranslation({ ...a, welcome: 'Thanks for joining us' }, 'es-ES')
    expect(payload).toEqual({ welcome: 'Thanks for joining us', questions: [{ id: other.id, text: 'Which one?' }] })
  })

  it('is only the new option when one is added, and nothing when options just move', () => {
    const added = edit(translated(), (q) => ({ ...q, options: ['A', 'B', 'C', 'D'] }), choice.id)
    expect(planTranslation(added, 'es-ES').payload?.questions).toEqual([{ id: choice.id, options: ['D'] }])
    const moved = edit(translated(), (q) => ({ ...q, options: ['C', 'A', 'B'] }), choice.id)
    expect(planTranslation(moved, 'es-ES').payload).toBeNull()
  })

  it('leaves alone what the researcher edited by hand in the translation', () => {
    const a = edit(translated(), (q) => ({ ...q, text: 'Which one?' }), other.id)
    const mine = { ...a, translations: { 'es-ES': { ...a.translations!['es-ES'], edited: [sourceKey.text(other.id)] } } }
    expect(planTranslation(mine, 'es-ES').payload).toBeNull()
  })

  it('translates everything when there is no translation yet, and skips empty text', () => {
    const fresh = { ...translated(), translations: undefined, goodbye: '' }
    const { payload } = planTranslation(fresh, 'es-ES')
    expect(payload?.welcome).toBe('Thanks for joining')
    expect(payload?.goodbye).toBeUndefined()
    expect(payload?.questions.length).toBe(fresh.questions.length)
  })
})

describe('translating only the changes', () => {
  beforeEach(() => askJson.mockReset())

  it('sends just the changed text, merges the answer, keeps the rest and updates what it was translated from', async () => {
    askJson.mockResolvedValue({ questions: [{ id: other.id, text: 'es:Which one?' }], welcome: 'Gracias por unirse a nosotros' })
    const a = edit(translated(), (q) => ({ ...q, text: 'Which one?' }), other.id)
    const next = await translateActivity({ ...a, welcome: 'Thanks for joining us' }, 'es-ES')
    expect(askJson).toHaveBeenCalledTimes(1)
    const sent = JSON.parse(askJson.mock.calls[0][1][0].parts[0].text)
    expect(sent).toEqual({ welcome: 'Thanks for joining us', questions: [{ id: other.id, text: 'Which one?' }] })
    expect(next?.welcome).toBe('Gracias por unirse a nosotros')
    expect(next?.welcomeTitle).toBe('Bienvenido')
    expect(next?.questions[other.id].text).toBe('es:Which one?')
    expect(next?.questions[choice.id].options).toEqual(['Uno', 'Dos', 'Tres'])
    expect(next?.sources?.[sourceKey.text(other.id)]).toBe('Which one?')
  })

  it('does not call the AI at all when nothing changed or options only moved', async () => {
    expect(await translateActivity(translated(), 'es-ES')).toBeNull()
    const moved = edit(translated(), (q) => ({ ...q, options: ['C', 'A', 'B'] }), choice.id)
    const next = await translateActivity(moved, 'es-ES')
    expect(askJson).not.toHaveBeenCalled()
    expect(next?.questions[choice.id].options).toEqual(['Tres', 'Uno', 'Dos'])
  })

  it('translates only the new option and keeps the others, including ones edited by hand', async () => {
    askJson.mockResolvedValue({ questions: [{ id: choice.id, options: ['Cuatro'] }] })
    const base = translated()
    const withMine = { ...base, translations: { 'es-ES': { ...base.translations!['es-ES'], questions: { ...base.translations!['es-ES'].questions, [choice.id]: { text: 'es:Which?', options: ['Uno', 'Dos (mío)', 'Tres'] } } } } }
    const next = await translateActivity(edit(withMine, (q) => ({ ...q, options: ['A', 'B', 'C', 'D'] }), choice.id), 'es-ES')
    expect(JSON.parse(askJson.mock.calls[0][1][0].parts[0].text).questions).toEqual([{ id: choice.id, options: ['D'] }])
    expect(next?.questions[choice.id].options).toEqual(['Uno', 'Dos (mío)', 'Tres', 'Cuatro'])
  })
})
