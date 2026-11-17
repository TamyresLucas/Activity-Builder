import { describe, expect, it, beforeAll, afterAll } from 'vitest'
import { guardAsk } from '../intake/guardrails'
import { FEATURES } from '../features'

// These test the choice of language, switched off while studies are English only (2026-11-17).
beforeAll(() => { FEATURES.otherLanguages = true })
afterAll(() => { FEATURES.otherLanguages = false })


const resume = { text: '', file: null, previous: null, pending: null }
const picked = "Understand how processing speed affects personnel's work.\nIdentify interface issues personnel encounter during work.\nExplore how workflow interruptions affect personnel's work.\nIdentify which system issues personnel find most disruptive."

describe('the language is read from the first message, not from later answers (Tamy, 2026-11-17)', () => {
  it('does not ask about the language for picked learning objectives in English', async () => {
    expect(await guardAsk({ text: picked, file: null, later: true }, {}, resume as never)).toBeNull()
  })
  it('still asks when a later message names another language', async () => {
    const ask = await guardAsk({ text: 'Please write the study in French.', file: null, later: true }, {}, resume as never)
    expect(ask?.kind).toBe('language')
    expect(ask?.intro).toContain('You asked for French')
  })
  it('still reads the first message', async () => {
    const ask = await guardAsk({ text: 'Je veux comprendre pourquoi les abonnés annulent leur abonnement pendant les trois premiers mois, et ce qui les ferait revenir.', file: null }, {}, resume as never)
    expect(ask?.kind).toBe('language')
  })
})
