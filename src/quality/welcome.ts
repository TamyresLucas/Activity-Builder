import { METHODS, estimateMinutes } from '../methods'
import type { Activity } from '../types'

/**
 * What a welcome message in market research should tell respondents before they start (ESOMAR/ICC and MRS codes on informed, voluntary
 * participation; survey-introduction guides such as SmartSurvey's and Trustmary's; AI-moderated interview guides on disclosing the AI and
 * the recording):
 * what the activity is about, how long it takes, how their answers are kept and used, that taking part is voluntary, that an AI moderator
 * runs the interview, and that it is recorded.
 */
export interface WelcomeRequirement {
  id: 'topic' | 'time' | 'confidentiality' | 'voluntary' | 'recording' | 'ai' | 'aloud' | 'structure' | WelcomeInstructionId
  /**
   * An instruction respondents must follow to take part safely and be heard (design review, 2026-12-18: "make sure you're in this kind of place, don't be driving").
   * A welcome without one cannot be published (ERR-20); it is written as a bullet under "Before you start:".
   */
  mandatory?: boolean
  /** For a mandatory instruction: its few words in the check's message ("a quiet, private place"). */
  short?: string
  /** What the message is missing, for the list ("how long it takes"). */
  label: string
  /** Whether the requirement applies to this activity. */
  applies: (a: Activity) => boolean
  /** Whether the message (header and paragraph) already says it. */
  met: (text: string, a: Activity) => boolean
}

/** The instructions every welcome must give (bullets under "Before you start:"). */
export type WelcomeInstructionId = 'place' | 'driving' | 'devices' | 'connection'
const spoken = (a: Activity) => METHODS[a.method].aiModerator || a.method === 'live-interview'
function instructionRequirements(): WelcomeRequirement[] {
  return [
    { id: 'place', mandatory: true, short: 'a quiet, private place', label: 'to find a quiet, private place', applies: spoken, met: (t) => /\bquiet\b|private (?:place|space|room|spot)|without (?:distractions|interruptions)|no distractions|undisturbed|background noise/i.test(t) },
    { id: 'driving', mandatory: true, short: 'not while driving', label: 'not to take part while driving', applies: () => true, met: (t) => /\bdriv(?:e|es|ing)\b|behind the wheel/i.test(t) },
    {
      id: 'devices',
      mandatory: true,
      short: 'microphone and camera',
      label: 'to allow their microphone (and camera) when asked',
      applies: spoken,
      met: (t, a) => /\bmicrophone|\bmic\b/i.test(t) && (!a.options?.recordVideo || /\bcamera|webcam/i.test(t)),
    },
    { id: 'connection', mandatory: true, short: 'a stable connection', label: 'to use a stable internet connection', applies: spoken, met: (t) => /connection|wi-?fi|internet|online signal/i.test(t) },
  ]
}

const STOP = new Set('a an the of to in on for and or is are was were be do does did you your yours we our it its this that these those with as at by from about when what which how why who tell me us can will would should have has had study study research understand learn'.split(' '))
const topicWords = (text: string) => new Set(text.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter((w) => w.length >= 4 && !STOP.has(w)))

export const WELCOME_REQUIREMENTS: WelcomeRequirement[] = [
  {
    id: 'topic',
    label: 'what the study is about',
    applies: (a) => a.goal.trim() !== '',
    // The message names something the research goal is about (a topic word they share).
    met: (text, a) => {
      const goal = topicWords(`${a.goal} ${a.name}`)
      return [...topicWords(text)].some((w) => goal.has(w) || [...goal].some((g) => g.length > 5 && (g.startsWith(w.slice(0, 6)) || w.startsWith(g.slice(0, 6)))))
    },
  },
  { id: 'time', label: 'how long it takes', applies: () => true, met: (t) => /\b\d+\s*(?:-|–|to)?\s*\d*\s*(?:min(?:ute)?s?|hours?|hrs?)\b|\b(?:few|couple of|several) minutes\b|\bshort\b|\bquick\b/i.test(t) },
  { id: 'confidentiality', label: 'how answers are kept private and used', applies: () => true, met: (t) => /confiden|anonym|privacy|private|kept safe|data protection|not be shared|won[’']?t be shared|only be used|only used|securely|protected/i.test(t) },
  { id: 'voluntary', label: 'that taking part is voluntary', applies: () => true, met: (t) => /voluntar|skip (?:any|a|an|questions?)|stop (?:at any time|whenever)|withdraw|opt[- ]?out|you (?:can|may) (?:choose|decline|leave)|no obligation|free to/i.test(t) },
  { id: 'recording', label: 'that the session is recorded', applies: (a) => METHODS[a.method].aiModerator || a.method === 'live-interview', met: (t) => /record|audio|video|transcript|microphone|camera/i.test(t) },
  // Respondents are told at the start how the interview goes (broad questions first, narrower ones after), so a later question that builds on an earlier one doesn't read as being asked twice.
  { id: 'structure', label: 'how the interview is structured', applies: (a) => METHODS[a.method].aiModerator && a.questions.length >= 3, met: (t) => /\bstart(?:s|ing)? with\b|\bbegin(?:s|ning)? with\b|\bfirst\b.{0,80}\b(?:then|after|next|later)\b|\bfollowed by\b|\bthen (?:move|we|you|get|go)\b|\bnarrower\b|\bstructured\b|\bin (?:two|three|\d) (?:parts|sections|steps)\b|\bone at a time\b/i.test(t) },
  { id: 'ai', label: 'that an AI moderator runs it', applies: (a) => METHODS[a.method].aiModerator, met: (t) => /\bAI\b|artificial intelligence|virtual (?:moderator|interviewer|assistant)|automated|not a human|robot/i.test(t) },
  // People new to AI interviews need to know how it works: they answer out loud and the moderator follows up (design review, 2026-12-18).
  { id: 'aloud', label: 'that they answer out loud and may get follow-up questions', applies: (a) => METHODS[a.method].aiModerator, met: (t) => /out loud|aloud|speak|talk to|voice|follow[- ]?up/i.test(t) },
  ...instructionRequirements(),
]

/** The requirements the welcome message (header and paragraph) does not meet yet, the mandatory instructions left out (`missingWelcomeInstructions` has those). Nothing is missing from an empty message: other checks handle that. */
export function missingWelcomeItems(a: Activity): WelcomeRequirement[] {
  const text = `${a.welcomeTitle ?? ''}\n${a.welcome ?? ''}`
  if (!(a.welcome ?? '').trim()) return []
  return WELCOME_REQUIREMENTS.filter((r) => !r.mandatory && r.applies(a) && !r.met(text, a))
}

/** The instructions respondents must follow that the welcome does not give yet (an empty welcome gives none). */
export function missingWelcomeInstructions(a: Activity): WelcomeRequirement[] {
  const text = `${a.welcomeTitle ?? ''}\n${a.welcome ?? ''}`
  return WELCOME_REQUIREMENTS.filter((r) => r.mandatory && r.applies(a) && !r.met(text, a))
}

/** Every requirement the welcome does not meet: the basics and the mandatory instructions. */
export const missingWelcomeAll = (a: Activity): WelcomeRequirement[] => [...missingWelcomeItems(a), ...((a.welcome ?? '').trim() ? missingWelcomeInstructions(a) : [])]

/** The facts the AI may use when it writes the missing parts (it must not invent anything else, such as names or contact details). */
export function welcomeFacts(a: Activity) {
  return { minutes: estimateMinutes(a), questions: a.questions.length, aiModerator: METHODS[a.method].aiModerator, recorded: METHODS[a.method].aiModerator || a.method === 'live-interview', video: a.options?.recordVideo }
}
