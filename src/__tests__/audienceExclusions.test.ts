import { describe, expect, it } from 'vitest'
import { splitExclusions } from '../components/AudienceTopicCard'

describe('the audience profile’s exclusions (Tamy, 2026-12-02)', () => {
  it('moves an "Exclude …" sentence to its own line', () => {
    expect(splitExclusions('Current and lapsed subscribers who have ordered. Exclude employees, competitors, and agencies working with the company.')).toEqual({
      who: 'Current and lapsed subscribers who have ordered.',
      excluded: ['employees, competitors, and agencies working with the company'],
    })
  })
  it('leaves a profile with no exclusions alone', () => {
    expect(splitExclusions('Parents of children under five.')).toEqual({ who: 'Parents of children under five.', excluded: [] })
  })
})
