import { describe, expect, it } from 'vitest'
import { withoutCardBullets } from '../components/BriefCard'

describe('a reply shown with the brief cards (Tamy, 2026-12-04)', () => {
  it('drops the bullets the cards repeat and keeps the others', () => {
    const reply = 'I’ve set this up to compare **the two designs**.\n- **Who:** US adults who buy snack bars weekly.\n- **Topics:** first impressions and shelf standout.\n- **Device:** Desktop is needed for screen recording.\n\nIs there anything else I should know?'
    expect(withoutCardBullets(reply)).toBe('I’ve set this up to compare **the two designs**.\n- **Device:** Desktop is needed for screen recording.\n\nIs there anything else I should know?')
    expect(withoutCardBullets('- **Who**: people\n- **Learning objectives:** a, b\n\nDone.')).toBe('Done.')
  })
})
