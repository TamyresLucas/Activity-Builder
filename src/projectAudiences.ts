/**
 * The audience profiles of the project: who the project's studies talk to (for example subscribers in one country). Profiles are configured at the project level, which this app does not
 * have (project settings are out of scope), so the list is data here (plus the profiles the AI inferred, which are added to it as if they came from the settings): a study chooses all of them, one or several. Edit the list below to change what the studies offer.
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

const STORE_KEY = 'activity-builder:project-audiences:v1'

// The profiles the AI inferred are kept with the project, as if they had been configured in its settings (there are no project settings yet; the real ones will replace this).
try {
  const saved = JSON.parse(localStorage.getItem(STORE_KEY) ?? '[]') as AudienceProfile[]
  for (const p of saved) if (p && typeof p.id === 'string' && typeof p.name === 'string' && typeof p.text === 'string' && !PROJECT_AUDIENCE_PROFILES.some((x) => x.id === p.id)) PROJECT_AUDIENCE_PROFILES.push(p)
} catch {
  /* no storage: the project has only its configured profiles */
}

const normalized = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

/** A short name for the choice list, from the audience's own words: its first words, cut at a word. */
export function profileNameFor(text: string): string {
  const clean = text.trim().replace(/\s+/g, ' ').replace(/[.;]+$/, '')
  if (clean.length <= 44) return clean
  const cut = clean.slice(0, 44).replace(/\s+\S*$/, '').replace(/[,;:]+$/, '')
  return `${cut}…`
}

/**
 * The AI's reading of who a study is for, offered in the selection as if it came from the project's settings (they do not exist yet): it joins the project's profiles, is kept for the next
 * studies, and is returned selected for this one. The same words are one profile, not two.
 */
export function addInferredProfile(text: string): AudienceProfile {
  const clean = text.trim().replace(/\s+/g, ' ')
  const known = PROJECT_AUDIENCE_PROFILES.find((p) => normalized(p.text) === normalized(clean))
  if (known) return known
  const profile: AudienceProfile = { id: `inferred-${normalized(clean).slice(0, 24).replace(/ /g, '-')}-${PROJECT_AUDIENCE_PROFILES.length}`, name: profileNameFor(clean), text: clean }
  PROJECT_AUDIENCE_PROFILES.push(profile)
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(PROJECT_AUDIENCE_PROFILES.filter((p) => p.id.startsWith('inferred-'))))
  } catch {
    /* kept for this visit only */
  }
  return profile
}

/** The selection that addresses every profile of the project. */
export const ALL_PROFILES = 'all'
export const ALL_PROFILES_LABEL = 'All audience profiles'

/**
 * More than two profiles: a study can then address any number of them, so the dropdown allows multiple selection. With one or two it is a single choice (all of them, or one). A selection
 * of several is saved as the ids joined by commas, and choosing every profile is saved as `ALL_PROFILES`.
 */
export const allowsMultiple = (profiles: AudienceProfile[] = PROJECT_AUDIENCE_PROFILES) => profiles.length > 2

/** The profiles a selection stands for, in the project's order: all, one, or the several named by their ids. A profile the project no longer has is left out. */
export function selectedProfiles(selection: string | undefined, profiles: AudienceProfile[] = PROJECT_AUDIENCE_PROFILES): AudienceProfile[] {
  if (selection === ALL_PROFILES) return profiles
  const ids = new Set((selection ?? '').split(',').map((id) => id.trim()).filter(Boolean))
  return profiles.filter((p) => ids.has(p.id))
}

/** The selection for these profile ids: none is no selection, every profile is `ALL_PROFILES`, otherwise their ids in the project's order. */
export function selectionOf(ids: string[], profiles: AudienceProfile[] = PROJECT_AUDIENCE_PROFILES): string | undefined {
  const chosen = profiles.filter((p) => ids.includes(p.id))
  if (!chosen.length) return undefined
  return chosen.length === profiles.length ? ALL_PROFILES : chosen.map((p) => p.id).join(',')
}

/** Whether a saved selection can still be read: all, or every id it names is a profile of the project. */
export function validSelection(selection: string | undefined, profiles: AudienceProfile[] = PROJECT_AUDIENCE_PROFILES): boolean {
  if (!selection) return false
  if (selection === ALL_PROFILES) return true
  const ids = selection.split(',').map((id) => id.trim()).filter(Boolean)
  return ids.length > 0 && ids.every((id) => profiles.some((p) => p.id === id)) && (ids.length === 1 || allowsMultiple(profiles))
}

/** What the AI reads as a study's audience profile for a selection: the profile or profiles chosen, or all of them. Empty for no selection or a profile the project no longer has. */
export function audienceTextFor(selection: string | undefined, profiles: AudienceProfile[] = PROJECT_AUDIENCE_PROFILES): string {
  return selectedProfiles(selection, profiles).map((p) => p.text).join(' ')
}

/** The name of a selection, for a summary line and the dropdown: all, or the names of the profiles chosen. */
export function audienceNameFor(selection: string | undefined, profiles: AudienceProfile[] = PROJECT_AUDIENCE_PROFILES): string {
  if (selection === ALL_PROFILES) return ALL_PROFILES_LABEL
  return selectedProfiles(selection, profiles).map((p) => p.name).join(', ')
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
  const named = profiles.filter((p) => a === p.id || a.includes(p.name.toLowerCase()))
  // Several names in the answer ("United States subscribers and Canada subscribers") are several profiles, when the project allows that.
  if (named.length > 1 && allowsMultiple(profiles)) return selectionOf(named.map((p) => p.id), profiles)
  return (profiles.find((p) => a.startsWith(p.name.toLowerCase())) ?? named[0])?.id
}
