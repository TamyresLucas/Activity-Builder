import { FEATURES } from './features'
import type { ActivityOptions } from './types'

/** The languages an activity can be written in (and translated to). */
export const LANGUAGES = [
  { value: 'en-US', label: 'English' },
  { value: 'es-ES', label: 'Spanish' },
]

/** The language an activity is translated into by default: the first one that is not its default language, or 'none' when there is no other, and always 'none' while studies are English only (`FEATURES.otherLanguages`, Tamy, 2026-11-17). */
export const otherLanguage = (language: string) => (FEATURES.otherLanguages ? (LANGUAGES.find((l) => l.value !== language)?.value ?? 'none') : 'none')

/**
 * The market of the project the activity belongs to. Project settings are out of scope for this POC, so every project's market is the United States: the audience the AI
 * writes (or checks) assumes it when the researcher names no country.
 */
export const PROJECT_MARKET = 'the United States'

/**
 * The project's consent forms, the ones the Require a consent form setting chooses from (Tamy, 2026-12-01). The prototype's project has one (its Overview says "Consent Forms: 1
 * created"), so it is preselected.
 */
export const PROJECT_CONSENT_FORMS: { id: string; name: string }[] = [{ id: 'research-participation', name: 'Research participation consent' }]

export const DEFAULT_OPTIONS: ActivityOptions = {
  language: 'en-US',
  // With more than one language available, translating is on from the start, into the second one.
  translateTo: otherLanguage('en-US'),
  defaultLanguage: 'en-US',
  endDate: '',
  limitRespondents: false,
  respondentLimit: 100,
  voice: 'astra',
  // Video is recorded by default: "audio only" in the welcome made no sense to researchers (Kirsten's walkthrough, Tamy 2026-12-02).
  recordVideo: true,
  randomizeOrder: false,
  oneAtATime: false,
  requireConsent: false,
  consentFormId: 'research-participation',
  computer: true,
  mobile: true,
  label: 'none',
}

export interface Voice {
  value: string
  name: string
  traits: string
  gender: 'Female' | 'Male'
}

export const VOICES: Voice[] = [
  { value: 'astra', name: 'Astra', traits: 'Gentle, Approachable', gender: 'Female' },
  { value: 'coda', name: 'Coda', traits: 'Expressive, clear', gender: 'Male' },
  { value: 'haze', name: 'Haze', traits: 'Calm, neutral', gender: 'Male' },
  { value: 'maren', name: 'Maren', traits: 'Clear, positive', gender: 'Female' },
  { value: 'oracle', name: 'Oracle', traits: 'Calm, thoughtful, reflective', gender: 'Female' },
  { value: 'quill', name: 'Quill', traits: 'Expressive, lyrical', gender: 'Male' },
  { value: 'strata', name: 'Strata', traits: 'Professional', gender: 'Female' },
  { value: 'vale', name: 'Vale', traits: 'Lively, melodic, positive', gender: 'Male' },
]

export const ACTIVITY_LABELS = [
  // The value stays 'none' (what activities saved earlier hold); it is shown as Not sure, the same wording as an AI interview's research type.
  { value: 'none', label: 'Not sure' },
  { value: 'concept-test', label: 'Concept test' },
  { value: 'message-test', label: 'Message test' },
  { value: 'usability-test', label: 'Usability test' },
  { value: 'customer-interview', label: 'Customer interview' },
]

/** The languages the activity exists in: the one it is written in, plus the translation when there is one. */
export const availableLanguages = (o: Pick<ActivityOptions, 'language' | 'translateTo'>) =>
  o.translateTo !== 'none' && o.translateTo !== o.language ? [o.language, o.translateTo] : [o.language]

/** The default language, falling back to the written language when the saved choice is no longer available. */
export const effectiveDefaultLanguage = (o: Pick<ActivityOptions, 'language' | 'translateTo' | 'defaultLanguage'>) =>
  availableLanguages(o).includes(o.defaultLanguage) ? o.defaultLanguage : o.language
