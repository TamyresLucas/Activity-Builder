import type { Activity } from './types'
import { welcomeFacts } from './quality/welcome'

/**
 * The welcome and goodbye messages written from a template that follows best practice (ESOMAR and MRS codes, survey-introduction guides): what the study is about,
 * how long it takes, who runs it (an AI moderator is disclosed), that taking part is voluntary, how answers are kept, and that a session is recorded. The wording of
 * the study fills it in: its research goal, its target audience, its method, its length. No AI: it is only putting the study's own words in the right places.
 */

const LEAD_IN = /^(?:(?:i|we)(?:['’]d|['’]re)?\s+(?:would\s+)?(?:want|need|aim|hope|like|plan|wish|intend|are trying|am trying|'re trying)\s+to\s+|to\s+)/i
const LEARN_VERB = /^(?:understand|learn(?:\s+about)?|know|find out|figure out|explore|identify|measure|test|validate|discover|evaluate|assess|determine|investigate|uncover|gauge|compare|map)\s+(?:about\s+)?/i
/** Where the main clause of a goal ends: the part after is the "why it matters", or an aside. */
const CLAUSE_END = /\s+[—–-]\s+|;\s+|\.\s+|,\s+(?:and|so|which|to)\s+|\s+so that\s+|\s+in order to\s+|\s+to inform\b|\s+to help\b|\s+to decide\b|\s+to improve\b/i
const MAX_TOPIC = 110

const trimAt = (text: string, max: number) => {
  if (text.length <= max) return text
  const cut = text.slice(0, max)
  return cut.slice(0, Math.max(cut.lastIndexOf(' '), 1)).replace(/[,;:]+$/, '')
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
  const m = goal.match(/\b(?:so that|in order to|to inform|to help(?:\s+us)?|to decide|to improve|to guide|to shape)\s+(.+?)(?:[.;]|$)/i)
  return m ? lowerFirst(m[1].trim().replace(/^(?:we|you)\s+(?:can|could|will|would|may|might)\s+/i, '')).replace(/[.,;:]+$/, '') : ''
}

const CONJUGATE: Record<string, string> = { has: 'have', is: 'are', was: 'were', does: 'do', their: 'your', they: 'you', them: 'you' }

/** Why they were invited, from the audience when it says who they are by what they do ("who have subscribed to a meal kit for three months"). Empty when it doesn't. */
function invitedBecause(audience: string): string {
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

/** The welcome: what it is about, how long it takes, who asks, why they were invited, voluntary, confidential, recorded. */
export function welcomeMessage(a: Activity): Message {
  const f = welcomeFacts(a)
  const topic = topicOf(a.goal, a.name)
  const about = topic ? ` about ${topic}` : ''
  // Until there are questions there is nothing to time or count: it says "a few".
  const length = f.questions ? `about ${f.minutes} ${plural(f.minutes, 'minute', 'minutes')}` : 'a few minutes'
  const intro =
    a.method === 'live-interview'
      ? `Thank you for joining! In ${length}, an interviewer will talk with you${about}.`
      : a.method === 'self-paced'
        ? `Thank you for joining! It takes ${length} to answer ${f.questions ? `${f.questions} ${plural(f.questions, 'question', 'questions')}` : 'a few questions'}${about}.`
        : `Thank you for joining! In ${length}, an AI moderator will ask you ${plural(f.questions, 'a question', 'a few questions')}${about}.`
  const why = invitedBecause(a.audienceDescription ?? '')
  const rules = [
    why ? `You were invited because you ${why}.` : '',
    'Taking part is voluntary: you can skip any question or stop at any time. There are no right or wrong answers, so share what you really think.',
    `Your answers stay confidential and are only used for this research${f.recorded ? `, and the ${a.method === 'live-interview' ? 'session' : 'conversation'} is recorded (${f.video ? 'audio and video' : 'audio only'})` : ''}.`,
  ].filter(Boolean)
  return { title: 'Welcome', body: `${intro}\n\n${rules.join(' ')}` }
}

/** The goodbye: thanks, what their answers are for, and appreciation. */
export function goodbyeMessage(a: Activity): Message {
  const topic = topicOf(a.goal, a.name)
  const purpose = purposeOf(a.goal)
  const use = purpose ? `Your answers will help us ${purpose}.` : topic ? `Your answers will help us understand ${topic}.` : 'Your answers will help us improve.'
  return { title: 'Thank you', body: `Thank you for taking part! ${use}\n\nWe really appreciate your time.` }
}

/** The standard sentence for each thing a welcome message should say, in this study's words (used to add what an existing message lacks). */
export const welcomeSentence = (a: Activity, item: string): string | undefined => {
  const f = welcomeFacts(a)
  const topic = topicOf(a.goal, a.name)
  switch (item) {
    case 'topic':
      return topic ? `This ${a.method === 'self-paced' ? 'activity' : 'conversation'} is about ${topic}.` : undefined
    case 'time':
      return f.questions ? `It takes about ${f.minutes} ${plural(f.minutes, 'minute', 'minutes')}.` : 'It only takes a few minutes.'
    case 'confidentiality':
      return 'Your answers are kept confidential and only used for this research.'
    case 'voluntary':
      return 'Taking part is voluntary: you can skip any question or stop at any time.'
    case 'recording':
      return `This ${a.method === 'live-interview' ? 'session' : 'conversation'} is recorded (${f.video ? 'audio and video' : 'audio only'}) for this research only.`
    case 'ai':
      return 'An AI moderator will ask you the questions.'
    default:
      return undefined
  }
}
