import { METHODS } from './methods'
import type { ActivityOptions, QuestionKind, ResearchMethod } from './types'

/**
 * The research methods of a study (what used to be the research types), each for one data collection mode: the list is in docs/research-methods.md and a method is offered only with the
 * data collection mode it belongs to. A study that starts from a list of questions is not asked for one.
 */
export type BuiltInResearchTypeId =
  | 'discovery-interviews'
  | 'moderated-usability'
  | 'win-loss'
  | 'contextual-inquiry'
  | 'sensitive-studies'
  | 'concept-validation'
  | 'churn-exit'
  | 'feature-adoption'
  | 'jtbd-discovery'
  | 'multilingual-research'
  | 'information-architecture'
  | 'usability-benchmarking'
  | 'transactional-feedback'
  | 'voc-tracking'
  | 'preference-tradeoff'
  | 'diary-checkins'
  | 'unknown'

/** A method of the list, or one the researcher defined (its id starts with `custom-`). */
export type ResearchTypeId = BuiltInResearchTypeId | (string & {})

/** Where respondents can take part: any device, a phone only, or a computer only. */
export type DeviceRestriction = 'any' | 'mobile' | 'desktop'

export type ResearchTypeFeature = 'stimuli' | 'url' | 'camera-flip'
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
  /** What the method is for (the list's own words, or what the researcher said for one they defined): the AI reads it as context for the study. */
  description?: string
  /** The data collection modes it is offered with; unset means every mode (Custom and the ones the researcher defined). */
  modes?: ResearchMethod[]
  /** What a study of this method usually asks about, in the order of an interview: the template the AI adapts to the study's goal, audience and learning objectives. */
  template?: string[]
  /** A method the researcher defined. */
  custom?: boolean
}

const OPEN_CLOSED: SuitedKind[] = ['open-ended', 'closed-ended']
const SCREEN: SuitedKind[] = ['screen-recording', 'open-ended', 'closed-ended']
const NO_SCREEN: QuestionKind[] = ['screen-recording']

const LIVE: ResearchMethod[] = ['live-interview']
const AI_LED: ResearchMethod[] = ['ai-interview']
const SELF_PACED: ResearchMethod[] = ['self-paced']

export const RESEARCH_TYPES: ResearchTypeInfo[] = [
  // Live interview (human-moderated): ambiguous problem spaces, high-stakes decisions and sensitive topics where an experienced researcher reads the room.
  { id: 'discovery-interviews', label: 'Semi-Structured Discovery Interviews', modes: LIVE, description: 'Foundational exploratory research where the problem space is unknown and the conversation must pivot organically based on unexpected user revelations.', device: 'any', suited: OPEN_CLOSED, excludes: NO_SCREEN, features: [] },
  { id: 'moderated-usability', label: 'Moderated Usability Testing (Complex or Early-Stage)', modes: LIVE, description: 'Testing rough prototypes, multi-screen B2B workflows, or technical tools where users frequently get stuck and need subtle, non-leading facilitation to think aloud.', device: 'any', suited: SCREEN, excludes: [], features: ['stimuli', 'url'] },
  { id: 'win-loss', label: 'Enterprise Win-Loss & Key Account Interviews', modes: LIVE, description: 'High-value conversations with enterprise buyers or lost prospects where building rapport and navigating complex organizational dynamics are critical.', device: 'any', suited: OPEN_CLOSED, excludes: NO_SCREEN, features: [] },
  { id: 'contextual-inquiry', label: 'Contextual Inquiries & Observational Studies', modes: LIVE, description: 'Shadowing users in their live workplace or home environment while interjecting relevant, situational questions.', device: 'any', suited: OPEN_CLOSED, excludes: NO_SCREEN, features: ['camera-flip'] },
  { id: 'sensitive-studies', label: 'Sensitive / High-Emotion Studies', modes: LIVE, description: 'Research exploring personal finances, healthcare decisions, grief, or workplace conflict that requires human empathy, ethical boundaries, and careful active listening.', device: 'any', suited: OPEN_CLOSED, excludes: NO_SCREEN, features: [] },
  // AI-led interview: the depth of an interview (probing "why?") with the scale and speed of a survey, from a structured guide.
  { id: 'concept-validation', label: 'Concept Validation & Value Proposition Studies', modes: AI_LED, description: 'Presenting product sketches, messaging pillars, or low-fidelity concepts to dozens or hundreds of participants while using dynamic probing to uncover underlying objections.', device: 'any', suited: OPEN_CLOSED, excludes: NO_SCREEN, features: ['stimuli'] },
  { id: 'churn-exit', label: 'Deep-Dive Churn & Exit Studies', modes: AI_LED, description: 'Going far beyond static cancellation dropdowns by asking follow-up questions about alternative tools chosen, breaking points, and pricing thresholds.', device: 'any', suited: OPEN_CLOSED, excludes: NO_SCREEN, features: [] },
  { id: 'feature-adoption', label: 'Feature Adoption & Pulse Feedback', modes: AI_LED, description: 'Gathering rich reactions right after a major redesign or product rollout, probing on specific friction points at a scale human moderators cannot manually handle.', device: 'any', suited: OPEN_CLOSED, excludes: NO_SCREEN, features: ['stimuli'] },
  { id: 'jtbd-discovery', label: 'Scoped Jobs-to-be-Done (JTBD) Discovery', modes: AI_LED, description: 'Exploratory interviews on well-defined topics (for example, how people manage monthly expense reports) where the AI follows standardized probing logic across distinct user segments.', device: 'any', suited: OPEN_CLOSED, excludes: NO_SCREEN, features: [] },
  { id: 'multilingual-research', label: 'High-Volume Multilingual Research', modes: AI_LED, description: 'Running uniform qualitative discovery across global markets simultaneously without hiring local moderators in every time zone.', device: 'any', suited: OPEN_CLOSED, excludes: NO_SCREEN, features: [] },
  // Self-paced activity / online survey (asynchronous and structured): measurement, standardized tasks, prevalence.
  { id: 'information-architecture', label: 'Information Architecture Studies', modes: SELF_PACED, description: 'Card sorting (generative categorization) and tree testing (evaluating navigation hierarchies and menu labels).', device: 'any', suited: OPEN_CLOSED, excludes: NO_SCREEN, features: ['stimuli'] },
  { id: 'usability-benchmarking', label: 'Unmoderated Task-Based Usability Benchmarking', modes: SELF_PACED, description: 'Measuring quantitative performance metrics (task completion rate, time-on-task, error rate, first-click success) across a large sample.', device: 'any', suited: SCREEN, excludes: [], features: ['stimuli', 'url'] },
  { id: 'transactional-feedback', label: 'Transactional Feedback Studies', modes: SELF_PACED, description: 'Instant, event-triggered surveys deployed directly after a key milestone (for example, post-checkout CSAT or a support ticket Customer Effort Score).', device: 'any', suited: OPEN_CLOSED, excludes: NO_SCREEN, features: [] },
  { id: 'voc-tracking', label: 'Relationship / Voice of Customer (VoC) Tracking', modes: SELF_PACED, description: 'Periodic brand and satisfaction trackers (for example, NPS or broad product satisfaction) to identify statistical trends over quarters.', device: 'any', suited: OPEN_CLOSED, excludes: NO_SCREEN, features: [] },
  { id: 'preference-tradeoff', label: 'Preference & Trade-Off Testing', modes: SELF_PACED, description: 'Structured quantitative methodologies such as MaxDiff, Conjoint Analysis, and Van Westendorp pricing sensitivity tests.', device: 'any', suited: OPEN_CLOSED, excludes: NO_SCREEN, features: ['stimuli'] },
  { id: 'diary-checkins', label: 'Longitudinal Diary Check-ins', modes: SELF_PACED, description: 'Recurring, structured forms where participants log time-stamped events, moods, or media snippets over weeks.', device: 'any', suited: OPEN_CLOSED, excludes: NO_SCREEN, features: ['stimuli'] },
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
  'discovery-interviews': /\bdiscovery\s+(?:interview|research)\w*\b|\bsemi-?structured\b|\bexploratory\s+(?:interview|research)\b/i,
  'moderated-usability': /\bmoderated\s+usability\b|\busability\s+(?:test|study)\w*\b|\bprototype\s+test(?:ing)?\b/i,
  'win-loss': /\bwin[\s/-]*loss\b|\bkey\s+account\b|\blost\s+(?:deal|prospect)s?\b/i,
  'contextual-inquiry': /\bcontextual\s+inquir\w+\b|\bobservational\s+stud\w+\b|\bethnograph\w*\b|\bshadowing\b/i,
  'sensitive-studies': /\bsensitive\s+(?:topic|stud)\w*\b|\bhigh-?emotion\w*\b|\bgrief\b|\bpersonal\s+financ\w+\b/i,
  'concept-validation': /\bconcept\s+(?:test|valid)\w*\b|\bvalue\s+proposition\b|\bmessage\s+test(?:ing)?\b|\bmessaging\s+test(?:ing)?\b/i,
  'churn-exit': /\bchurn\b|\bexit\s+(?:interview|stud)\w*\b|\bcancell?ation\b/i,
  'feature-adoption': /\bfeature\s+adoption\b|\bpulse\s+feedback\b|\bredesign\s+feedback\b/i,
  'jtbd-discovery': /\bjobs?[\s-]to[\s-]be[\s-]done\b|\bjtbd\b/i,
  'multilingual-research': /\bmulti-?lingual\b|\bglobal\s+markets?\b|\bmany\s+countries\b/i,
  'information-architecture': /\bcard\s+sort\w*\b|\btree\s+test\w*\b|\binformation\s+architecture\b/i,
  'usability-benchmarking': /\busability\s+benchmark\w*\b|\btask\s+completion\b|\btime[\s-]on[\s-]task\b|\bfirst[\s-]click\b/i,
  'transactional-feedback': /\btransactional\s+(?:feedback|survey)\b|\bpost[\s-]checkout\b|\bcsat\b|\bcustomer\s+effort\s+score\b/i,
  'voc-tracking': /\bvoice\s+of\s+(?:the\s+)?customer\b|\bvoc\b|\bnps\b|\bbrand\s+track\w*\b|\bsatisfaction\s+track\w*\b/i,
  'preference-tradeoff': /\bmax-?diff\b|\bconjoint\b|\bvan\s+westendorp\b|\btrade-?off\s+test\w*\b|\bpricing\s+sensitivity\b/i,
  'diary-checkins': /\bdiary\b|\blongitudinal\b|\bcheck-?ins?\b/i,
}

export function detectResearchType(text: string, method?: ResearchMethod): ResearchTypeId | undefined {
  const hits = (Object.entries(PHRASES) as [ResearchTypeId, RegExp][]).filter(([id, re]) => re.test(text) && (!method || fitsMode(id, method))).map(([id]) => id)
  return hits.length === 1 ? hits[0] : undefined
}

/**
 * What a study of each type usually asks, in the order of an interview, as questions: the template of a blank study. The AI adapts them to the study's research goal, audience profile and
 * learning objectives; when no model answers they are used as they are (they read well on their own).
 */
export const TYPE_TEMPLATES: Record<Exclude<BuiltInResearchTypeId, 'unknown'>, string[]> = {
  'discovery-interviews': ['Tell me about your role and how this topic fits into your day.', 'Think of the last time it came up. What happened?', 'What were you trying to get done?', 'What got in your way?', 'What have you tried to deal with it?', 'What would make this easier for you?'],
  'moderated-usability': ['What do you expect to be able to do here?', 'Please complete the task as you normally would, and tell us what you are thinking as you go.', 'Where did you hesitate or get stuck?', 'What did you expect to happen at that point?', 'What was confusing to you?', 'What is the first thing you would change?'],
  'win-loss': ['How did your team first come to consider this kind of solution?', 'Who was involved in the decision?', 'What were the deciding factors in your final choice?', 'Where did the options we offered fall short or stand out?', 'What nearly changed the outcome?', 'What would we have needed to do differently?'],
  'contextual-inquiry': ['Please walk us through what you are doing right now.', 'What are you trying to get done here?', 'What do you use to do it?', 'What do you do when something goes wrong?', 'Who else is involved in this?', 'What would you change about how this works today?'],
  'sensitive-studies': ['Take your time. How would you describe your situation in your own words?', 'What was going through your mind when it began?', 'What has helped you most?', 'What has been hardest about it?', 'What do you wish others understood?', 'What would you like to add or leave out?'],
  'concept-validation': ['What is your first reaction to this? Please say it in your own words.', 'In your own words, what is this offering?', 'What appeals to you most about it?', 'What, if anything, puts you off about it?', 'How relevant is it for someone like you?', 'What would make it better for you?'],
  'churn-exit': ['What led you to start using it?', 'How did your use change over time?', 'Tell me about the moment you decided to leave. What triggered it?', 'What did you choose instead?', 'What would have kept you?', 'What would bring you back?'],
  'feature-adoption': ['What have you used since the change?', 'What was your first reaction to it?', 'What works well for you?', 'Where did you hit friction or get confused?', 'What did you stop doing, or do differently?', 'What would make it more useful for you?'],
  'jtbd-discovery': ['Tell me about the last time you did this.', 'What made you start?', 'What did you use or try along the way?', 'What was the most frustrating part?', 'How did you know it was done well?', 'What would the ideal way of doing it look like?'],
  'multilingual-research': ['Tell me about your experience with this in your daily life.', 'What matters most to you about it?', 'Think of the last time it came up. What happened?', 'What works well for you?', 'What frustrates you about it?', 'What would you change?'],
  'information-architecture': ['Where would you look first for this?', 'What would you expect to find under this label?', 'Where would you put this item?', 'What name would you give this group?', 'What was hard to place or find?', 'What would make it easier to find things?'],
  'usability-benchmarking': ['Where would you click first to complete this task?', 'How easy or difficult was it to complete the task?', 'What, if anything, got in your way?', 'What did you expect to happen after your last step?', 'How confident are you that you completed the task?', 'What is the first thing you would change?'],
  'transactional-feedback': ['How satisfied are you with what you just did?', 'How easy was it to get it done?', 'What went well?', 'What, if anything, went wrong?', 'What is the main reason for your rating?', 'What one thing should we improve?'],
  'voc-tracking': ['How likely are you to recommend us to a friend or colleague?', 'How satisfied are you overall?', 'What is the main reason for your score?', 'What do you value most about us?', 'What is the one thing we should improve?', 'How has your view of us changed?'],
  'preference-tradeoff': ['What matters most to you here?', 'Which option would you choose from this set?', 'Which would you not accept at all?', 'At what price does this become too expensive or too cheap to trust?', 'What would you give up to get the feature you want most?', 'What made you choose that way?'],
  'diary-checkins': ['What did you do today related to this?', 'Where were you when it happened?', 'How did you feel at that moment?', 'What went well or badly?', 'What would you add, such as a photo or a few words?', 'What changed since your last check-in?'],
}
for (const t of RESEARCH_TYPES) if (t.id !== 'unknown') t.template = TYPE_TEMPLATES[t.id as Exclude<BuiltInResearchTypeId, 'unknown'>]

/** Words that point at each type, for ranking the choices by rules when no model answers (a phrase counts more: `PHRASES`). */
const KEYWORDS: Record<Exclude<BuiltInResearchTypeId, 'unknown'>, string[]> = {
  'discovery-interviews': ['discovery', 'exploratory', 'foundational'],
  'moderated-usability': ['usability', 'prototype', 'workflow', 'interface', 'think-aloud', 'screens'],
  'win-loss': ['win', 'loss', 'buyers', 'enterprise', 'deal', 'procurement', 'accounts'],
  'contextual-inquiry': ['workplace', 'shadowing', 'observation', 'observe', 'ethnography', 'environment'],
  'sensitive-studies': ['sensitive', 'grief', 'healthcare', 'emotional', 'finances', 'conflict', 'personal'],
  'concept-validation': ['concept', 'concepts', 'idea', 'ideas', 'message', 'messaging', 'proposition', 'positioning', 'sketch'],
  'churn-exit': ['churn', 'cancel', 'cancelled', 'cancellation', 'leave', 'left', 'retention', 'subscription', 'subscribers'],
  'feature-adoption': ['feature', 'adoption', 'redesign', 'rollout', 'release', 'launch', 'pulse'],
  'jtbd-discovery': ['jobs', 'job', 'jtbd', 'workflow', 'routine', 'task'],
  'multilingual-research': ['multilingual', 'languages', 'countries', 'global', 'markets', 'international'],
  'information-architecture': ['navigation', 'menu', 'categories', 'labels', 'sorting', 'hierarchy', 'taxonomy'],
  'usability-benchmarking': ['benchmark', 'completion', 'errors', 'tasks', 'metrics', 'usability'],
  'transactional-feedback': ['checkout', 'ticket', 'support', 'transaction', 'milestone', 'csat'],
  'voc-tracking': ['nps', 'tracker', 'tracking', 'satisfaction', 'brand', 'quarterly', 'loyalty'],
  'preference-tradeoff': ['preference', 'pricing', 'price', 'conjoint', 'maxdiff', 'trade-off', 'tradeoff'],
  'diary-checkins': ['diary', 'longitudinal', 'daily', 'weekly', 'journal', 'logging'],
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
  return `Research method: ${t.label}${t.description ? ` (${t.description})` : ''}.${t.template?.length ? ` Studies of this kind usually ask about: ${t.template.join('; ')}.` : ''}`
}

/**
 * The settings each research method starts with (user, 2026-10-30, from the "Master Configuration Matrix" and the "Master Respondent Limits by Method"): how the study ends, whether the respondent is
 * recorded on video, whether the questions are randomized and which devices may take part. They are set when the method is chosen (in the intake, in Settings or by the chat) and the researcher
 * changes them freely afterwards; a change that no longer suits the method makes it Custom (`matchesMethodSettings`). Each only applies where the data collection mode has the setting (video, devices
 * and randomizing are for an AI-led interview; randomizing also for a self-paced activity).
 */
export interface MethodSettings {
  /** The respondent limit: the default cap and the recommended range (`perLanguage`: for each language the study is in); null for no limit. */
  limit: { cap: number; min: number; max: number; perLanguage?: boolean } | null
  /** An end date this many days from now; null for none. */
  days: number | null
  video: boolean
  randomize: boolean
  devices: 'both' | 'computer' | 'mobile'
}

const OPEN: Pick<MethodSettings, 'limit' | 'days'> = { limit: null, days: null }
const lim = (cap: number, min: number, max: number, perLanguage = false) => ({ limit: { cap, min, max, ...(perLanguage ? { perLanguage } : {}) }, days: null })

/** Each method's profile, adjusted after review: the rows of the two matrices are marked. */
export const METHOD_SETTINGS: Partial<Record<BuiltInResearchTypeId, MethodSettings>> = {
  'discovery-interviews': { ...lim(20, 15, 30), video: true, randomize: false, devices: 'both' }, // Semi-Structured Discovery
  'moderated-usability': { ...lim(8, 5, 15), video: true, randomize: false, devices: 'computer' }, // Qualitative Usability Study
  'win-loss': { ...lim(15, 10, 20), video: true, randomize: false, devices: 'computer' }, // Enterprise Win-Loss: B2B buyers use a computer
  'contextual-inquiry': { ...lim(10, 8, 15), video: true, randomize: false, devices: 'both' },
  'sensitive-studies': { ...lim(12, 10, 20), video: false, randomize: false, devices: 'both' }, // audio only: people share more candidly when they are not on camera
  'concept-validation': { ...lim(40, 30, 60), video: true, randomize: false, devices: 'computer' }, // a narrative runs in order
  'churn-exit': { ...OPEN, video: false, randomize: false, devices: 'both' }, // always on, no cap
  'feature-adoption': { ...lim(50, 40, 80), days: 14, video: false, randomize: false, devices: 'both' },
  'jtbd-discovery': { ...lim(20, 15, 25), video: true, randomize: false, devices: 'both' }, // chronological storytelling: questions in order
  'multilingual-research': { ...lim(20, 15, 25, true), video: true, randomize: false, devices: 'both' }, // the limit is for each language
  'usability-benchmarking': { ...lim(40, 35, 60), video: true, randomize: false, devices: 'computer' },
  'transactional-feedback': { ...OPEN, video: false, randomize: false, devices: 'both' }, // event-triggered: it stays open, like churn
  'voc-tracking': { ...lim(150, 100, 300), days: 14, video: false, randomize: false, devices: 'both' }, // VoC / Relationship Feedback
  'preference-tradeoff': { ...lim(100, 50, 150), video: false, randomize: true, devices: 'computer' }, // randomizing removes order bias; audio only at this volume
  'information-architecture': { ...lim(40, 30, 50), video: false, randomize: true, devices: 'computer' }, // card sorts need randomized cards; drag and drop is poor on a phone
  'diary-checkins': { ...lim(25, 20, 35), days: 14, video: true, randomize: false, devices: 'mobile' }, // a buffer for attrition; ends with the program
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
