import { describe, expect, it } from 'vitest'
import { buildActivity, type Proposal } from '../ai/intake'
import { PROJECT_AUDIENCE_PROFILES, addInferredProfile, allowsMultiple, audienceTextFor, profileNameFor, selectedProfiles } from '../projectAudiences'
import { emptyDraft, nextAsk } from '../intake/system'

const proposal = (over: Partial<Proposal> = {}): Proposal => ({ name: 'Study', goal: 'Understand why customers cancel their subscription to the service.', audience: '', questions: [], settings: {}, intro: '', outro: '', clarifications: [], ...over }) as Proposal

describe('until the project has settings, the audience the AI infers is offered as a profile of the project', () => {
  it('adds the inferred audience to the project’s profiles, once, with a short name', () => {
    const before = PROJECT_AUDIENCE_PROFILES.length
    const text = 'Adults in the United Kingdom who ordered a meal kit in the last six months and cancelled it.'
    const a = addInferredProfile(text)
    expect(PROJECT_AUDIENCE_PROFILES).toHaveLength(before + 1)
    expect(a.text).toBe(text)
    expect(a.name).toBe('United Kingdom')
    expect(profileNameFor('Adults in the United States who subscribed.')).toBe('United States')
    expect(profileNameFor('Adults in the United States who subscribed.', ['United States'])).toBe('Adults in the United States who subscribed')
    expect(profileNameFor('Parents who cook for a family of four at least three times a week.').endsWith('…')).toBe(true)
    // The same words are the same profile.
    expect(addInferredProfile(`  ${text.toUpperCase()} `)).toBe(a)
    expect(PROJECT_AUDIENCE_PROFILES).toHaveLength(before + 1)
    // With more than two profiles the selection allows several.
    expect(allowsMultiple()).toBe(true)
    expect(audienceTextFor(a.id)).toBe(text)
    expect(selectedProfiles(a.id).map((p) => p.id)).toEqual([a.id])
  })

  it('an activity built from a proposal with an audience selects that profile', () => {
    const built = buildActivity(proposal({ audience: 'Adults in Germany who subscribed to a meal kit in the last year.' }), 'ai-interview', 'Project')
    expect(built.audienceSelection).toBeDefined()
    expect(built.audienceSelection).toMatch(/^inferred-/)
    expect(built.audienceDescription).toBe('Adults in Germany who subscribed to a meal kit in the last year.')
    // A profile the researcher chose from the list is kept as it is.
    const chosen = buildActivity(proposal({ audience: 'ignored', audienceSelection: 'ca-subscribers' }), 'ai-interview', 'Project')
    expect(chosen.audienceSelection).toBe('ca-subscribers')
  })

  it('asks for the audience, as a choice among the project’s profiles, only when there is none', () => {
    const draft = { ...emptyDraft(), goal: 'Understand why customers cancel their subscription to the service.' }
    const ask = nextAsk(draft, 'as-written')
    expect(ask?.kind).toBe('audience')
    expect(ask?.clarification.choices?.map((c) => c.label)).toContain('All audience profiles')
    expect(nextAsk({ ...draft, audience: 'US adults who cancelled' }, 'as-written')?.kind).not.toBe('audience')
    expect(nextAsk({ ...draft, audienceSelection: 'all' }, 'as-written')?.kind).not.toBe('audience')
  })
})
