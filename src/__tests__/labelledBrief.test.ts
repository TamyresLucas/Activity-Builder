import { describe, expect, it } from 'vitest'
import { readMessage, statedBrief } from '../intake/system'

describe('a brief typed as one paragraph with labels (Tamy, 2026-12-15: the whole message became the research goal)', () => {
  const brief = 'Goal: learn why meal kit customers order less after their first few deliveries. Audience: US adults who subscribed in the last 6 months and skipped 2+ weeks. Objectives: reasons for skipping, what would bring them back. My questions: 1. Why did you skip? 2. What would make you order again?'
  it('reads only the goal under its label', () => {
    const stated = statedBrief(brief)
    expect(stated.goal).toBe('learn why meal kit customers order less after their first few deliveries.')
    expect(stated.audience).toBe('US adults who subscribed in the last 6 months and skipped 2+ weeks.')
    expect(readMessage(brief).draft.goal).toBe('learn why meal kit customers order less after their first few deliveries.')
  })
  it('keeps a goal on its own line whole', () => {
    expect(statedBrief('Research goal: understand how the brand name: Acme affects trust\nAudience: shoppers').goal).toBe('understand how the brand name: Acme affects trust')
  })
})
