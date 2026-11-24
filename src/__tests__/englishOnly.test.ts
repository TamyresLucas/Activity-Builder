import { describe, expect, it } from 'vitest'
import { languagesIn, writtenInAnotherLanguage } from '../intake/system'

// Tamy, 2026-11-24: an English brief got "Studies can only be written in English for now" because the detector read a few short English lines as "other".
describe('telling a message written in another language', () => {
  const read = async (text: string) => writtenInAnotherLanguage(await languagesIn(text))

  it('does not flag English with a few lines the detector misreads', async () => {
    const brief =
      'Project brief: dog food range\nWe run Paws & Co, a pet store chain in Ohio. We want to decide which dog food brands to carry next spring.\nAudience: dog owners who bought dog food at a pet store in the last 3 months.\nResearch questions:\n1. Which brands do pet owners prefer?\n2. What drives switching between brands?\n3. How price-sensitive are premium buyers?'
    expect(await languagesIn(brief)).toContain('other')
    expect(await read(brief)).toBe(false)
  })

  it('flags German, French and Spanish', async () => {
    expect(await read('Wir möchten verstehen, warum Kunden ihr Abonnement kündigen. Die Zielgruppe sind Erwachsene, die in den letzten drei Monaten gekündigt haben.')).toBe(true)
    expect(await read('Nous voulons comprendre pourquoi les clients résilient leur abonnement après le premier mois de livraison.')).toBe(true)
    expect(await read('Queremos entender por qué los clientes cancelan su suscripción durante el primer mes de entregas.')).toBe(true)
  })

  it('reads the found languages the same way', () => {
    expect(writtenInAnotherLanguage(['en-US'])).toBe(false)
    expect(writtenInAnotherLanguage(['other', 'en-US'])).toBe(false)
    expect(writtenInAnotherLanguage(['other'])).toBe(true)
    expect(writtenInAnotherLanguage(['es-ES', 'en-US'])).toBe(true)
    expect(writtenInAnotherLanguage([])).toBe(false)
  })
})
