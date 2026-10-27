import { describe, expect, it } from 'vitest'
import { ALL_PROFILES, allowsMultiple, audienceNameFor, audienceTextFor, selectedProfiles, selectionFrom, selectionOf, validSelection, type AudienceProfile } from '../projectAudiences'

const profile = (id: string, name: string): AudienceProfile => ({ id, name, text: `Adults in ${name}.` })
const two = [profile('us', 'United States subscribers'), profile('ca', 'Canada subscribers')]
const three = [...two, profile('mx', 'Mexico subscribers')]

describe('audience profiles: one choice with two, multiple selection with more than two', () => {
  it('allows multiple selection only when the project has more than two profiles', () => {
    expect(allowsMultiple(two)).toBe(false)
    expect(allowsMultiple(three)).toBe(true)
  })

  it('reads a selection of several profiles, in the project’s order', () => {
    expect(selectedProfiles('mx,us', three).map((p) => p.id)).toEqual(['us', 'mx'])
    expect(selectedProfiles(ALL_PROFILES, three)).toHaveLength(3)
    expect(audienceTextFor('us,ca', three)).toBe('Adults in United States subscribers. Adults in Canada subscribers.')
    expect(audienceNameFor('us,mx', three)).toBe('United States subscribers, Mexico subscribers')
  })

  it('saves choosing every profile as all, none as no selection, and the rest as their ids', () => {
    expect(selectionOf(['us', 'ca', 'mx'], three)).toBe(ALL_PROFILES)
    expect(selectionOf([], three)).toBeUndefined()
    expect(selectionOf(['mx', 'us'], three)).toBe('us,mx')
    expect(selectionOf(['ca'], three)).toBe('ca')
  })

  it('accepts a saved selection of several only while the project allows it and still has them', () => {
    expect(validSelection('us,ca', three)).toBe(true)
    expect(validSelection('us,ca', two)).toBe(false)
    expect(validSelection('us,xx', three)).toBe(false)
    expect(validSelection(undefined, three)).toBe(false)
  })

  it('understands an answer that names several profiles', () => {
    expect(selectionFrom('United States subscribers and Mexico subscribers', three)).toBe('us,mx')
    expect(selectionFrom('United States subscribers and Mexico subscribers', two)).toBe('us')
    expect(selectionFrom('Canada subscribers', three)).toBe('ca')
    expect(selectionFrom('All audience profiles', three)).toBe(ALL_PROFILES)
  })
})
