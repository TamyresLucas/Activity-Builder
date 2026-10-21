import type { ActivityOptions, QuestionKind, ResearchMethod } from './types'

/**
 * The kinds of study inside an AI interview (not the choice of live interview, self-paced survey or AI interview, which is the method). The table is the
 * "Use Cases: Best-Fit Question Types and Capabilities" table of the research type reference, copied into docs/research-types.md; update both together.
 */
export type ResearchTypeId =
  | 'concept'
  | 'ad'
  | 'packaging'
  | 'usability'
  | 'website-journey'
  | 'digital-shop-along'
  | 'ethnography-shop-along'
  | 'in-home'
  | 'empathy'
  | 'sensory'
  | 'onboarding'
  | 'churn'
  | 'unboxing'
  | 'unknown'

/** Where respondents can take part: any device, a phone only, or a computer only. */
export type DeviceRestriction = 'any' | 'mobile' | 'desktop'

export type ResearchTypeFeature = 'stimuli' | 'url' | 'camera-flip'
export type SuitedKind = 'open-ended' | 'closed-ended' | 'screen-recording'

export interface ResearchTypeInfo {
  id: ResearchTypeId
  label: string
  device: DeviceRestriction
  /** The question types the table suits to this study. */
  suited: SuitedKind[]
  /** Question types the study should not use (the table's "Excluded Question Types"). */
  excludes: QuestionKind[]
  /** What the study usually needs beside questions. */
  features: ResearchTypeFeature[]
}

const OPEN_CLOSED: SuitedKind[] = ['open-ended', 'closed-ended']
const SCREEN: SuitedKind[] = ['screen-recording', 'open-ended', 'closed-ended']
const NO_SCREEN: QuestionKind[] = ['screen-recording']

export const RESEARCH_TYPES: ResearchTypeInfo[] = [
  { id: 'concept', label: 'Message, Naming or Concept Testing', device: 'any', suited: OPEN_CLOSED, excludes: NO_SCREEN, features: ['stimuli'] },
  { id: 'ad', label: 'Ad Testing', device: 'any', suited: OPEN_CLOSED, excludes: NO_SCREEN, features: ['stimuli'] },
  { id: 'packaging', label: 'Packaging Testing', device: 'mobile', suited: OPEN_CLOSED, excludes: NO_SCREEN, features: ['stimuli', 'camera-flip'] },
  { id: 'usability', label: 'Usability / Prototype Testing', device: 'desktop', suited: SCREEN, excludes: [], features: ['stimuli', 'url'] },
  { id: 'website-journey', label: 'Website / Digital Journeys', device: 'desktop', suited: SCREEN, excludes: [], features: ['stimuli', 'url'] },
  { id: 'digital-shop-along', label: 'Digital Shop-a-long', device: 'desktop', suited: SCREEN, excludes: [], features: ['stimuli', 'url'] },
  { id: 'ethnography-shop-along', label: 'Ethnography Shop-a-longs', device: 'mobile', suited: OPEN_CLOSED, excludes: NO_SCREEN, features: ['stimuli', 'camera-flip'] },
  { id: 'in-home', label: 'In-Home Usage Testing', device: 'mobile', suited: OPEN_CLOSED, excludes: NO_SCREEN, features: ['stimuli', 'camera-flip'] },
  { id: 'empathy', label: 'Consumer Empathy', device: 'any', suited: OPEN_CLOSED, excludes: NO_SCREEN, features: [] },
  { id: 'sensory', label: 'Taste / Sensory Testing', device: 'any', suited: OPEN_CLOSED, excludes: NO_SCREEN, features: ['camera-flip'] },
  { id: 'onboarding', label: 'Onboarding / First-Use', device: 'any', suited: OPEN_CLOSED, excludes: NO_SCREEN, features: ['stimuli'] },
  { id: 'churn', label: 'Churn / Exit Interviews', device: 'any', suited: OPEN_CLOSED, excludes: NO_SCREEN, features: ['stimuli'] },
  { id: 'unboxing', label: 'Unboxing', device: 'mobile', suited: OPEN_CLOSED, excludes: NO_SCREEN, features: ['stimuli', 'camera-flip'] },
  { id: 'unknown', label: 'Not sure', device: 'any', suited: ['open-ended'], excludes: NO_SCREEN, features: [] },
]

/**
 * How well each method suits each research type (build-list item 13, the "Research Type to Method Fit" draft). `available`: selectable. `note`: selectable with a one-line warning.
 * `unavailable`: the method cannot do what the type needs (Self-Paced has no screen recording), shown disabled with the reason; never a block on anything else. Desk research plus
 * inference, not confirmed by Zolin: only the AI interview column is used by the app so far (the type is for AI interviews only); the Self-Paced and Live columns wait for him.
 */
export interface MethodFit {
  status: 'available' | 'note' | 'unavailable'
  reason?: string
}
const ok: MethodFit = { status: 'available' }
const note = (reason: string): MethodFit => ({ status: 'note', reason })
const no = (reason: string): MethodFit => ({ status: 'unavailable', reason })
const NO_PROBING = 'No AI probing'

const FIT: Record<Exclude<ResearchTypeId, 'unknown'>, Record<ResearchMethod, MethodFit>> = {
  concept: { 'ai-interview': ok, 'self-paced': note(NO_PROBING), 'live-interview': ok },
  ad: { 'ai-interview': ok, 'self-paced': note(NO_PROBING), 'live-interview': ok },
  packaging: { 'ai-interview': ok, 'self-paced': note('Photo capture, no AI probing'), 'live-interview': ok },
  usability: { 'ai-interview': ok, 'self-paced': no('Self-Paced has no screen recording'), 'live-interview': ok },
  'website-journey': { 'ai-interview': ok, 'self-paced': note('No screen recording, so a recalled journey only'), 'live-interview': ok },
  'digital-shop-along': { 'ai-interview': note('Not real-time observation'), 'self-paced': no('Self-Paced has no screen recording and no live probing'), 'live-interview': ok },
  'ethnography-shop-along': { 'ai-interview': note('Not in person'), 'self-paced': note('Photo and video capture only'), 'live-interview': note('Depends on in-person support (to confirm)') },
  'in-home': { 'ai-interview': note('Single session only'), 'self-paced': note('No scheduled check-ins documented'), 'live-interview': note('Repeat sessions are heavy to schedule') },
  empathy: { 'ai-interview': ok, 'self-paced': note(NO_PROBING), 'live-interview': ok },
  sensory: { 'ai-interview': note('Samples must be shipped'), 'self-paced': note('Rate and rank fit, no AI probing'), 'live-interview': ok },
  onboarding: { 'ai-interview': ok, 'self-paced': note('Capture only, no AI probing'), 'live-interview': ok },
  churn: { 'ai-interview': ok, 'self-paced': note(NO_PROBING), 'live-interview': ok },
  unboxing: { 'ai-interview': note('Single session, mobile only'), 'self-paced': note('Photo and video capture only'), 'live-interview': note('Scheduling') },
}

/** How the method suits the type. Not sure suits every method. */
export const methodFit = (method: ResearchMethod, id: ResearchTypeId): MethodFit => (id === 'unknown' ? ok : FIT[id][method])
export const isTypeAvailable = (method: ResearchMethod, id: ResearchTypeId) => methodFit(method, id).status !== 'unavailable'

/** The types for a method in the table's order, Not sure last, each with how the method suits it. */
export const typesForMethod = (method: ResearchMethod): (ResearchTypeInfo & MethodFit)[] => RESEARCH_TYPES.map((t) => ({ ...t, ...methodFit(method, t.id) }))

/**
 * A type read or named for a method, made to fit it: no type read means Not sure; a type the method cannot do (Self-Paced has no screen recording) is left as Not sure too, with the
 * one line that says why, never a block. A type with only a note stays.
 */
export function typeForMethod(method: ResearchMethod, type: ResearchTypeId | undefined): { type: ResearchTypeId; note?: string } {
  if (!type || type === 'unknown') return { type: 'unknown' }
  const fit = methodFit(method, type)
  if (fit.status !== 'unavailable') return { type }
  return { type: 'unknown', note: `This looks like ${researchTypeInfo(type).label}, but ${fit.reason}, so I left the research type on Not sure.` }
}

export interface TypeChoice extends ResearchTypeInfo, MethodFit {
  /** What was read from the brief, offered first (only when the method can do it). */
  suggested: boolean
  /** Shown but not selectable: the method cannot do what the type needs. */
  disabled: boolean
}

/** The choices of the research type step for a method: Not sure first (the way out is the first thing to see), then the suggested type when it is available, then the table's order, an unavailable type listed disabled with its reason. */
export function researchTypeChoices(method: ResearchMethod, suggested?: ResearchTypeId): TypeChoice[] {
  const all = typesForMethod(method)
  const first = suggested && suggested !== 'unknown' && isTypeAvailable(method, suggested) ? suggested : undefined
  const ordered = [...all.filter((t) => t.id === 'unknown'), ...all.filter((t) => t.id === first), ...all.filter((t) => t.id !== first && t.id !== 'unknown')]
  return ordered.map((t) => ({ ...t, suggested: t.id === first, disabled: t.status === 'unavailable' }))
}

export const RESEARCH_TYPE_IDS = RESEARCH_TYPES.map((t) => t.id)
export const isResearchTypeId = (v: unknown): v is ResearchTypeId => RESEARCH_TYPE_IDS.includes(v as ResearchTypeId)
export const researchTypeInfo = (id: ResearchTypeId): ResearchTypeInfo => RESEARCH_TYPES.find((t) => t.id === id) ?? RESEARCH_TYPES[RESEARCH_TYPES.length - 1]

const FEATURE_LABELS: Record<ResearchTypeFeature, string> = { stimuli: 'stimuli', url: 'a link to the site or prototype', 'camera-flip': 'camera flip' }
const SUITED_LABELS: Record<SuitedKind, string> = { 'open-ended': 'open-ended', 'closed-ended': 'closed-ended', 'screen-recording': 'screen recording' }
const DEVICE_LABELS: Record<Exclude<DeviceRestriction, 'any'>, string> = { mobile: 'mobile only', desktop: 'desktop only' }

/** What the type sets, in one line for the Summary: devices, question types and features. */
export function researchTypeSummary(id: ResearchTypeId): string {
  const t = researchTypeInfo(id)
  const parts = [
    t.device === 'any' ? 'Any device' : `Devices: ${DEVICE_LABELS[t.device]}`,
    `Suited to ${t.suited.map((s) => SUITED_LABELS[s]).join(', ')} questions`,
    ...(t.excludes.length ? [`no screen recording`] : []),
    ...(t.features.length ? [`Useful: ${t.features.map((f) => FEATURE_LABELS[f]).join(', ')}`] : []),
  ]
  return `${parts.join('. ')}.`
}

/** One line for Settings: why a device is switched off. */
export const deviceReason = (id: ResearchTypeId): string | null => {
  const t = researchTypeInfo(id)
  return t.device === 'any' ? null : `Set by the research type: ${t.label} is ${DEVICE_LABELS[t.device]}.`
}

/**
 * The device settings after the research type changes from `from` to `to`: a restricted type switches off the other device; a type without a restriction gives back
 * what the earlier type had switched off and leaves everything else as the researcher set it.
 */
export function applyDevices(options: ActivityOptions, from: ResearchTypeId | undefined, to: ResearchTypeId): ActivityOptions {
  const device = researchTypeInfo(to).device
  if (device === 'mobile') return { ...options, computer: false, mobile: true }
  if (device === 'desktop') return { ...options, computer: true, mobile: false }
  return from && researchTypeInfo(from).device !== 'any' ? { ...options, computer: true, mobile: true } : options
}

/**
 * A study type read by rules from the words of the brief, for when no model has named one. Deliberately conservative: it answers only when exactly one type's
 * wording is present, and otherwise says nothing (the researcher picks one in the Summary). The phrases are a first proposal, not a list from the spec.
 */
const PHRASES: Partial<Record<ResearchTypeId, RegExp>> = {
  concept: /\b(?:concept|naming|name)\s+(?:test(?:ing)?|evaluation)\b|\bmessage\s+test(?:ing)?\b|\bmessaging\s+test(?:ing)?\b/i,
  ad: /\bad(?:vert(?:ising|isement)?)?\s+(?:test(?:ing)?|pre-?test(?:ing)?|effectiveness)\b|\bcommercial\s+test(?:ing)?\b/i,
  packaging: /\bpackag(?:e|ing)\s+(?:test(?:ing)?|design)\b|\bpack\s+test(?:ing)?\b/i,
  usability: /\busability\b|\bprototype\s+test(?:ing)?\b|\buser\s+test(?:ing)?\b/i,
  'website-journey': /\bweb(?:site)?\s+journey\b|\bdigital\s+journey\b|\bwebsite\s+(?:experience|navigation)\b/i,
  'digital-shop-along': /\b(?:digital|online|virtual)\s+shop[\s-]*a[\s-]*long\b/i,
  'ethnography-shop-along': /\b(?:ethnograph\w*|in-?store|store)\s+shop[\s-]*a[\s-]*long\b|\bethnograph(?:y|ic)\b/i,
  'in-home': /\bin-?home\s+(?:usage|use|test)\w*\b|\bhome[\s-]use\s+test(?:ing)?\b|\busage\s+test(?:ing)?\b/i,
  empathy: /\b(?:consumer|customer)\s+empathy\b|\bempathy\s+(?:interview|research|study)\b/i,
  sensory: /\b(?:taste|sensory|flavou?r)\s+test(?:ing)?\b|\bsensory\s+(?:evaluation|research)\b/i,
  onboarding: /\bonboarding\b|\bfirst[\s-]use\b|\bfirst[\s-]time\s+use\b/i,
  churn: /\bchurn\b|\bexit\s+interview\b|\bcancell?ation\s+(?:interview|research)\b/i,
  unboxing: /\bunboxing\b|\bunbox\b/i,
}

export function detectResearchType(text: string): ResearchTypeId | undefined {
  const hits = (Object.entries(PHRASES) as [ResearchTypeId, RegExp][]).filter(([, re]) => re.test(text)).map(([id]) => id)
  return hits.length === 1 ? hits[0] : undefined
}
