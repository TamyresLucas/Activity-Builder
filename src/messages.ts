import type { Activity } from './types'
import { METHODS } from './methods'
import { tidy } from './suggestionText'
import { WELCOME_REQUIREMENTS, welcomeFacts, type WelcomeRequirement } from './quality/welcome'
import { MAX_EXIT_LENGTH, MAX_INTRODUCTION_LENGTH, WRITTEN_WELCOME_LENGTH } from './types'
import { researchTypeInfo, type ResearchTypeId } from './researchTypes'

/**
 * The welcome and goodbye messages written from a template that follows best practice (ESOMAR and MRS codes, survey-introduction guides): what the study is about,
 * how long it takes, who runs it (an AI moderator is disclosed), that taking part is voluntary, how answers are kept, and that a session is recorded. The wording of
 * the study fills it in: its research goal, its audience profile, its method, its length. No AI: it is only putting the study's own words in the right places.
 */

const LEAD_IN = /^(?:(?:i|we)(?:['’]d|['’]re)?\s+(?:would\s+)?(?:want|need|aim|hope|like|plan|wish|intend|are trying|am trying|'re trying)\s+to\s+|to\s+)/i
const LEARN_VERB = /^(?:understand|learn(?:\s+about)?|know|find out|figure out|explore|identify|measure|test|validate|discover|evaluate|assess|determine|investigate|uncover|gauge|compare|map)\s+(?:about\s+)?/i
/** Where the main clause of a goal ends: the part after is the "why it matters", or an aside. */
const CLAUSE_END = /\s+[—–-]\s+|;\s+|\.\s+|,\s+(?:and|so|which|to)\s+|\s+so that\s+|\s+in order to\s+|(?<!\b(?:want|wants|wanted|need|needs|needed|how|what|way|ways|able|going|plan|plans|trying|try|tries|like|likes|used|ought|helps|hope|hopes))\s+(?:to inform|to help|to decide|to improve)\b/i
const MAX_TOPIC = 110
const CLAUSE_END_HEAD = /^(?:\s+[—–-]\s+|;\s+|\.\s+|,\s+(?=(?:and|so|which|to)\s)|\s+)/i
const PURPOSE_VERB = /^(?:decide|improve|inform|guide|shape|plan|choose|prioriti[sz]e|make|build|design|fix|reduce|increase|launch|develop|focus|select|identify|understand|prepare|set|create|refine|update|support|evaluate)\b/i

const trimAt = (text: string, max: number) => {
  if (text.length <= max) return text
  // A clause break that fits ("…order-ahead app| and what would get them…", "…Northwind Bank|, including…") ends a topic that still says one whole thing; used when it keeps at least half.
  // A break up to 10 characters past the limit is taken when none fits before it: each welcome is checked against its 500 characters anyway.
  const breaks = [...text.slice(0, max + 11).matchAll(/,\s+|\s+(?:and|or|but|including|while|because|so)\s+/gi)].map((m) => m.index).filter((i) => i >= max / 2)
  const at = breaks.filter((i) => i <= max).pop() ?? breaks[0]
  if (at !== undefined) return text.slice(0, at).replace(/[,;:]+$/, '')
  const cut = text.slice(0, max)
  // Cut at a word, and never leave a dangling word ("…are with the new") at the end. A cut that lands at the end of a word keeps that word
  // (test 2026-11-10: "…perceive Northwind Bank," is 60 characters, and the whole "Bank" was dropped, leaving "…perceive Northwind").
  const whole = /\s/.test(text.charAt(max))
  return (whole ? cut : cut.slice(0, Math.max(cut.lastIndexOf(' '), 1))).replace(/(?:\s+(?:a|an|the|of|with|to|in|on|for|and|or|are|is|new|their|your|our|about|from|that|who|which))+$/i, '').replace(/[,;:]+$/, '')
}
const lowerFirst = (s: string) => (/^[A-Z][a-z]/.test(s) ? `${s.charAt(0).toLowerCase()}${s.slice(1)}` : s)

/** What the study is about, in the researcher's words: the main clause of the research goal without its lead-in ("why subscribers cancel a meal kit"), or the study name. */
export function topicOf(goal: string, name = ''): string {
  let t = goal.trim().replace(LEAD_IN, '').replace(LEARN_VERB, '').trim()
  t = t.split(CLAUSE_END)[0].replace(/[.,;:]+$/, '').trim()
  // The researcher's own company and product are "the" for the people reading it.
  t = t.replace(/\b(?:our|my)\s+/gi, 'the ').replace(/\byour\s+/gi, 'the ')
  if (t.split(/\s+/).length >= 3) return trimAt(lowerFirst(t), MAX_TOPIC)
  const fromName = name.trim().replace(/[.!]+$/, '')
  return fromName ? lowerFirst(fromName) : t
}

/** What the researcher is after, for the goodbye: the "why it matters" part of the goal ("improve the box"), when it has one. */
function purposeOf(goal: string): string {
  // Only what comes after the main clause is the purpose ("so the university can decide what to improve next"); "to improve" inside the main clause is not.
  const at = goal.search(CLAUSE_END)
  if (at < 0) return ''
  let tail = goal.slice(at).replace(CLAUSE_END_HEAD, '').replace(/^(?:so that|so|in order to|which|and)\s+/i, '').replace(/^to\s+(?=help\b)/i, '').replace(/^help(?:\s+us)?\s+/i, '')
  // "the university can decide what to improve" -> "decide what to improve"
  tail = tail.replace(/^(?:we|you|they|the [a-z' -]+?|[a-z' -]+?)\s+(?:can|could|will|would|may|might)\s+/i, '').replace(/^to\s+/i, '').trim()
  if (!PURPOSE_VERB.test(tail)) return ''
  // The goodbye has only this part of the goal, so a pronoun that points back into the main clause points at nothing (test 2026-11-10: "to inform its brand
  // positioning" became "help us inform its brand positioning"): "its" and "their" become "the"; "it", "they" or "them" can't be made clear, so the goodbye says the topic instead.
  tail = tail.replace(/\b(?:its|their)\b/gi, 'the')
  if (/\b(?:it|they|them)\b/i.test(tail)) return ''
  return lowerFirst(tail.replace(/[.,;:!?]+$/, '').split(/[.;]/)[0].trim())
}

const CONJUGATE: Record<string, string> = { has: 'have', is: 'are', was: 'were', does: 'do', their: 'your', they: 'you', them: 'you' }

/** Why they were invited, from the audience when it says who they are by what they do ("who have subscribed to a meal kit for three months"). Empty when it doesn't. */
function invitedBecause(text: string): string {
  // With several audience profiles (all of the project's) the first one says it: the sentences of the others are about other people.
  const audience = text.trim().split(/(?<=[.!?])\s+/)[0] ?? ''
  const m = audience.match(/\bwho\s+((?:has|have|is|are|was|were|does|do|did|use[sd]?|buy|bought|subscribe[sd]?|cancel(?:l)?ed|live[sd]?|work(?:ed|s)?|own(?:ed|s)?|order(?:ed|s)?|cook(?:ed|s)?|shop(?:ped|s)?|visit(?:ed|s)?|tried|try|tries|recently|currently)\b.*)$/i)
  if (!m) return ''
  const clause = m[1].trim().replace(/[.!]+$/, '').replace(/\b(?:has|is|was|does|their|they|them)\b/gi, (w) => CONJUGATE[w.toLowerCase()] ?? w)
  return clause.split(/\s+/).length <= 18 ? clause : ''
}

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many)

export interface Message {
  title: string
  body: string
}

/**
 * How the interview goes, from the order of its questions, so respondents are told at the start that it moves from broader to narrower questions (a later question that builds on an earlier one
 * then doesn't read as being asked twice). Only for an interview an AI moderates, with at least three questions.
 */
export function structureSentence(a: Activity): string | undefined {
  if (!METHODS[a.method].aiModerator || a.questions.length < 3) return undefined
  const open = a.questions.map((q) => q.kind === 'open-end' || q.kind === 'screen-recording')
  if (!open.some((o) => o !== open[0])) return 'We take the topics one at a time.'
  return open[0] ? 'We start with open questions, then get more specific.' : 'We start with quick questions, then go deeper.'
}

/**
 * What respondents do in each kind of study, and what the goodbye thanks them for, from the research type table (devices, screen recording, camera flip, stimuli): the
 * template follows the study type when the researcher wrote no message of their own. Only AI interviews have a research type.
 */
// `thanks` is a noun phrase: the goodbye reads "We really appreciate <thanks> and your time." (usability-test check, 2026-11-10: "appreciate sharing your habits and views").
const TYPE_COPY: Partial<Record<ResearchTypeId, { doing: string; screen?: string; thanks: string }>> = {
  'concept-testing': { doing: 'You will see a few ideas and tell us what you think of each.', thanks: 'your reactions to the ideas' },
  'message-testing': { doing: 'You will see a few messages and tell us what you take from each.', thanks: 'your reactions to the messages' },
  'naming-testing': { doing: 'You will hear a few names and tell us what comes to mind.', thanks: 'your reactions to the names' },
  'ad-testing': { doing: 'You will see an ad and tell us what you take from it.', thanks: 'your reactions to the ad' },
  'packaging-testing': { doing: 'You will see a package design and tell us what you notice.', thanks: 'your reactions to the package' },
  'unboxing': { doing: 'You will open a product and tell us what you see as you go.', thanks: 'your first reactions' },
  'usability-testing': { doing: 'You will try a task on a site and say out loud what you are thinking as you go.', screen: 'Your screen will be recorded while you do the task.', thanks: 'your work on the task' },
  'prototype-testing': { doing: 'You will explore an early design and say out loud what you are thinking as you go.', screen: 'Your screen will be recorded while you explore it.', thanks: 'your feedback on the design' },
  'digital-shop-along': { doing: 'You will shop on a site as you normally would and say out loud what you look at and why.', screen: 'Your screen will be recorded while you shop.', thanks: 'the look at how you shop' },
  'ethnography-shop-along': { doing: 'You will answer a few short prompts during a store trip and show us what you see.', thanks: 'the look at your store trip' },
  'in-home-usage-testing': { doing: 'You will show us how this product fits into your life at home.', thanks: 'the look at your home routine' },
  'taste-sensory-testing': { doing: 'You will try a product and tell us what you notice about it.', thanks: 'your impressions of the product' },
  'jobs-to-be-done': { doing: 'You will tell us how you get this done today, step by step, in your own words.', thanks: 'your experience' },
  'churn-exit-interviews': { doing: 'We would like to understand your experience and what led to your decision.', thanks: 'your honest feedback' },
  'customer-satisfaction': { doing: 'You will tell us how satisfied you are and what shapes your experience.', thanks: 'your honest feedback' },
  'brand-perception': { doing: 'You will tell us what you think and feel about a brand.', thanks: 'your thoughts on the brand' },
  'pricing-value': { doing: 'You will see a product and its price and tell us what you think of the value.', thanks: 'your views on value' },
  'diary-study': { doing: 'You will tell us about your recent experience, one entry at a time.', thanks: 'your diary entries' },
  'customer-journey': { doing: 'You will walk us through a recent purchase, step by step.', thanks: 'the walk through your decision' },
  'win-loss': { doing: 'You will tell us how a recent buying decision was made.', thanks: 'your account of the decision' },
  'employee-experience': { doing: 'You will tell us about your work and what shapes your experience.', thanks: 'your honest feedback' },
  'usage-attitudes': { doing: 'You will tell us how you use this kind of product and what you think of it.', thanks: 'your honest views' },
  'card-sorting': { doing: 'You will see a list of items and tell us how you would group and name them.', thanks: 'your help organizing this' },
  'co-creation': { doing: 'You will share your own ideas and help us shape new ones.', thanks: 'your ideas' },
}
const typeCopy = (a: Activity) => (a.method === 'ai-interview' && a.researchType ? TYPE_COPY[a.researchType] : undefined)

/**
 * What gives way, in order, when a welcome would pass `WRITTEN_WELCOME_LENGTH`: a shorter topic, the "no right or wrong answers" sentence, why they were invited, the camera hint, how the interview is structured, and last what they will do.
 * How it is structured is one of the basics the welcome check asks for, so it stays longer than the sentences that check does not ask for (live test, 2026-11-10: the template's own welcome failed it).
 * A step marked `whole` is tried only when the whole topic fits it: the invitation sentence goes before the topic is cut short, since a topic cut in the middle ("…are with the new campus") says something else.
 */
const FITS: { topic: number; wrong: boolean; structure: boolean; camera: boolean; why: boolean; doing: boolean; whole?: boolean }[] = [
  { topic: MAX_TOPIC, wrong: true, structure: true, camera: true, why: true, doing: true },
  // A topic longer than 80 characters stays whole too when dropping the "no right or wrong answers" sentence is enough (the invitation sentence still goes before the topic is cut) (usability-test check, 2026-11-10: "…its mobile order-ahead app" was cut to "…its mobile order-ahead").
  { topic: MAX_TOPIC, wrong: false, structure: true, camera: true, why: true, doing: true, whole: true },
  { topic: 80, wrong: true, structure: true, camera: true, why: true, doing: true },
  { topic: 80, wrong: false, structure: true, camera: true, why: true, doing: true, whole: true },
  { topic: 80, wrong: false, structure: true, camera: true, why: false, doing: true, whole: true },
  { topic: 60, wrong: true, structure: true, camera: true, why: true, doing: true },
  { topic: 60, wrong: false, structure: true, camera: true, why: true, doing: true },
  { topic: 60, wrong: false, structure: true, camera: true, why: false, doing: true },
  { topic: 60, wrong: false, structure: true, camera: false, why: false, doing: true },
  { topic: 60, wrong: false, structure: false, camera: false, why: false, doing: true },
  { topic: 60, wrong: false, structure: false, camera: false, why: false, doing: false },
]

/** The heading of the instructions list in a welcome. */
export const INSTRUCTIONS_HEADING = 'Before you start:'
/** A bullet line of the welcome ("• Find a quiet, private place."). Respondents see these lines as a list. */
export const BULLET = /^\s*[•\-*]\s+/

/** The bullet for each instruction respondents must follow, in this study's words. */
export function instructionBullet(a: Activity, id: string): string | undefined {
  switch (id) {
    case 'place':
      return 'Find a quiet, private place where you can talk freely.'
    case 'driving':
      return "Don't take part while driving."
    case 'devices':
      return a.options?.recordVideo ? 'Allow your microphone and camera when your browser asks.' : 'Allow your microphone when your browser asks.'
    case 'connection':
      return 'Use a stable internet connection.'
    default:
      return undefined
  }
}

/** The instructions that apply to this study, as the "Before you start:" list. */
export function instructionsBlock(a: Activity, ids?: string[]): string {
  const bullets = WELCOME_REQUIREMENTS.filter((r) => r.mandatory && r.applies(a) && (!ids || ids.includes(r.id))).map((r) => instructionBullet(a, r.id)).filter(Boolean)
  return bullets.length ? `${INSTRUCTIONS_HEADING}\n${bullets.map((b) => `• ${b}`).join('\n')}` : ''
}

/** The text with the instruction bullets added: after its last bullet when it has a list, else as a "Before you start:" list at the end. */
export function withInstructions(a: Activity, text: string, missing: { id: string }[]): string {
  const bullets = missing.map((m) => instructionBullet(a, m.id)).filter(Boolean).map((b) => `• ${b}`)
  if (!bullets.length) return text
  const lines = text.trim().split('\n')
  const last = lines.map((l) => BULLET.test(l)).lastIndexOf(true)
  if (last >= 0) return [...lines.slice(0, last + 1), ...bullets, ...lines.slice(last + 1)].join('\n')
  return `${text.trim()}\n\n${INSTRUCTIONS_HEADING}\n${bullets.join('\n')}`.trim()
}

/**
 * The welcome with what is missing included: the AI's rewrite when it fits and leaves nothing out, else the researcher's own text with the standard sentence for each missing basic added
 * and each missing instruction added as a bullet, else (the two together are too long) the template welcome, which has everything. Undefined only when nothing is missing.
 */
export function welcomeWithBasics(a: Activity, missing: Pick<WelcomeRequirement, 'id' | 'mandatory'>[], rewrite?: string): string | undefined {
  if (!missing.length) return undefined
  const own = (a.welcome ?? '').trim()
  const limit = Math.max(WRITTEN_WELCOME_LENGTH, Math.min(MAX_INTRODUCTION_LENGTH, own.length + 400))
  const fits = (text: string | undefined) => (text && tidy(text).length > 0 && tidy(text).length <= limit ? tidy(text) : undefined)
  const basics = missing.filter((m) => !m.mandatory)
  const sentences = basics.map((m) => welcomeSentence(a, m.id))
  const instructions = missing.filter((m) => m.mandatory)
  const appended = !own ? undefined : sentences.every(Boolean) ? withInstructions(a, sentences.length ? `${own}\n\n${sentences.join(' ')}` : own, instructions) : undefined
  return fits(rewrite) ?? fits(appended) ?? fits(welcomeMessage(a).body)
}

/**
 * The welcome: what it is about, who asks and how (out loud, with follow-ups), how long it takes, what they will do in this kind of study, then the "Before you start:" instructions as bullets
 * (a quiet place, not while driving, microphone and camera, connection), then why they were invited, voluntary, confidential, recorded. Never over `WRITTEN_WELCOME_LENGTH`.
 */
export function welcomeMessage(a: Activity): Message {
  const f = welcomeFacts(a)
  const copy = typeCopy(a)
  const type = a.method === 'ai-interview' && a.researchType ? researchTypeInfo(a.researchType) : undefined
  const fullTopic = topicOf(a.goal, a.name)
  // Until there are questions there is nothing to time or count: it says "a few". "Up to", after the topic: "In about 15 minutes, an AI moderator will ask you" read as when the
  // interview starts, not how long it lasts (Melanie's feedback session and the huddle, 2026-11-20).
  const length = f.questions ? `up to ${f.minutes} ${plural(f.minutes, 'minute', 'minutes')}` : 'a few minutes'
  const why = invitedBecause(a.audienceDescription ?? '')
  const hasScreenTask = a.questions.some((q) => q.kind === 'screen-recording')
  const doing = copy ? [copy.doing, ...(copy.screen && hasScreenTask ? [copy.screen] : [])].join(' ') : ''
  const device = type?.device === 'mobile' ? 'Please join on your phone.' : type?.device === 'desktop' ? 'Please join on a computer.' : ''
  const camera = type?.features.includes('camera-flip') && f.recorded && f.video ? 'You may be asked to turn your camera around to show us something.' : ''
  const structure = structureSentence(a)
  // How an AI interview goes, for people taking one for the first time, and what they must do before they start (design review, 2026-12-18).
  const aloud = f.aiModerator ? 'You answer out loud, and the moderator may ask follow-up questions.' : ''
  const instructions = instructionsBlock(a)
  const assemble = (use: (typeof FITS)[number]) => {
    const topic = trimAt(fullTopic, use.topic)
    const about = topic ? ` about ${topic}` : ''
    const intro =
      a.method === 'live-interview'
        ? `Thank you for joining! An interviewer will talk with you${about}. It takes ${length}.`
        : a.method === 'self-paced'
          ? `Thank you for joining! It takes ${length} to answer ${f.questions ? `${f.questions} ${plural(f.questions, 'question', 'questions')}` : 'a few questions'}${about}.`
          : `Thank you for joining! An AI moderator will ask you ${plural(f.questions, 'a question', 'a few questions')}${about}. It takes ${length}.`
    const first = [intro, aloud, ...(use.doing && doing ? [doing] : []), device, ...(use.camera && camera ? [camera] : []), ...(use.structure && structure ? [structure] : [])].filter(Boolean).join(' ')
    const second = [
      use.why && why ? `You were invited because you ${why}.` : '',
      `Taking part is voluntary: you can skip any question or stop at any time.${use.wrong ? ' There are no right or wrong answers, so share what you really think.' : ''}`,
      `Your answers stay confidential and are only used for this research${f.recorded ? `, and the ${a.method === 'live-interview' ? 'session' : 'conversation'} is recorded ${f.video ? 'on video' : '(audio only)'}` : ''}.`,
    ]
      .filter(Boolean)
      .join(' ')
    return [first, instructions, second].filter(Boolean).join('\n\n')
  }
  const fits = FITS.filter((use) => !use.whole || fullTopic.length <= use.topic)
  const body = fits.map(assemble).find((b) => b.length <= WRITTEN_WELCOME_LENGTH) ?? assemble(FITS[FITS.length - 1])
  return { title: 'Welcome', body }
}

/** The goodbye: thanks, what their answers are for, and appreciation. */
export function goodbyeMessage(a: Activity): Message {
  const topic = topicOf(a.goal, a.name)
  const purpose = purposeOf(a.goal)
  const use = purpose ? `Your answers will help us ${purpose}.` : topic ? `Your answers will help us understand ${topic}.` : 'Your answers will help us improve.'
  const thanks = typeCopy(a)?.thanks
  return { title: 'Thank you', body: `Thank you for taking part! ${use}\n\n${thanks ? `We really appreciate ${thanks} and your time.` : 'We really appreciate your time.'}` }
}

/**
 * The goodbye with the links respondents are given at the end (an incentive, a follow-up survey; `StudyDetails.goodbyeLinks`), each on its own line after what it is for (Tamy, 2026-12-04).
 * A link already in the text is not added again, and one that would take the message past `MAX_EXIT_LENGTH` is left out.
 */
export function withGoodbyeLinks(body: string, links: { url: string; label?: string }[] | undefined): string {
  return (links ?? []).reduce((text, l) => {
    if (text.includes(l.url)) return text
    const next = `${text.trimEnd()}\n\n${l.label ? `${l.label.replace(/[:.\s]+$/, '')}: ` : ''}${l.url}`
    return next.length <= MAX_EXIT_LENGTH ? next : text
  }, body)
}

/** The standard sentence for each thing a welcome message should say, in this study's words (used to add what an existing message lacks). */
export const welcomeSentence = (a: Activity, item: string): string | undefined => {
  const f = welcomeFacts(a)
  const topic = topicOf(a.goal, a.name)
  switch (item) {
    case 'topic':
      return topic ? `This ${a.method === 'self-paced' ? 'activity' : 'conversation'} is about ${topic}.` : undefined
    case 'time':
      return f.questions ? `It takes up to ${f.minutes} ${plural(f.minutes, 'minute', 'minutes')}.` : 'It only takes a few minutes.'
    case 'confidentiality':
      return 'Your answers are kept confidential and only used for this research.'
    case 'voluntary':
      return 'Taking part is voluntary: you can skip any question or stop at any time.'
    case 'recording':
      return `This ${a.method === 'live-interview' ? 'session' : 'conversation'} is recorded ${f.video ? 'on video' : '(audio only)'} for this research only.`
    case 'ai':
      return 'An AI moderator will ask you the questions.'
    case 'aloud':
      return 'You answer out loud, and the AI moderator may ask follow-up questions.'
    case 'structure':
      return structureSentence(a)
    default:
      return undefined
  }
}
