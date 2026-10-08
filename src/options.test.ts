import { describe, expect, it } from 'vitest'
import { availableLanguages, effectiveDefaultLanguage } from './options'

describe('activity languages', () => {
  it('has one language when nothing is translated', () => {
    expect(availableLanguages({ language: 'en-US', translateTo: 'none' })).toEqual(['en-US'])
  })

  it('has two languages once a translation is set', () => {
    expect(availableLanguages({ language: 'en-US', translateTo: 'es-ES' })).toEqual(['en-US', 'es-ES'])
  })

  it('uses the chosen default language while it is available', () => {
    expect(effectiveDefaultLanguage({ language: 'en-US', translateTo: 'es-ES', defaultLanguage: 'es-ES' })).toBe('es-ES')
  })

  it('falls back to the written language when the chosen default is no longer available', () => {
    expect(effectiveDefaultLanguage({ language: 'en-US', translateTo: 'none', defaultLanguage: 'es-ES' })).toBe('en-US')
  })
})
