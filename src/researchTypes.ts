import type { ActivityOptions, QuestionKind } from './types'

/**
 * The kinds of study inside an AI interview (not the choice of live interview, self-paced survey or AI interview, which is the method). The table is the
 * "Use Cases: Best-Fit Question Types and Capabilities" table of the research type reference, copied into docs/research-types.md; update both together.
 */
export type BuiltInResearchTypeId =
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

/** A type of the table, or one the researcher defined (its id starts with `custom-`). */
export type ResearchTypeId = BuiltInResearchTypeId | (string & {})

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
  /** What the researcher said the type is, for a type they defined: the AI reads it as context for the study. */
  description?: string
  /** What a study of this type usually asks about, in the order of an interview: the template the AI adapts to the study's goal, audience and learning objectives. */
  template?: string[]
  /** A type the researcher defined. */
  custom?: boolean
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
 * Every research type is available for every method (user, 2026-10-27): a type gives the AI assistant context about the study, whatever the method, and works as the template of a blank study.
 * The types the researcher defines are kept with the project, like the audience profiles (there are no project settings yet).
 */
const CUSTOM_KEY = 'activity-builder:research-types:v1'
export const CUSTOM_RESEARCH_TYPES: ResearchTypeInfo[] = []
try {
  for (const t of JSON.parse(localStorage.getItem(CUSTOM_KEY) ?? '[]') as ResearchTypeInfo[]) if (t && typeof t.id === 'string' && typeof t.label === 'string') CUSTOM_RESEARCH_TYPES.push(t)
} catch {
  /* no storage: the types the researcher defines last for this visit */
}

const hashOf = (text: string) => {
  let h = 5381
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0
  return (h >>> 0).toString(36)
}

/** Defines a new research type: a name, and what it is (the AI reads both). It is offered with the others from then on. The same name is the same type. */
export function addCustomResearchType(label: string, description = ''): ResearchTypeInfo {
  const name = label.trim().replace(/\s+/g, ' ')
  const existing = [...RESEARCH_TYPES, ...CUSTOM_RESEARCH_TYPES].find((t) => t.label.toLowerCase() === name.toLowerCase())
  if (existing) return existing
  const type: ResearchTypeInfo = { id: `custom-${hashOf(name.toLowerCase())}`, label: name, device: 'any', suited: OPEN_CLOSED, excludes: [], features: [], description: description.trim() || undefined, custom: true }
  CUSTOM_RESEARCH_TYPES.push(type)
  try {
    localStorage.setItem(CUSTOM_KEY, JSON.stringify(CUSTOM_RESEARCH_TYPES))
  } catch {
    /* kept for this visit only */
  }
  return type
}

/** Every type, for every method: the table's types, then the ones the researcher defined, then Not sure. */
export const allResearchTypes = (): ResearchTypeInfo[] => [...RESEARCH_TYPES.filter((t) => t.id !== 'unknown'), ...CUSTOM_RESEARCH_TYPES, ...RESEARCH_TYPES.filter((t) => t.id === 'unknown')]

export interface TypeChoice extends ResearchTypeInfo {
  /** The type that suits what was read from the brief best, shown first. */
  suggested: boolean
}

/**
 * The research types as the choice step lists them, most relevant first. `order` is the ranking (by the AI, or by rules when no model answers: `rankResearchTypes`); a type it does not
 * mention follows in the table's order, then the types the researcher defined, and Not sure is last. The first of a ranking that says something is marked as suggested.
 */
export function researchTypeChoices(order: ResearchTypeId[] = []): TypeChoice[] {
  const all = allResearchTypes()
  const ranked = order.filter((id, i) => id !== 'unknown' && order.indexOf(id) === i && all.some((t) => t.id === id))
  const ordered = [...ranked.map((id) => all.find((t) => t.id === id)!), ...all.filter((t) => t.id !== 'unknown' && !ranked.includes(t.id)), ...all.filter((t) => t.id === 'unknown')]
  return ordered.map((t, i) => ({ ...t, suggested: ranked.length > 0 && i === 0 }))
}

export const isResearchTypeId = (v: unknown): v is ResearchTypeId => allResearchTypes().some((t) => t.id === v)
export const researchTypeInfo = (id: ResearchTypeId): ResearchTypeInfo => allResearchTypes().find((t) => t.id === id) ?? RESEARCH_TYPES[RESEARCH_TYPES.length - 1]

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

/**
 * What a study of each type usually asks, in the order of an interview, as questions: the template of a blank study. The AI adapts them to the study's research goal, audience profile and
 * learning objectives; when no model answers they are used as they are (they read well on their own).
 */
export const TYPE_TEMPLATES: Record<Exclude<BuiltInResearchTypeId, 'unknown'>, string[]> = {
  concept: ['What is your first reaction to this? Please say it in your own words.', 'In your own words, what is this and what is it for?', 'What appeals to you most about it, and what does not appeal to you?', 'How relevant and believable is it for someone like you?', 'How likely would you be to try or buy it, and why?', 'What would make it better for you?'],
  ad: ['What is your first reaction to this ad? Please say it in your own words.', 'What do you think the ad is trying to tell you?', 'Which moments or details did you notice or remember most?', 'What does the ad make you think or feel about the brand?', 'Does it make you want to do anything, and why?', 'What would make the ad stronger for you?'],
  packaging: ['What is your first impression of this pack, as if you saw it on the shelf?', 'What do you notice first, and what do you understand about the product from it?', 'Does the pack tell you what you need to choose it? What is missing?', 'How easy is it to open, hold and use?', 'How does it compare with what you buy now?', 'What would you change about it?'],
  usability: ['What do you expect to be able to do here?', 'Please complete the task as you normally would, and tell us what you are thinking as you go.', 'Where did you hesitate or get stuck, and why?', 'What was clear, and what was confusing?', 'How easy was it overall, and why?', 'What is the first thing you would change?'],
  'website-journey': ['What brought you here, and what did you want to do?', 'Please go through the site as you normally would, and tell us what you are thinking at each step.', 'What helped you move forward, and what slowed you down?', 'Was there anything you expected to find and did not?', 'How did you feel at the key moments of the journey?', 'What would have made the journey easier?'],
  'digital-shop-along': ['What are you planning to buy today, and why?', 'How do you search for and compare products online? Please show us as you go.', 'What makes you choose one product or site over another?', 'What frustrates you, or reassures you, along the way?', 'How do you decide to buy or to leave?', 'What would improve the experience for you?'],
  'ethnography-shop-along': ['What are you planning to buy today, and why?', 'Where do you go in the shop, and where do you stop?', 'What do you look at, pick up or put back, and why?', 'How do you choose between products?', 'What influences your final choice?', 'What would you change about this shop?'],
  'in-home': ['How do you use the product at home day to day?', 'When, where and with whom do you use it?', 'What works well in your routine, and what gets in the way?', 'What surprised you, for better or worse?', 'How does it compare with what you used before?', 'Will you keep using it, and why?'],
  empathy: ['Tell me about your life and routine around this topic.', 'What matters most to you here, and why?', 'Think of the last time it came up: what happened and how did you feel?', 'What frustrates or worries you about it?', 'What have you tried to make it better?', 'What would make it better for you?'],
  sensory: ['What is your first impression of how it looks and smells?', 'How would you describe the taste, texture and aftertaste?', 'What do you like most and least about it?', 'How does it compare with what you usually have?', 'When would you have it?', 'How likely would you be to buy it, and why?'],
  onboarding: ['What did you expect before you started?', 'Please go through the first steps and tell us what you are thinking as you go.', 'What was clear, and what was confusing?', 'Where did you need help or want to give up?', 'How confident do you feel using it now?', 'What would have made the start easier?'],
  churn: ['What led you to start, and what were you hoping for?', 'How did your use change over time?', 'Tell me about the moment you decided to leave: what triggered it?', 'What did you try before leaving?', 'What would have kept you?', 'What do you use now, and what would bring you back?'],
  unboxing: ['What is your first impression as the box arrives?', 'Please open it step by step and tell us what you are thinking.', 'What do you notice, feel and understand about the product?', 'What delights or disappoints you?', 'How does the packaging shape your view of the brand?', 'What would you change?'],
}
for (const t of RESEARCH_TYPES) if (t.id !== 'unknown') t.template = TYPE_TEMPLATES[t.id as Exclude<BuiltInResearchTypeId, 'unknown'>]

/** Words that point at each type, for ranking the choices by rules when no model answers (a phrase counts more: `PHRASES`). */
const KEYWORDS: Record<Exclude<BuiltInResearchTypeId, 'unknown'>, string[]> = {
  concept: ['concept', 'concepts', 'idea', 'ideas', 'message', 'messaging', 'naming', 'positioning', 'proposition'],
  ad: ['ad', 'ads', 'advert', 'advertising', 'campaign', 'commercial', 'creative'],
  packaging: ['packaging', 'package', 'label', 'shelf', 'bottle', 'pack'],
  usability: ['usability', 'prototype', 'interface', 'navigate', 'navigation', 'clickable', 'checkout', 'app'],
  'website-journey': ['website', 'journey', 'funnel', 'conversion', 'landing'],
  'digital-shop-along': ['shopping', 'ecommerce', 'cart', 'basket', 'shop'],
  'ethnography-shop-along': ['store', 'in-store', 'retail', 'aisle', 'shopper', 'ethnography'],
  'in-home': ['household', 'routine', 'usage', 'kitchen', 'home'],
  empathy: ['empathy', 'feelings', 'motivations', 'lives', 'worries'],
  sensory: ['taste', 'flavor', 'flavour', 'smell', 'texture', 'sensory'],
  onboarding: ['onboarding', 'activation', 'setup', 'getting'],
  churn: ['churn', 'cancel', 'cancelled', 'cancellation', 'leave', 'left', 'stay', 'retention', 'subscription', 'subscribers', 'subscribe'],
  unboxing: ['unboxing', 'unbox', 'opening', 'gift'],
}

/**
 * The research types ranked by relevance to a brief (the study's name, goal and questions), by rules: a type whose phrase is in the text first, then by how many of its words the text
 * uses; the types the researcher defined count by the words of their name and description. Types with no match are left out (the choice list adds them after, in the table's order).
 */
export function rankResearchTypes(brief: string): ResearchTypeId[] {
  const text = brief.toLowerCase()
  const words = new Set(text.match(/[\p{L}\p{N}-]+/gu) ?? [])
  const score = (t: ResearchTypeInfo) => {
    let n = 0
    if (PHRASES[t.id as BuiltInResearchTypeId]?.test(brief)) n += 5
    for (const k of KEYWORDS[t.id as Exclude<BuiltInResearchTypeId, 'unknown'>] ?? []) if (words.has(k)) n += 1
    if (t.custom) for (const w of `${t.label} ${t.description ?? ''}`.toLowerCase().match(/[\p{L}]{4,}/gu) ?? []) if (words.has(w)) n += 1
    return n
  }
  return allResearchTypes()
    .filter((t) => t.id !== 'unknown')
    .map((t) => ({ id: t.id, n: score(t) }))
    .filter((x) => x.n > 0)
    .sort((a, b) => b.n - a.n)
    .map((x) => x.id)
}

/**
 * What the AI is told about the kind of study, whatever the method: the type's name, what the researcher said it is (a type they defined) and what such a study usually asks about. Empty for
 * Not sure or no type. It is context for the AI assistant, never an instruction to change the researcher's questions.
 */
export function researchTypeLine(id: ResearchTypeId | undefined): string {
  if (!id || id === 'unknown') return ''
  const t = researchTypeInfo(id)
  return `Research type: ${t.label}${t.description ? ` (${t.description})` : ''}.${t.template?.length ? ` Studies of this type usually ask about: ${t.template.join('; ')}.` : ''}`
}
