import { beforeEach, describe, expect, it, vi } from 'vitest'

const translateTexts = vi.fn()
vi.mock('../translate/engine', () => ({ translateTexts: (...args: unknown[]) => translateTexts(...args) }))

import { outOfSync, planTranslation, snapshot, sourceKey, translateActivity } from '../ai/translate'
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

/** The engine stand-in: every text comes back as "es:" and the text. */
const engine = () => translateTexts.mockImplementation(async (texts: string[]) => new Map(texts.map((t) => [t, `es:${t}`])))
const sentTexts = () => translateTexts.mock.calls.flatMap((c) => c[0] as string[])

describe('translating only the changes', () => {
  beforeEach(() => {
    translateTexts.mockReset()
    engine()
  })

  it('sends just the changed text, merges the answer, keeps the rest and updates what it was translated from', async () => {
    const a = edit(translated(), (q) => ({ ...q, text: 'Which one?' }), other.id)
    const next = await translateActivity({ ...a, welcome: 'Thanks for joining us' }, 'es-ES')
    expect(translateTexts).toHaveBeenCalledTimes(1)
    expect(sentTexts().sort()).toEqual(['Thanks for joining us', 'Which one?'].sort())
    expect(translateTexts.mock.calls[0].slice(1)).toEqual(['en-US', 'es-ES'])
    expect(next?.welcome).toBe('es:Thanks for joining us')
    expect(next?.welcomeTitle).toBe('Bienvenido')
    expect(next?.questions[other.id].text).toBe('es:Which one?')
    expect(next?.questions[choice.id].options).toEqual(['Uno', 'Dos', 'Tres'])
    expect(next?.sources?.[sourceKey.text(other.id)]).toBe('Which one?')
  })

  it('does not call the service at all when nothing changed or options only moved', async () => {
    expect(await translateActivity(translated(), 'es-ES')).toBeNull()
    const moved = edit(translated(), (q) => ({ ...q, options: ['C', 'A', 'B'] }), choice.id)
    const next = await translateActivity(moved, 'es-ES')
    expect(translateTexts).not.toHaveBeenCalled()
    expect(next?.questions[choice.id].options).toEqual(['Tres', 'Uno', 'Dos'])
  })

  it('translates only the new option and keeps the others, including ones edited by hand', async () => {
    const base = translated()
    const withMine = { ...base, translations: { 'es-ES': { ...base.translations!['es-ES'], questions: { ...base.translations!['es-ES'].questions, [choice.id]: { text: 'es:Which?', options: ['Uno', 'Dos (mío)', 'Tres'] } } } } }
    const next = await translateActivity(edit(withMine, (q) => ({ ...q, options: ['A', 'B', 'C', 'D'] }), choice.id), 'es-ES')
    expect(sentTexts()).toEqual(['D'])
    expect(next?.questions[choice.id].options).toEqual(['Uno', 'Dos (mío)', 'Tres', 'es:D'])
  })

  it('translates the whole activity the first time', async () => {
    const fresh = { ...translated(), translations: undefined }
    const next = await translateActivity(fresh, 'es-ES')
    expect(next?.welcome).toBe('es:Thanks for joining')
    expect(Object.keys(next!.questions)).toHaveLength(fresh.questions.length)
    expect(next?.sources).toEqual(snapshot(fresh))
    expect(outOfSync({ ...fresh, translations: { 'es-ES': next! } }, 'es-ES')).toEqual({ questions: new Set(), meta: new Set() })
  })
})

describe('what is out of sync, and translating it on request', () => {
  beforeEach(() => {
    translateTexts.mockReset()
    engine()
  })

  it('lists the questions and texts that changed or are new since they were translated, and nothing when all is current', () => {
    expect(outOfSync(translated(), 'es-ES')).toEqual({ questions: new Set(), meta: new Set() })
    const changed = { ...edit(translated(), (q) => ({ ...q, text: 'Which one?' }), other.id), welcome: 'Thanks for joining us' }
    expect(outOfSync(changed, 'es-ES')).toEqual({ questions: new Set([other.id]), meta: new Set(['welcome']) })
  })

  it('translates only the question asked for, and the others stay out of sync', async () => {
    const third = seed.questions.find((q) => q.id !== choice.id && q.id !== other.id && q.kind === 'open-end')!
    let a = edit(edit(translated(), (q) => ({ ...q, text: 'Which one?' }), other.id), (q) => ({ ...q, text: 'Another one?' }), third.id)
    a = { ...a, welcome: 'Thanks for joining us' }
    const next = await translateActivity(a, 'es-ES', { question: other.id })
    expect(sentTexts()).toEqual(['Which one?'])
    expect(next?.questions[other.id].text).toBe('es:Which one?')
    // The third question keeps its old translation and still shows as out of sync, and so does the welcome text.
    expect(next?.questions[third.id].text).toBe(`es:${third.text}`)
    expect(outOfSync({ ...a, translations: { 'es-ES': next! } }, 'es-ES')).toEqual({ questions: new Set([third.id]), meta: new Set(['welcome']) })
  })

  it('translates only one welcome or goodbye text when asked', async () => {
    const a = { ...translated(), welcome: 'Thanks for joining us', goodbye: 'See you soon' }
    const next = await translateActivity(a, 'es-ES', { meta: ['welcome'] })
    expect(sentTexts()).toEqual(['Thanks for joining us'])
    expect(next?.welcome).toBe('es:Thanks for joining us')
    expect(next?.goodbye).toBe('Hasta pronto')
    expect(outOfSync({ ...a, translations: { 'es-ES': next! } }, 'es-ES').meta).toEqual(new Set(['goodbye']))
  })
})
