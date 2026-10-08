import type { ActivityOptions } from './types'

export const DEFAULT_OPTIONS: ActivityOptions = {
  language: 'en-US',
  translateTo: 'none',
  defaultLanguage: 'en-US',
  endDate: '',
  limitRespondents: false,
  respondentLimit: 100,
  voice: 'astra',
  recordVideo: false,
  randomizeOrder: false,
  oneAtATime: false,
  computer: true,
  mobile: true,
  label: 'none',
}

export const LANGUAGES = [
  { value: 'en-US', label: 'English (United States)' },
  { value: 'en-GB', label: 'English (United Kingdom)' },
  { value: 'es-ES', label: 'Spanish (Spain)' },
  { value: 'fr-FR', label: 'French (France)' },
  { value: 'de-DE', label: 'German (Germany)' },
  { value: 'it-IT', label: 'Italian (Italy)' },
  { value: 'pt-BR', label: 'Portuguese (Brazil)' },
]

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
  { value: 'none', label: 'No Label' },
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
