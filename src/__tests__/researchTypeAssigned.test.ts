import { describe, expect, it } from 'vitest'
import { buildActivity, type Proposal } from '../ai/intake'
import { issuesSeedActivity, seedActivities, seedActivityFor } from '../data/seed'
import { METHODS } from '../methods'
import { ACTIVITY_LABELS, DEFAULT_OPTIONS } from '../options'
import { isResearchTypeId } from '../researchTypes'
import { restore } from '../state/useActivity'
import type { Activity } from '../types'

describe('every activity has a research type', () => {
  it('the samples have one', () => {
    const interviews = [...seedActivities(), issuesSeedActivity()].filter((a) => a.method === 'ai-interview')
    expect(interviews.length).toBeGreaterThanOrEqual(2)
    for (const a of interviews) expect(isResearchTypeId(a.researchType), a.name).toBe(true)
  })

  it('one saved before the type existed is Not sure when it is loaded', () => {
    const { researchType: _dropped, ...saved } = seedActivityFor('ai-interview')
    expect(saved).not.toHaveProperty('researchType')
    expect(restore(saved as Activity).researchType).toBe('unknown')
  })

  it('a saved type is kept as it is, and the Inferred tag with it', () => {
    const saved = { ...seedActivityFor('ai-interview'), researchType: 'packaging' as const, inferredResearchType: true }
    const loaded = restore(saved)
    expect(loaded.researchType).toBe('packaging')
    expect(loaded.inferredResearchType).toBe(true)
  })

  it('an activity created in the New activity chat has one, whatever was said', () => {
    const proposal = { name: 'Subscriber study', goal: 'Understand why subscribers stay.', audience: 'Adults who subscribe.', intro: '', outro: '', clarifications: [], settings: {}, questions: [] } as Proposal
    expect(buildActivity(proposal, 'ai-interview', 'P').researchType).toBe('unknown')
    expect(buildActivity(proposal, 'ai-interview', 'P', { language: 'en-US', researchType: 'concept' }, 'as-written').researchType).toBe('concept')
  })

  it('whatever the method: the self-paced and live samples have one, and an old saved one is Not sure', () => {
    for (const m of ['self-paced', 'live-interview'] as const) {
      expect(seedActivityFor(m).researchType).toBe('unknown')
      const { researchType: _dropped, ...saved } = seedActivityFor(m)
      expect(restore(saved as Activity).researchType).toBe('unknown')
    }
  })
})

describe('a self-paced activity has one Research type setting', () => {
  it('is the kind of study; the old activity label setting is off, so the name is not used twice', () => {
    expect(METHODS['self-paced'].options.activityLabel).toBe(false)
    // What activities saved earlier hold stays as it is.
    expect(DEFAULT_OPTIONS.label).toBe('none')
    expect(ACTIVITY_LABELS.find((l) => l.value === DEFAULT_OPTIONS.label)?.label).toBe('Not sure')
  })
})
