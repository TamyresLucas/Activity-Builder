import { describe, expect, it } from 'vitest'
import { spellCheckTexts } from '../spell'

const words = async (text: string, language = 'en-US') => {
  const marks = (await spellCheckTexts([{ key: 'k', text }], language)).k
  return marks.map((m) => text.slice(m.start, m.end))
}

describe('spell checking with a dictionary (no network, no AI)', () => {
  it('flags misspelled English words and suggests the right ones', async () => {
    const text = 'Tell me about yuor role in choosing teh subscription'
    const marks = (await spellCheckTexts([{ key: 'k', text }], 'en-US')).k
    expect(marks.map((m) => text.slice(m.start, m.end))).toEqual(['yuor', 'teh'])
    expect(marks[0].replacements).toContain('your')
    expect(marks[1].replacements).toContain('the')
  })

  it('leaves correct words, names, acronyms, placeholders, numbers and addresses alone', async () => {
    expect(await words('Why did you cancel your subscription to Blue Apron? Use the [brand] app, see https://example.com or write to a.b@example.com about the 3 boxes.')).toEqual([])
    expect(await words('We use the CRM and NPS scores, plus HelloFresh data. Well-known brands, don’t you think?')).toEqual([])
  })

  it('checks the first word of a sentence, which is not taken for a name', async () => {
    expect(await words('Do you like it? Whatevr you say.')).toEqual(['Whatevr'])
  })

  it('flags gibberish, lowercase or capitalised inside a sentence (Megan, 2026-11-18)', async () => {
    expect(await words('How often do you asdfgh your meals?')).toEqual(['asdfgh'])
    expect(await words('How often do you order from Qwrtzx kits?')).toEqual(['Qwrtzx'])
  })

  it('reads Spanish with the Spanish dictionary', async () => {
    expect(await words('¿Qué tan satisfecho estabas con la entrega de tus cajas?', 'es-ES')).toEqual([])
    expect(await words('¿Qué tan satisfecho estabas con la entrga de tus cajas?', 'es-ES')).toEqual(['entrga'])
  })

  it('answers with an empty list for every text it is given', async () => {
    const result = await spellCheckTexts([{ key: 'a', text: 'fine words here' }, { key: 'b', text: '' }], 'en-US')
    expect(Object.keys(result)).toEqual(['a', 'b'])
    expect(result.b).toEqual([])
  })
})
