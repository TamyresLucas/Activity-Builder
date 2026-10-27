/**
 * The audience profiles of the project: who the project's studies talk to (for example subscribers in one country). Profiles are configured at the project level, which this app does not
 * have (project settings are out of scope), so the list is data here: a study only chooses between addressing all of them or one of them. Edit the list below to change what the studies offer.
 */
export interface AudienceProfile {
  id: string
  /** A short name for the choice list. */
  name: string
  /** Who it is: what the AI reads as the study's audience profile. */
  text: string
}

export const PROJECT_AUDIENCE_PROFILES: AudienceProfile[] = [
  { id: 'us-subscribers', name: 'United States subscribers', text: 'Adults in the United States who have subscribed to a meal kit service for at least three months.' },
  { id: 'ca-subscribers', name: 'Canada subscribers', text: 'Adults in Canada who have subscribed to a meal kit service for at least three months.' },
]

/** The selection that addresses every profile of the project. */
export const ALL_PROFILES = 'all'
export const ALL_PROFILES_LABEL = 'All audience profiles'

/** What the AI reads as a study's audience profile for a selection: the one profile, or all of them. Empty for no selection or a profile the project no longer has. */
export function audienceTextFor(selection: string | undefined, profiles: AudienceProfile[] = PROJECT_AUDIENCE_PROFILES): string {
  if (selection === ALL_PROFILES) return profiles.map((p) => p.text).join(' ')
  return profiles.find((p) => p.id === selection)?.text ?? ''
}

/** The name of a selection, for a summary line. */
export function audienceNameFor(selection: string | undefined, profiles: AudienceProfile[] = PROJECT_AUDIENCE_PROFILES): string {
  if (selection === ALL_PROFILES) return ALL_PROFILES_LABEL
  return profiles.find((p) => p.id === selection)?.name ?? ''
}

/**
 * The profile a study made with an audience written as text (before profiles) is moved to: the one profile whose country the text names alone, otherwise all of them. A study can only
 * choose from the project's list, so its own wording is replaced by the profile's.
 */
export function selectionForLegacy(text: string | undefined, profiles: AudienceProfile[] = PROJECT_AUDIENCE_PROFILES): string {
  const t = (text ?? '').toLowerCase()
  const named = profiles.filter((p) => {
    const place = p.name.toLowerCase().replace(/\s+subscribers?$/, '')
    return place && t.includes(place) || (place === 'united states' && /\b(?:u\.?s\.?a?|american)\b/.test(t))
  })
  return named.length === 1 ? named[0].id : ALL_PROFILES
}

/** The selection a chat answer or a name stands for ("All audience profiles", a profile's name or its id), or undefined. */
export function selectionFrom(answer: string, profiles: AudienceProfile[] = PROJECT_AUDIENCE_PROFILES): string | undefined {
  const a = answer.trim().toLowerCase()
  if (!a) return undefined
  if (a.startsWith(ALL_PROFILES_LABEL.toLowerCase()) || a === ALL_PROFILES || /^(?:all|every|any|both)\b/.test(a)) return ALL_PROFILES
  return profiles.find((p) => a.startsWith(p.name.toLowerCase()) || a === p.id || a.includes(p.name.toLowerCase()))?.id
}
