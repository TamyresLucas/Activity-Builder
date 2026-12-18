import { METHODS } from './methods'
import type { ActivityOptions, QuestionKind, ResearchMethod } from './types'

/**
 * The study types of the app (what the step still calls the research method until the name is decided), all offered with the AI Interview data collection mode only. A study that starts from a list
 * of questions is not asked for one. Ids are readable kebab-case and every user-facing name comes from `label`, so a rename is one edit.
 */
export type BuiltInResearchTypeId =
  | 'concept-testing'
  | 'message-testing'
  | 'naming-testing'
  | 'ad-testing'
  | 'packaging-testing'
  | 'unboxing'
  | 'usability-testing'
  | 'prototype-testing'
  | 'website-digital-journeys'
  | 'digital-shop-along'
  | 'ethnography-shop-along'
  | 'in-home-usage-testing'
  | 'taste-sensory-testing'
  | 'onboarding-first-use'
  | 'consumer-empathy'
  | 'jobs-to-be-done'
  | 'churn-exit-interviews'
  | 'customer-satisfaction'
  | 'brand-perception'
  | 'pricing-value'
  | 'diary-study'
  | 'customer-journey'
  | 'win-loss'
  | 'employee-experience'
  | 'usage-attitudes'
  | 'card-sorting'
  | 'co-creation'
  | 'unknown'

/** A method of the list, or one the researcher defined (its id starts with `custom-`). */
export type ResearchTypeId = BuiltInResearchTypeId | (string & {})

/** Where respondents can take part: any device, a phone only, or a computer only. */
export type DeviceRestriction = 'any' | 'mobile' | 'desktop'

export type ResearchTypeFeature = 'stimuli' | 'url' | 'camera-flip'
/** What a type needs from the researcher: stimuli, a link, the length of a task, how many tasks happen in a store, how long a tasting or shop-along takes, the items to test, how many sessions. */
export type ResearchTypeNeedKind = 'stimuli' | 'url' | 'task-length' | 'tasks-in-store' | 'session-length' | 'items' | 'session-count'
/** `asked`: the chat asks for it when it is missing. A need marked not asked (optional, or one that only informs) is never asked for and never blocks. */
export interface ResearchTypeNeed {
  kind: ResearchTypeNeedKind
  asked: boolean
  note?: string
}

/** A question of a type's template: its text, kind, the options of a choice question and, for a rating, the ends of its 5-point scale. */
export interface TemplateQuestion {
  text: string
  kind: QuestionKind
  options?: string[]
  scale?: { lowLabel: string; highLabel: string }
}

export type SuitedKind = 'open-ended' | 'closed-ended' | 'screen-recording'

export interface ResearchTypeInfo {
  id: ResearchTypeId
  label: string
  device: DeviceRestriction
  /** The question types that suit this study. */
  suited: SuitedKind[]
  /** Question types the study should not use. */
  excludes: QuestionKind[]
  /** What the study usually needs beside questions. */
  features: ResearchTypeFeature[]
  /** What the researcher is asked for before the study is built (data only: the chat reads it; no step asks for it yet). */
  needs?: ResearchTypeNeed[]
  /** For a type that is desktop with a link and any device without one: the device when a link is given (`device` is the one without). */
  deviceWithUrl?: DeviceRestriction
  /** What the method is for (the list's own words, or what the researcher said for one they defined): the AI reads it as context for the study. */
  description?: string
  /** The data collection modes it is offered with; unset means every mode (Custom and the ones the researcher defined). */
  modes?: ResearchMethod[]
  /** What a study of this method usually asks about, in the order of an interview: the template the AI adapts to the study's goal, audience and learning objectives. */
  template?: TemplateQuestion[]
  /** A method the researcher defined. */
  custom?: boolean
}

const OPEN_CLOSED: SuitedKind[] = ['open-ended', 'closed-ended']
const SCREEN: SuitedKind[] = ['screen-recording', 'open-ended', 'closed-ended']
const NO_SCREEN: QuestionKind[] = ['screen-recording']

const AI_LED: ResearchMethod[] = ['ai-interview']

const need = (kind: ResearchTypeNeedKind, asked = true, note?: string): ResearchTypeNeed => ({ kind, asked, ...(note ? { note } : {}) })

export const RESEARCH_TYPES: ResearchTypeInfo[] = [
  { id: 'concept-testing', label: 'Concept Testing', modes: AI_LED, description: 'Showing a product or service idea and learning how well people understand it, whether it appeals and what would stop them from trying it.', device: 'any', suited: OPEN_CLOSED, excludes: NO_SCREEN, features: ['stimuli'], needs: [need('stimuli', true, 'upload, or describe and say how many')] },
  { id: 'message-testing', label: 'Message Testing', modes: AI_LED, description: 'Showing a message, claim or tagline (as an image or as text) and learning whether it is understood, believed and persuasive.', device: 'any', suited: OPEN_CLOSED, excludes: NO_SCREEN, features: ['stimuli'], needs: [need('stimuli', true, 'or the messages as text')] },
  { id: 'naming-testing', label: 'Naming Testing', modes: AI_LED, description: 'Testing candidate names for a product, service or brand: what they bring to mind, how they sound and how well they fit.', device: 'any', suited: OPEN_CLOSED, excludes: NO_SCREEN, features: ['stimuli'], needs: [need('items', true, 'the names to test'), need('stimuli', false, 'optional')] },
  { id: 'ad-testing', label: 'Ad Testing', modes: AI_LED, description: 'Showing an advertisement and learning what people recall, which message they take away and how it makes them feel.', device: 'any', suited: OPEN_CLOSED, excludes: NO_SCREEN, features: ['stimuli'], needs: [need('stimuli')] },
  { id: 'packaging-testing', label: 'Packaging Testing', modes: AI_LED, description: 'Showing a package design and learning first impressions, what stands out, what is hard to find and how it looks next to other products.', device: 'mobile', suited: OPEN_CLOSED, excludes: NO_SCREEN, features: ['stimuli', 'camera-flip'], needs: [need('stimuli')] }, // camera flip useful: a feature, never asked
  { id: 'unboxing', label: 'Unboxing', modes: AI_LED, description: 'Watching people open a physical product for the first time, on camera, and learning what they expect, notice and feel.', device: 'mobile', suited: OPEN_CLOSED, excludes: NO_SCREEN, features: ['camera-flip'], needs: [] },
  { id: 'usability-testing', label: 'Usability Testing', modes: AI_LED, description: 'Asking people to complete a task on a live site or app while thinking aloud, and learning where they hesitate, get confused or fail.', device: 'desktop', suited: SCREEN, excludes: [], features: ['url'], needs: [need('url'), need('task-length')] },
  { id: 'prototype-testing', label: 'Prototype Testing', modes: AI_LED, description: 'Asking people to explore an early design and try a main task while thinking aloud, and learning what works before it is built.', device: 'desktop', suited: SCREEN, excludes: [], features: ['url'], needs: [need('url'), need('task-length')] },
  // Desktop when a link is given (the screen is recorded), any device without one (respondents recall a past journey). The device model has one value per type, so `device` is the one without a link (any)
  // and `deviceWithUrl` the one with it; the device settings follow `device`, and whoever has a link may narrow them to a computer.
  { id: 'website-digital-journeys', label: 'Website / Digital Journeys', modes: AI_LED, description: 'Walking through an online journey, live on a site or recalled from the last time, and learning where people start, compare, hesitate and decide.', device: 'any', deviceWithUrl: 'desktop', suited: SCREEN, excludes: [], features: ['url'], needs: [need('url', false, 'only for a live task; without one, respondents recall a past journey')] },
  { id: 'digital-shop-along', label: 'Digital Shop-along', modes: AI_LED, description: 'Watching people shop online live, on a site, while they say what they look at and why, to learn how they choose and what makes them hesitate.', device: 'desktop', suited: SCREEN, excludes: [], features: ['url'], needs: [need('url'), need('session-length', true, 'how long the shop-along takes')] },
  { id: 'ethnography-shop-along', label: 'Ethnography Shop-along', modes: AI_LED, description: 'Following people through a real store trip on their phone, with short prompts, to learn how they find, compare and choose products in place.', device: 'mobile', suited: OPEN_CLOSED, excludes: NO_SCREEN, features: ['camera-flip'], needs: [need('tasks-in-store', true, 'how many tasks happen in the store')] },
  { id: 'in-home-usage-testing', label: 'In-Home Usage Testing', modes: AI_LED, description: 'Learning how a product fits into daily life at home, with the respondent showing where and how they use it.', device: 'mobile', suited: OPEN_CLOSED, excludes: NO_SCREEN, features: ['camera-flip'], needs: [need('session-count', false, 'one session per interview; the setup informs the researcher and never blocks')] },
  // Any device; the camera flip applies on mobile only.
  { id: 'taste-sensory-testing', label: 'Taste / Sensory Testing', modes: AI_LED, description: 'Having people taste or try a product and describe smell, flavor, texture and aftertaste, one sense at a time.', device: 'any', suited: OPEN_CLOSED, excludes: NO_SCREEN, features: ['camera-flip'], needs: [need('session-length', true, 'how long the tasting takes')] },
  { id: 'onboarding-first-use', label: 'Onboarding / First-Use', modes: AI_LED, description: 'Walking through setup and first use in order, to learn what people expect, where they get confused and when the value becomes clear.', device: 'any', suited: OPEN_CLOSED, excludes: NO_SCREEN, features: [], needs: [need('session-count', false, 'one session per interview when it spans more than one')] },
  { id: 'consumer-empathy', label: 'Consumer Empathy', modes: AI_LED, description: "Broad, exploratory conversations about a person's life and needs, not about a product.", device: 'any', suited: OPEN_CLOSED, excludes: NO_SCREEN, features: [], needs: [] },
  { id: 'jobs-to-be-done', label: 'Jobs-to-Be-Done', modes: AI_LED, description: 'Rebuilding the timeline of a choice, from the first struggle to the solution chosen, to learn the job people hire a product for.', device: 'any', suited: OPEN_CLOSED, excludes: NO_SCREEN, features: [], needs: [] },
  { id: 'churn-exit-interviews', label: 'Churn / Exit Interviews', modes: AI_LED, description: 'Asking, in a gentle tone, people who stopped using a product or service what worked, what stopped working and what might bring them back.', device: 'any', suited: OPEN_CLOSED, excludes: NO_SCREEN, features: [], needs: [] },
  { id: 'customer-satisfaction', label: 'Customer Satisfaction', modes: AI_LED, description: 'Asking current customers how satisfied they are with a product, service or experience, what drives that and what would make it better.', device: 'any', suited: OPEN_CLOSED, excludes: NO_SCREEN, features: [], needs: [] },
  { id: 'brand-perception', label: 'Brand Perception', modes: AI_LED, description: 'Learning what people think and feel about a brand, what they link it with and how it compares with its competitors.', device: 'any', suited: OPEN_CLOSED, excludes: NO_SCREEN, features: ['stimuli'], needs: [need('stimuli', false, 'optional: logos or brand assets')] },
  { id: 'pricing-value', label: 'Pricing / Value', modes: AI_LED, description: 'Showing a product and its price and learning what people expect to pay, what feels fair and when it becomes too expensive.', device: 'any', suited: OPEN_CLOSED, excludes: NO_SCREEN, features: ['stimuli'], needs: [need('items', true, 'the prices or price points to test'), need('stimuli', false, 'optional: the product or offer')] },
  { id: 'diary-study', label: 'Diary Study', modes: AI_LED, description: 'Checking in with people several times over days or weeks to learn how an experience, habit or product use changes over time.', device: 'mobile', suited: OPEN_CLOSED, excludes: NO_SCREEN, features: ['camera-flip'], needs: [need('session-count', true, 'how many entries, one interview each'), need('session-length', false, 'how many days the diary runs')] },
  { id: 'customer-journey', label: 'Customer Journey / Path to Purchase', modes: AI_LED, description: 'Rebuilding a recent purchase step by step, across stores, sites, apps and people, to learn where people look, compare and decide.', device: 'any', suited: OPEN_CLOSED, excludes: NO_SCREEN, features: [], needs: [] },
  { id: 'win-loss', label: 'Win / Loss Interviews', modes: AI_LED, description: 'Asking recent buyers, often businesses, why they chose or turned down a product over its competitors and what tipped the decision.', device: 'any', suited: OPEN_CLOSED, excludes: NO_SCREEN, features: [], needs: [] },
  { id: 'employee-experience', label: 'Employee Experience', modes: AI_LED, description: 'Asking employees about their work, team and workplace to learn what helps them do well, what gets in the way and what would make them stay.', device: 'any', suited: OPEN_CLOSED, excludes: NO_SCREEN, features: [], needs: [] },
  { id: 'usage-attitudes', label: 'Usage & Attitudes', modes: AI_LED, description: 'Learning how people use a product category, how often and why, and what they believe and feel about it and its brands.', device: 'any', suited: OPEN_CLOSED, excludes: NO_SCREEN, features: [], needs: [] },
  { id: 'card-sorting', label: 'Card Sorting', modes: AI_LED, description: 'Asking people to group and name a set of topics, features or menu items, to learn how they expect content to be organized.', device: 'any', suited: OPEN_CLOSED, excludes: NO_SCREEN, features: [], needs: [need('items', true, 'the cards: the topics or labels to sort')] }, // a spoken card sort: no drag-and-drop question type
  { id: 'co-creation', label: 'Co-creation / Ideation', modes: AI_LED, description: 'Inviting people to suggest, build on and improve ideas for a product, service or experience, instead of only reacting to finished ones.', device: 'any', suited: OPEN_CLOSED, excludes: NO_SCREEN, features: ['stimuli'], needs: [need('stimuli', false, 'optional: a starting idea')] },
  { id: 'unknown', label: 'Custom', device: 'any', suited: ['open-ended'], excludes: NO_SCREEN, features: [] },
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

/** The methods of the list, then the ones the researcher defined, then Custom; with a data collection mode, only the ones offered with it. */
export const allResearchTypes = (method?: ResearchMethod): ResearchTypeInfo[] =>
  [...RESEARCH_TYPES.filter((t) => t.id !== 'unknown'), ...CUSTOM_RESEARCH_TYPES, ...RESEARCH_TYPES.filter((t) => t.id === 'unknown')].filter((t) => !method || !t.modes || t.modes.includes(method))

/** Whether a research method can be used with a data collection mode (Custom and the ones the researcher defined can). */
export const fitsMode = (id: ResearchTypeId, method: ResearchMethod): boolean => {
  const t = researchTypeInfo(id)
  return !t.modes || t.modes.includes(method)
}

export interface TypeChoice extends ResearchTypeInfo {
  /** The type that suits what was read from the brief best, shown first. */
  suggested: boolean
}

/**
 * The research types as the choice step lists them, most relevant first. `order` is the ranking (by the AI, or by rules when no model answers: `rankResearchTypes`); a type it does not
 * mention follows in the table's order, then the types the researcher defined, and Custom is last. The first of a ranking that says something is marked as suggested.
 */
export function researchTypeChoices(order: ResearchTypeId[] = [], method?: ResearchMethod): TypeChoice[] {
  const all = allResearchTypes(method)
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
  return t.device === 'any' ? null : `Set by the research method: ${t.label} is ${DEVICE_LABELS[t.device]}.`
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
 * A research method read by rules from the words of the brief, for when no model has named one. Deliberately conservative: it answers only when exactly one type's
 * wording is present, and otherwise says nothing (the researcher picks one in the Summary). The phrases are a first proposal, not a list from the spec.
 */
const PHRASES: Partial<Record<ResearchTypeId, RegExp>> = {
  'concept-testing': /\bconcept\s+(?:test|valid|screen)\w*\b|\bvalue\s+proposition\b|\bproduct\s+ideas?\b/i,
  'message-testing': /\bmessag(?:e|ing)\s+test\w*\b|\btagline\b|\bclaims?\s+test\w*\b/i,
  'naming-testing': /\bnam(?:e|ing)\s+test\w*\b|\bnaming\b|\bbrand\s+nam(?:e|es|ing)\b/i,
  'ad-testing': /\bads?\s+test\w*\b|\badvertis\w*\s+(?:test|research|effectiveness|copy)\w*\b|\bcreative\s+test\w*\b/i,
  'packaging-testing': /\bpackag(?:e|ing)\b/i,
  'unboxing': /\bunbox\w*\b/i,
  'usability-testing': /\busability\s+(?:test|stud|session|research)\w*\b/i,
  'prototype-testing': /\bprototype\s+(?:test|stud|feedback|research)\w*\b|\btest(?:ing)?\s+(?:a|an|the|our)\s+(?:early\s+)?prototype\b/i,
  'website-digital-journeys': /\bwebsite\s+(?:journey|test)\w*\b|\bdigital\s+journey\w*\b|\bonline\s+journey\w*\b/i,
  'digital-shop-along': /\b(?:digital|online|e-?commerce)\s+shop[\s-]?along\b|\bonline\s+shopping\s+(?:session|stud)\w*\b/i,
  'ethnography-shop-along': /\bethnograph\w*\b|\bin-?store\s+shop[\s-]?along\b|\bstore\s+(?:trip|visit)s?\b|\bshop[\s-]?along\s+in\s+(?:a\s+|the\s+)?stores?\b/i,
  'in-home-usage-testing': /\bin-?home\b|\bhome\s+use\b|\bhome\s+usage\b|\busage\s+test\w*\b/i,
  'taste-sensory-testing': /\btaste\b|\btasting\b|\bsensory\b|\bflavou?r\s+test\w*\b/i,
  'onboarding-first-use': /\bonboarding\b|\bfirst[\s-]use\b|\bfirst-time\s+use\b/i,
  'consumer-empathy': /\bconsumer\s+empathy\b|\bempathy\s+(?:interview|stud|research)\w*\b/i,
  'jobs-to-be-done': /\bjobs?[\s-]to[\s-]be[\s-]done\b|\bjtbd\b/i,
  'churn-exit-interviews': /\bchurn\b|\bexit\s+(?:interview|stud)\w*\b|\bcancell?ation\b/i,
  'customer-satisfaction': /\bcustomer\s+satisfaction\b|\bcsat\b|\bnet\s+promoter\b|\bnps\b/i,
  'brand-perception': /\bbrand\s+(?:perception|health|image|equity|awareness)\b/i,
  'pricing-value': /\bpric(?:e|ing)\s+(?:test|research|sensitiv|stud)\w*\b|\bwillingness\s+to\s+pay\b|\bwtp\b|\bvan\s+westendorp\b/i,
  'diary-study': /\bdiar(?:y|ies)\s+(?:stud|entr|research)\w*\b|\blongitudinal\b/i,
  'customer-journey': /\bpath\s+to\s+purchase\b|\b(?:purchase|decision|customer)\s+journey\w*\b/i,
  'win-loss': /\bwin[\s/-]+loss\b|\blost\s+deals?\b/i,
  'employee-experience': /\bemployee\s+(?:experience|engagement|well-?being|satisfaction)\b|\bstaff\s+survey\b/i,
  'usage-attitudes': /\busage\s+(?:and|&)\s+attitudes?\b|\bu\s*&\s*a\b|\battitudes?\s+(?:and|&)\s+usage\b/i,
  'card-sorting': /\bcard\s+sort\w*\b|\binformation\s+architecture\b|\btree\s+test\w*\b/i,
  'co-creation': /\bco-?creation\b|\bideation\b|\bco-?design\b/i,
}

export function detectResearchType(text: string, method?: ResearchMethod): ResearchTypeId | undefined {
  const hits = (Object.entries(PHRASES) as [ResearchTypeId, RegExp][]).filter(([id, re]) => re.test(text) && (!method || fitsMode(id, method))).map(([id]) => id)
  return hits.length === 1 ? hits[0] : undefined
}

/** Question builders for the templates below. */
const o = (text: string): TemplateQuestion => ({ text, kind: 'open-end' })
const rate = (text: string, lowLabel: string, highLabel: string): TemplateQuestion => ({ text, kind: 'rating', scale: { lowLabel, highLabel } })
const one = (text: string, options: string[]): TemplateQuestion => ({ text, kind: 'select-one', options })
const screen = (text: string): TemplateQuestion => ({ text, kind: 'screen-recording' })

/**
 * What a study of each type usually asks, in the order of an interview, as questions (text, kind, options, a rating's scale ends): the template of a blank study. The AI adapts them to the study's research goal, audience profile and
 * learning objectives; when no model answers they are used as they are (they read well on their own). Eight each, at most one closed question, no notes per type (decided 2026-11-02).
 */
export const TYPE_TEMPLATES: Record<Exclude<BuiltInResearchTypeId, 'unknown'>, TemplateQuestion[]> = {
  'concept-testing': [
    o('In your own words, what is this idea offering?'),
    o('What is your first reaction to this idea?'),
    o('What, if anything, is unclear or confusing about it?'),
    o('What, if anything, appeals to you about this idea?'),
    o('How does this idea compare with what you use today, if anything?'),
    o('What, if anything, would stop you from trying it?'),
    rate('How likely would you be to buy this if it were available?', 'Very unlikely', 'Very likely'),
    o('Of the ideas you saw today, which one would you most like to try?')
  ],
  'message-testing': [
    o('In your own words, what is this message telling you?'),
    o('What is your first reaction to this message?'),
    o('What, if anything, makes this message hard to understand?'),
    o('How believable is this message to you?'),
    o('What kind of brand do you picture saying this?'),
    o('How does this message make you feel about the product?'),
    rate('How likely would this message make you to learn more about the product?', 'Very unlikely', 'Very likely'),
    o('Of the messages you saw today, which one speaks to you most?')
  ],
  'naming-testing': [
    o('What comes to mind when you hear this name?'),
    o('How would you pronounce this name?'),
    o('What kind of product do you picture with this name?'),
    o('What, if anything, does this name remind you of?'),
    o('Now that you know what the product is, how well does the name fit it?'),
    o('What, if anything, would you change about this name?'),
    rate('How memorable is this name?', 'Not at all memorable', 'Very memorable'),
    o('Of the names you heard today, which one fits the product best?')
  ],
  'ad-testing': [
    o('In your own words, what was this ad about?'),
    o('Which brand was this ad for?'),
    o('What is the main message you took away from this ad?'),
    o('How did this ad make you feel?'),
    o('How does this ad compare with other ads you have seen for this kind of product, if any?'),
    o('What, if anything, would you do after seeing this ad?'),
    o('What, if anything, would make you skip this ad?'),
    rate('How much did you like this ad overall?', 'Did not like it at all', 'Liked it a lot')
  ],
  'packaging-testing': [
    o('What is your first impression of this package?'),
    o('What do you think is inside this package?'),
    o('What information on this package would you look for first?'),
    o('What, if anything, is hard to find on this package?'),
    o('How would this package look on a shelf next to other brands?'),
    o('What does this package tell you about the quality of the product?'),
    o('How does this package compare with the one you see in stores today?'),
    rate('How likely would you be to pick this package up in a store?', 'Very unlikely', 'Very likely')
  ],
  'unboxing': [
    o('Before you open it, what do you expect to find inside?'),
    o('Please open the package now and describe what you see as you go.'),
    o('What is your first reaction to what you found inside?'),
    o('How does what you found compare with what you expected?'),
    o('What, if anything, was difficult about opening it?'),
    o('What, if anything, stood out about how the contents are presented?'),
    o('What, if anything, that you expected to find was missing?'),
    rate('How satisfied are you with the unboxing experience?', 'Very dissatisfied', 'Very satisfied')
  ],
  'usability-testing': [
    o('What do you expect to be able to do on a site like this?'),
    screen('Using the link provided, try to complete the main task this site is for, saying out loud what you are thinking as you go.'),
    o('How did the task go for you?'),
    o('What, if anything, was confusing while you did the task?'),
    o('At what point, if any, did the site not do what you expected?'),
    rate('How easy or difficult was the task?', 'Very difficult', 'Very easy'),
    o('What, if anything, would you change to make the task easier?'),
    o('What, if anything, would stop you from using this site again?')
  ],
  'prototype-testing': [
    screen('This is an early design, so some parts may not work. Using the link provided, look around and say out loud what you think each screen is for.'),
    o('What do you think this product is for?'),
    o('What is your first impression of how it looks?'),
    screen('Using the link provided, try the main task this design is for, saying out loud what you are thinking as you go.'),
    o('What, if anything, did not work the way you expected?'),
    o('What, if anything, made it hard to find your way around?'),
    rate('How clear is the layout of the screens?', 'Very unclear', 'Very clear'),
    o('Of the designs you saw today, which one would you rather use?')
  ],
  'website-digital-journeys': [
    o('Tell me about the last time you looked for this kind of product online.'),
    o('Where did you start your search?'),
    o('Which sites or apps did you visit along the way?'),
    o('How did you compare the options you found?'),
    o('What, if anything, made you leave a site without going further?'),
    o('What, if anything, helped you make a decision?'),
    o('How, if at all, did you switch between devices along the way?'),
    screen('Using the link provided, show how you would look for this kind of product, saying out loud what you are thinking as you go.')
  ],
  'digital-shop-along': [
    o('What matters most to you when you shop for this kind of product online?'),
    screen('Using the link provided, shop for this kind of product as you normally would, saying out loud what you look at and why.'),
    o('What caught your attention first on the site?'),
    o('How did you choose between the options you looked at?'),
    o('What role, if any, did reviews or ratings play in your choice?'),
    o('What, if anything, made you hesitate along the way?'),
    o('What, if anything, would have stopped you from buying?'),
    rate('How satisfied are you with this shopping experience?', 'Very dissatisfied', 'Very satisfied')
  ],
  'ethnography-shop-along': [
    o('What are you planning to buy on this trip?'),
    o('Show us the aisle you go to first and tell us why you start there.'),
    o('What catches your eye as you look at this shelf?'),
    o('Pick up the products you are considering and tell us how you compare them.'),
    o('What, if anything, on the signs or displays helps you choose?'),
    o('What, if anything, makes it hard to find what you want in this store?'),
    o('Show us the product you chose and tell us why you chose it.'),
    o('What, if anything, would you change about shopping for this in a store?')
  ],
  'in-home-usage-testing': [
    o('Show us where you keep this product at home.'),
    o('Tell me about the first time you used it.'),
    o('How does this product fit into your daily routine?'),
    one('In the last 7 days, how many times did you use this product?', ['None', '1 to 2 times', '3 to 5 times', '6 or more times']),
    o('How, if at all, has your opinion of it changed since you started using it?'),
    o('What, if anything, did not work the way you expected?'),
    o('What, if anything, would you change about this product?'),
    o('How likely would you be to buy this product?')
  ],
  'taste-sensory-testing': [
    o('Before tasting, what do you notice about how it smells?'),
    o('What is your first impression of the flavor?'),
    o('How would you describe the texture?'),
    o('How would you describe the strength of the flavor?'),
    o('What, if anything, do you notice about the aftertaste?'),
    o('What, if anything, would you change about it?'),
    rate('How likely would you be to buy this product?', 'Very unlikely', 'Very likely'),
    o('Of the samples you tried today, which one did you prefer?')
  ],
  'onboarding-first-use': [
    o('Before you started, what did you expect this product to do for you?'),
    o('Tell me about signing up or setting it up.'),
    o('What, if anything, was confusing during setup?'),
    o('What was the first thing you did after setup?'),
    o('At what point, if any, did the value of the product become clear to you?'),
    o('At what moment, if any, did you think about giving up?'),
    o('How well did the product match what you expected?'),
    rate('How easy or difficult was it to get started?', 'Very difficult', 'Very easy')
  ],
  'consumer-empathy': [
    o('Walk me through a typical week for you.'),
    o('What matters most to you in your day-to-day life?'),
    o('Where does this topic fit into your everyday life?'),
    o('What, if anything, frustrates you about this part of your life?'),
    o('Tell me about a recent moment in this area that stood out to you.'),
    o('Who else, if anyone, is involved when it comes to this?'),
    o('How, if at all, have your needs here changed over the last few years?'),
    o('If you could change one thing about this part of your life, what would it be?')
  ],
  'jobs-to-be-done': [
    o('What was happening in your life right before you started looking for a solution like this?'),
    o('What, if anything, did you use or do before?'),
    o('What, if anything, made your old way of handling this stop working for you?'),
    o('What other options, if any, did you consider?'),
    o('What made you choose the one you use now?'),
    o('What does success look like for you when this works well?'),
    o('How do you want to feel when this is taken care of?'),
    o('What would make you switch to something else?')
  ],
  'churn-exit-interviews': [
    o('How did you use this product or service when it was working well for you?'),
    o('What, if anything, changed in how well it met your needs?'),
    o('Tell me about how you decided to stop using it.'),
    o('What other options, if any, did you look at?'),
    one('Which of these played the biggest part in your decision?', ['Price', 'Features', 'Customer service', 'A change in my needs', 'An offer from another company', 'Something else']),
    o('What, if anything, could have changed your mind at the time?'),
    o('What, if anything, would make you consider coming back?'),
    o('What would you tell the company to improve?')
  ],
  'customer-satisfaction': [
    rate('Overall, how satisfied are you with this product or service?', 'Very dissatisfied', 'Very satisfied'),
    o('What makes you feel that way?'),
    o('What do you value most about it?'),
    o('What, if anything, has disappointed or frustrated you?'),
    o('How would you describe it to a friend or colleague?'),
    o('What would make your experience better?')
  ],
  'brand-perception': [
    o('What comes to mind when you think of this brand?'),
    o('How did you first come across this brand?'),
    o('What words would you use to describe this brand?'),
    o('If this brand were a person, how would you describe them?'),
    o('How does this brand compare with others you know in this category?'),
    o('What, if anything, makes you trust or distrust this brand?'),
    rate('How well does this brand fit someone like you?', 'Not at all well', 'Very well'),
    o('What, if anything, would change how you feel about this brand?')
  ],
  'pricing-value': [
    o('What do you pay today for this kind of product, if anything?'),
    o('What would you expect a product like this to cost?'),
    o('At what price, if any, would it start to feel expensive?'),
    o('At what price, if any, would it feel too cheap to trust?'),
    o('What, if anything, would make it worth paying more for?'),
    o('How does this price compare with other options you know?'),
    rate('How fair does this price feel to you?', 'Very unfair', 'Very fair'),
    o('Of the options you saw today, which feels like the best value?')
  ],
  'diary-study': [
    o('Tell me about the last time you did this since your previous entry.'),
    o('Where were you at the time?'),
    o('What led you to do it at that moment?'),
    o('What went well this time?'),
    o('What, if anything, was frustrating or got in the way?'),
    o('If you can, please show us what you used or where you were.'),
    rate('How did this time compare with usual?', 'Much worse', 'Much better'),
    o('What, if anything, has changed since you started this diary?')
  ],
  'customer-journey': [
    o('Tell me about the last time you bought this kind of product.'),
    o('What first made you start thinking about buying it?'),
    o('Where did you look for information, online or in person?'),
    o('Who, if anyone, did you talk to before deciding?'),
    o('Which options did you compare before deciding?'),
    o('What made you choose the one you bought?'),
    one('Where did you finally buy it?', ['In a store', 'On a website', 'In an app', 'By phone', 'Somewhere else']),
    o('What, if anything, would have made the process easier?')
  ],
  'win-loss': [
    o('What problem were you trying to solve when you started looking?'),
    o('Which options did you consider?'),
    o('Who else had a say in the decision?'),
    o('How did each option compare on what mattered most to you?'),
    one('Which of these played the biggest part in your final choice?', ['Price', 'Features', 'Ease of use', 'Support and service', 'Trust in the company', 'Something else']),
    o('What, if anything, nearly changed your decision?'),
    o('How did the buying process feel to you?'),
    o('What advice would you give each company you considered?')
  ],
  'employee-experience': [
    o('Tell me about a typical day in your role.'),
    o('What part of your work do you find most rewarding?'),
    o('What, if anything, gets in the way of doing your best work?'),
    o('How supported do you feel by your manager and team?'),
    o('What, if anything, affects your wellbeing at work?'),
    rate('How likely are you to still be working here in a year?', 'Very unlikely', 'Very likely'),
    o('What one change would most improve your experience at work?'),
    o('What else would you like leadership to know?')
  ],
  'usage-attitudes': [
    o('Tell me about how this kind of product fits into your life.'),
    o('What did you last use it for?'),
    one('How often have you used this kind of product in the last month?', ['Every day', 'A few times a week', 'About once a week', 'Less than once a week', 'Not at all']),
    o('What made you choose the brands you use?'),
    o('What do you like most about the products in this category?'),
    o('What, if anything, frustrates you about them?'),
    o('How has the way you use them changed over time?'),
    o('What would make you use them more, or less?')
  ],
  'card-sorting': [
    o('Looking at these items, which ones seem to belong together?'),
    o('What name would you give each group?'),
    o('Which items, if any, were hard to place?'),
    o('Which items, if any, did you not understand?'),
    o('Where would you expect to find the item you would use most?'),
    o('What, if anything, is missing from this list?'),
    o('How would you describe the way you grouped them?'),
    rate('How easy was it to group these items?', 'Very difficult', 'Very easy')
  ],
  'co-creation': [
    o('Tell me about a recent time this part of your life did not go the way you wanted.'),
    o('If you could design the perfect solution, what would it do?'),
    o('What would it look or feel like to use?'),
    o('What would you add to or change about the idea you just saw?'),
    o('What, if anything, would you remove from it?'),
    o('Who else do you think this would help?'),
    o('What, if anything, would stop people from using it?'),
    rate('How excited would you be to use the idea as you shaped it?', 'Not at all excited', 'Very excited')
  ],
}
for (const t of RESEARCH_TYPES) if (t.id !== 'unknown') t.template = TYPE_TEMPLATES[t.id as Exclude<BuiltInResearchTypeId, 'unknown'>]

/** Words that point at each type, for ranking the choices by rules when no model answers (a phrase counts more: `PHRASES`). */
const KEYWORDS: Record<Exclude<BuiltInResearchTypeId, 'unknown'>, string[]> = {
  'concept-testing': ['concept', 'concepts', 'idea', 'ideas', 'proposition', 'positioning', 'sketch', 'appeal'],
  'message-testing': ['message', 'messages', 'messaging', 'tagline', 'slogan', 'claim', 'claims', 'copy'],
  'naming-testing': ['name', 'names', 'naming', 'pronounce', 'memorable'],
  'ad-testing': ['ad', 'ads', 'advertisement', 'advertising', 'campaign', 'commercial', 'creative', 'recall'],
  'packaging-testing': ['packaging', 'package', 'packs', 'shelf', 'label', 'pack'],
  'unboxing': ['unboxing', 'unbox', 'parcel'],
  'usability-testing': ['usability', 'task', 'tasks', 'site', 'website', 'app', 'interface', 'think-aloud'],
  'prototype-testing': ['prototype', 'prototypes', 'mockup', 'wireframe', 'figma', 'design', 'screens'],
  'website-digital-journeys': ['journey', 'journeys', 'website', 'online', 'digital', 'funnel', 'visit'],
  'digital-shop-along': ['shop-along', 'shopalong', 'shopping', 'ecommerce', 'e-commerce', 'retailer', 'checkout', 'cart'],
  'ethnography-shop-along': ['ethnography', 'store', 'stores', 'in-store', 'aisle', 'shopper', 'retail', 'shelf'],
  'in-home-usage-testing': ['home', 'in-home', 'usage', 'daily', 'routine', 'household'],
  'taste-sensory-testing': ['taste', 'tasting', 'sensory', 'flavor', 'flavour', 'texture', 'smell', 'aroma', 'food', 'beverage'],
  'onboarding-first-use': ['onboarding', 'first-use', 'setup', 'signup', 'activation', 'getting-started', 'newcomers'],
  'consumer-empathy': ['empathy', 'lifestyle', 'everyday', 'exploratory'],
  'jobs-to-be-done': ['jobs', 'job', 'jtbd', 'switching', 'struggle', 'hire', 'motivation'],
  'churn-exit-interviews': ['churn', 'cancel', 'cancelled', 'cancellation', 'leave', 'left', 'retention', 'subscription', 'subscribers', 'lapsed'],
  'customer-satisfaction': ['satisfaction', 'satisfied', 'dissatisfied', 'csat', 'nps', 'recommend', 'loyalty', 'experience'],
  'brand-perception': ['brand', 'brands', 'perception', 'image', 'equity', 'reputation', 'awareness', 'associations'],
  'pricing-value': ['price', 'prices', 'pricing', 'cost', 'value', 'afford', 'expensive', 'cheap', 'wtp'],
  'diary-study': ['diary', 'diaries', 'longitudinal', 'entries', 'habit', 'habits', 'weeks'],
  'customer-journey': ['purchase', 'buying', 'bought', 'decision', 'touchpoints', 'channels', 'omnichannel', 'path-to-purchase'],
  'win-loss': ['win', 'loss', 'deal', 'deals', 'prospect', 'prospects', 'vendor', 'vendors', 'procurement', 'b2b'],
  'employee-experience': ['employee', 'employees', 'staff', 'workplace', 'manager', 'wellbeing', 'well-being', 'engagement', 'hr', 'colleagues'],
  'usage-attitudes': ['usage', 'attitudes', 'category', 'frequency', 'u&a'],
  'card-sorting': ['cards', 'sort', 'sorting', 'navigation', 'menu', 'categories', 'labels', 'architecture'],
  'co-creation': ['ideation', 'co-creation', 'cocreation', 'brainstorm', 'co-design', 'imagine'],
}

/**
 * The research types ranked by relevance to a brief (the study's name, goal and questions), by rules: a type whose phrase is in the text first, then by how many of its words the text
 * uses; the types the researcher defined count by the words of their name and description. Types with no match are left out (the choice list adds them after, in the table's order).
 */
export function rankResearchTypes(brief: string, method?: ResearchMethod): ResearchTypeId[] {
  const text = brief.toLowerCase()
  const words = new Set(text.match(/[\p{L}\p{N}-]+/gu) ?? [])
  const score = (t: ResearchTypeInfo) => {
    let n = 0
    if (PHRASES[t.id as BuiltInResearchTypeId]?.test(brief)) n += 5
    for (const k of KEYWORDS[t.id as Exclude<BuiltInResearchTypeId, 'unknown'>] ?? []) if (words.has(k)) n += 1
    if (t.custom) for (const w of `${t.label} ${t.description ?? ''}`.toLowerCase().match(/[\p{L}]{4,}/gu) ?? []) if (words.has(w)) n += 1
    return n
  }
  return allResearchTypes(method)
    .filter((t) => t.id !== 'unknown')
    .map((t) => ({ id: t.id, n: score(t) }))
    .filter((x) => x.n > 0)
    .sort((a, b) => b.n - a.n)
    .map((x) => x.id)
}

/**
 * What the AI is told about the kind of study, whatever the method: the type's name, what the researcher said it is (a type they defined) and what such a study usually asks about. Empty for
 * Custom or no type. It is context for the AI assistant, never an instruction to change the researcher's questions.
 */
export function researchTypeLine(id: ResearchTypeId | undefined): string {
  if (!id || id === 'unknown') return ''
  const t = researchTypeInfo(id)
  return `Research method: ${t.label}${t.description ? ` (${t.description})` : ''}.${t.template?.length ? ` Studies of this kind usually ask about: ${t.template.map((q) => q.text).join('; ')}.` : ''}`
}

/**
 * The settings each research method starts with (user, 2026-10-30, from the "Master Configuration Matrix" and the "Master Respondent Limits by Method"): how the study ends, whether the respondent is
 * recorded on video, whether the questions are randomized and which devices may take part. They are set when the method is chosen (in the intake, in Settings or by the chat) and the researcher
 * changes them freely afterwards; a change that no longer suits the method makes it Custom (`matchesMethodSettings`). Each only applies where the data collection mode has the setting (video, devices
 * and randomizing are for an AI interview; randomizing also for a self-paced study).
 */
export interface MethodSettings {
  /** The respondent limit: the default cap and the recommended range (`perLanguage`: for each language the study is in); null for no limit. */
  limit: { cap: number; min: number; max: number; perLanguage?: boolean } | null
  /** An end date this many days from now; null for none. */
  days: number | null
  /** On for every method (Tamy, 2026-12-18: every study is created with video recording on); the researcher can turn it off in the settings. */
  video: boolean
  randomize: boolean
  devices: 'both' | 'computer' | 'mobile'
}

const OPEN: Pick<MethodSettings, 'limit' | 'days'> = { limit: null, days: null }
const lim = (cap: number, min: number, max: number, perLanguage = false) => ({ limit: { cap, min, max, ...(perLanguage ? { perLanguage } : {}) }, days: null })

/** Each method's profile, adjusted after review: the rows of the two matrices are marked. */
export const METHOD_SETTINGS: Partial<Record<BuiltInResearchTypeId, MethodSettings>> = {
  // `devices` follows the type's device column: any -> both, mobile only -> mobile, desktop only -> computer.
  'concept-testing': { ...lim(40, 30, 60), video: true, randomize: false, devices: 'both' }, // a narrative runs in order
  'message-testing': { ...lim(40, 30, 60), video: true, randomize: false, devices: 'both' },
  'naming-testing': { ...lim(40, 30, 60), video: true, randomize: false, devices: 'both' }, // the name is shown alone first, then the product: in order
  'ad-testing': { ...lim(40, 30, 60), video: true, randomize: false, devices: 'both' }, // unaided recall comes before specifics
  'packaging-testing': { ...lim(30, 20, 50), video: true, randomize: false, devices: 'mobile' },
  'unboxing': { ...lim(20, 15, 30), video: true, randomize: false, devices: 'mobile' }, // the respondent opens the product on camera
  'usability-testing': { ...lim(15, 10, 30), video: true, randomize: false, devices: 'computer' },
  'prototype-testing': { ...lim(12, 8, 20), video: true, randomize: false, devices: 'computer' },
  'website-digital-journeys': { ...lim(20, 15, 30), video: true, randomize: false, devices: 'both' }, // any device, desktop only with a link (`deviceWithUrl`)
  'digital-shop-along': { ...lim(20, 15, 30), video: true, randomize: false, devices: 'computer' },
  'ethnography-shop-along': { ...lim(15, 10, 20), video: true, randomize: false, devices: 'mobile' },
  'in-home-usage-testing': { ...lim(15, 10, 20), video: true, randomize: false, devices: 'mobile' },
  'taste-sensory-testing': { ...lim(30, 20, 50), video: true, randomize: false, devices: 'both' }, // each sense is asked about on its own, in order
  'onboarding-first-use': { ...lim(20, 15, 30), video: true, randomize: false, devices: 'both' }, // setup and first use in order
  'consumer-empathy': { ...lim(20, 15, 30), video: true, randomize: false, devices: 'both' },
  'jobs-to-be-done': { ...lim(20, 15, 25), video: true, randomize: false, devices: 'both' }, // chronological storytelling: questions in order
  'churn-exit-interviews': { ...OPEN, video: true, randomize: false, devices: 'both' }, // always on, no cap
  'customer-satisfaction': { ...lim(40, 30, 60), video: true, randomize: false, devices: 'both' }, // the overall rating comes first, before the reasons
  // The nine added 2026-11-10 (user): limits and video are a proposal, to confirm with the product owner against the matrices.
  'brand-perception': { ...lim(30, 20, 50), video: true, randomize: false, devices: 'both' }, // unaided associations before comparisons
  'pricing-value': { ...lim(40, 30, 60), video: true, randomize: false, devices: 'both' }, // expectations before the price is judged
  'diary-study': { ...lim(15, 10, 25), video: true, randomize: false, devices: 'mobile' }, // one entry per interview, on the phone
  'customer-journey': { ...lim(20, 15, 30), video: true, randomize: false, devices: 'both' }, // the journey in order
  'win-loss': { ...lim(15, 10, 25), video: true, randomize: false, devices: 'both' },
  'employee-experience': { ...OPEN, video: true, randomize: false, devices: 'both' }, // sensitive and internal: no cap
  'usage-attitudes': { ...lim(30, 20, 50), video: true, randomize: false, devices: 'both' },
  'card-sorting': { ...lim(20, 15, 30), video: true, randomize: false, devices: 'both' },
  'co-creation': { ...lim(20, 15, 30), video: true, randomize: false, devices: 'both' }, // needs before ideas
}

/** Whether the method sets the recording (so the intake need not ask for it). */
export const setsVideo = (id: ResearchTypeId, method: ResearchMethod): boolean => !!METHOD_SETTINGS[id as BuiltInResearchTypeId] && METHODS[method].options.recordVideo

/**
 * How many times the limit counts: a live interview recruits 20% above the target to absorb cancellations, a limit per language counts once for each language the study is in, and the limit is for one
 * audience profile, so a study that targets several (`cohorts`) multiplies it.
 */
const limitScale = (limit: { perLanguage?: boolean }, options: ActivityOptions, method: ResearchMethod, cohorts: number) =>
  (method === 'live-interview' ? 1.2 : 1) * (limit.perLanguage && options.translateTo !== 'none' && options.translateTo !== options.language ? 2 : 1) * cohorts

/**
 * The options after the research method changes from `from` to `to`: a method with a restricted device switches off the other one (and gives it back when the next has none), then the method's own
 * settings are set where the data collection mode has them. `keep` lists options the researcher stated or confirmed, which are never changed.
 */
export function applyMethodSettings(options: ActivityOptions, from: ResearchTypeId | undefined, to: ResearchTypeId, method: ResearchMethod, keep: (keyof ActivityOptions)[] = [], cohorts = 1): ActivityOptions {
  const config = METHODS[method].options
  let next = config.devices ? applyDevices(options, from, to) : options
  const preset = METHOD_SETTINGS[to as BuiltInResearchTypeId]
  if (!preset) return next
  const set = (updates: Partial<ActivityOptions>) => {
    const allowed = Object.fromEntries(Object.entries(updates).filter(([k]) => !keep.includes(k as keyof ActivityOptions)))
    next = { ...next, ...allowed }
  }
  if (preset.limit) set({ limitRespondents: true, respondentLimit: Math.ceil(preset.limit.cap * limitScale(preset.limit, next, method, cohorts)) })
  else set({ limitRespondents: false })
  if (preset.days) {
    const end = new Date(Date.now() + preset.days * 86_400_000)
    end.setHours(23, 59, 0, 0)
    set({ endDate: end.toISOString() })
  } else set({ endDate: '' })
  if (config.recordVideo) set({ recordVideo: preset.video })
  if (config.randomizeOrder) set({ randomizeOrder: preset.randomize })
  if (config.devices && researchTypeInfo(to).device === 'any') set({ computer: preset.devices !== 'mobile', mobile: preset.devices !== 'computer' })
  return next
}

/**
 * Whether the options still suit the research method they were set for: the recording, the randomizing and the devices are as the method sets them, the study ends the way it does (a limit within the
 * recommended range, an end date, or neither) and the respondent limit is in the method's range. A method with no settings, or Custom, always fits.
 */
export function matchesMethodSettings(options: ActivityOptions, id: ResearchTypeId, method: ResearchMethod, cohorts = 1): boolean {
  const preset = METHOD_SETTINGS[id as BuiltInResearchTypeId]
  if (!preset) return true
  const config = METHODS[method].options
  if (preset.limit) {
    const scale = limitScale(preset.limit, options, method, cohorts)
    if (!options.limitRespondents || options.respondentLimit < Math.floor(preset.limit.min * scale) || options.respondentLimit > Math.ceil(preset.limit.max * scale)) return false
  } else if (options.limitRespondents) return false
  if (preset.days ? !options.endDate : !preset.limit && !!options.endDate) return false
  if (config.recordVideo && options.recordVideo !== preset.video) return false
  if (config.randomizeOrder && options.randomizeOrder !== preset.randomize) return false
  if (config.devices && researchTypeInfo(id).device === 'any') {
    const wanted = { computer: preset.devices !== 'mobile', mobile: preset.devices !== 'computer' }
    if (options.computer !== wanted.computer || options.mobile !== wanted.mobile) return false
  }
  return true
}

/**
 * What choosing the research method sets by itself, one short line each, for the Research method card of the Study Plan (Tamy, 2026-11-06): the devices, the respondent limit, the end date, the video
 * recording, only where the data collection mode has the setting (the question order is set but not listed: user, 2026-11-09). A method with no profile (Not sure, Custom) sets nothing.
 */
export function methodSettingLines(id: ResearchTypeId, method: ResearchMethod): string[] {
  const preset = METHOD_SETTINGS[id as BuiltInResearchTypeId]
  if (!preset) return []
  const config = METHODS[method].options
  const device = researchTypeInfo(id).device
  const lines: string[] = []
  if (config.devices) lines.push(device === 'mobile' || preset.devices === 'mobile' ? 'Devices: mobile only' : device === 'desktop' || preset.devices === 'computer' ? 'Devices: computer only' : 'Devices: computer and mobile')
  lines.push(preset.limit ? `Respondent limit: ${preset.limit.cap}${preset.limit.perLanguage ? ' per language' : ''}` : 'No respondent limit')
  if (preset.days) lines.push(`Ends ${preset.days} days after launch`)
  if (config.recordVideo) lines.push(`Video recording: ${preset.video ? 'on' : 'off'}`)
  return lines
}
