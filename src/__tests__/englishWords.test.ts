import { describe, expect, it } from 'vitest'
import { readsAsEnglish } from '../intake/englishWords'
import { unsupportedLanguage } from '../intake/guardrails'
import { languagesIn } from '../intake/system'

describe('short English is not read as another language', () => {
  const english = 'I want to learn why coffee subscribers cancel. Questions: 1. Why did you cancel? 2. How would you rate our coffee? 3. What would bring you back?'
  it('reads the message that was taken for French as English (Tamy, 2026-11-13)', async () => {
    expect(await unsupportedLanguage(english)).toBeNull()
    expect(await languagesIn(english)).toEqual(['en-US'])
  })
  it('still finds French, German and Spanish', async () => {
    expect(await unsupportedLanguage('Je veux comprendre pourquoi les abonnés annulent leur abonnement au café. Pourquoi avez-vous décidé de résilier votre abonnement ?')).toEqual({ name: 'French', asked: false })
    expect(await unsupportedLanguage('Ich möchte verstehen, warum Abonnenten ihr Kaffee-Abonnement kündigen. Was hat Ihnen am Kaffee nicht gefallen?')).toEqual({ name: 'German', asked: false })
    expect(await languagesIn('Quiero entender por qué los suscriptores cancelan su suscripción de café. ¿Qué te haría volver a suscribirte?')).toEqual(['es-ES'])
  })
  it('needs two function words making up a quarter of the sentence', () => {
    expect(readsAsEnglish('How would you rate our coffee')).toBe(true)
    expect(readsAsEnglish('Pourquoi avez-vous annulé votre abonnement')).toBe(false)
    expect(readsAsEnglish('i dati del caffè')).toBe(false)
  })
})
