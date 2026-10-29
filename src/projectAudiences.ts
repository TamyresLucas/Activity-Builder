/**
 * The audience profiles of the project: who the project's studies talk to. Profiles are configured at the project level, which this app does not have yet (project settings are out of scope), so
 * for now there are none configured: the list is made of the audiences the AI infers (and the samples' own), offered in the selection as if they came from the project's settings, and kept for
 * the next studies. A study chooses all of them, one or several. The real project settings will replace this list.
 */
export interface AudienceProfile {
  id: string
  /** A short name for the choice list. */
  name: string
  /** Who it is: what the AI reads as the study's audience profile. */
  text: string
}

export const PROJECT_AUDIENCE_PROFILES: AudienceProfile[] = []

const STORE_KEY = 'activity-builder:project-audiences:v1'

// The profiles kept with the project, as if they had been configured in its settings (there are no project settings yet; the real ones will replace this).
try {
  const saved = JSON.parse(localStorage.getItem(STORE_KEY) ?? '[]') as AudienceProfile[]
  for (const p of saved) if (p && typeof p.id === 'string' && typeof p.name === 'string' && typeof p.text === 'string' && !PROJECT_AUDIENCE_PROFILES.some((x) => x.id === p.id)) PROJECT_AUDIENCE_PROFILES.push({ ...p, name: profileNameFor(p.text, PROJECT_AUDIENCE_PROFILES.map((x) => x.name)) })
} catch {
  /* no storage: the profiles last for this visit only */
}

const hash = (text: string) => {
  let h = 5381
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0
  return (h >>> 0).toString(36)
}

const normalized = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

/**
 * A short name for the choice list, from the audience's own words: the place it names when it starts with one ("Adults in the United States who …" is "United States"), otherwise its first words, cut
 * at a word. When another profile already has that name, the first words are used so the two can be told apart.
 */
export function profileNameFor(text: string, taken: string[] = []): string {
  const clean = text.trim().replace(/\s+/g, ' ').replace(/[.;]+$/, '')
  const words = clean.length <= 44 ? clean : `${clean.slice(0, 44).replace(/\s+\S*$/, '').replace(/[,;:]+$/, '')}…`
  const place = clean.match(/^(?:adults|people|respondents|customers|consumers|users|shoppers|parents)\s+(?:aged\s+[\d\-–+ ]+\s+)?(?:in|from|living in|based in)\s+(?:the\s+)?(.+?)(?:\s+(?:who|that|with|and|of)\b|[,.]|$)/i)?.[1]
  const name = place && place.length <= 30 ? `${place.charAt(0).toUpperCase()}${place.slice(1)}` : words
  return taken.includes(name) ? words : name
}

/**
 * The AI's reading of who a study is for, offered in the selection as if it came from the project's settings (they do not exist yet): it joins the project's profiles, is kept for the next
 * studies, and is returned selected for this one. The same words are one profile, not two.
 */
export function addInferredProfile(text: string): AudienceProfile {
  const clean = text.trim().replace(/\s+/g, ' ')
  const known = PROJECT_AUDIENCE_PROFILES.find((p) => normalized(p.text) === normalized(clean))
  if (known) return known
  const profile: AudienceProfile = { id: `inferred-${hash(normalized(clean))}`, name: profileNameFor(clean, PROJECT_AUDIENCE_PROFILES.map((p) => p.name)), text: clean }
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

/** How many audience profiles a study targets (at least one): a respondent limit is for one profile, so a study with several multiplies it. */
export const cohortsOf = (selection: string | undefined): number => Math.max(1, selectedProfiles(selection).length)
