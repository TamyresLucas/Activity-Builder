import { usable } from '../../suggestionText'
import { RESEARCH_METHOD_LABELS, type Activity, type Question } from '../../types'
import { METHODS, type MethodConfig } from '../../methods'
import type { Category, Finding, FixTarget, Impact, Severity, Suggestion } from '../types'

/** What every rule gets: the written-language activity (never a translated view) and its method's configuration. */
export interface Ctx {
  activity: Activity
  config: MethodConfig
  methodLabel: string
}

export type Rule = (ctx: Ctx) => Finding[]

export const makeCtx = (activity: Activity): Ctx => ({ activity, config: METHODS[activity.method], methodLabel: RESEARCH_METHOD_LABELS[activity.method] })

/** A small, stable string hash (djb2): enough to tell whether the text a finding is about has changed. */
export function hash(text: string): string {
  let h = 5381
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0
  return (h >>> 0).toString(36)
}

export const words = (text: string) => text.trim().split(/\s+/).filter(Boolean)

/** Wraps text in typographic quotes so a message names the exact words at fault. */
export const quote = (text: string, max = 60) => {
  const t = text.replace(/\s+/g, ' ').trim()
  return `‘${t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t}’`
}

/** Lists numbers the way a sentence does: "1", "1 and 3", "1, 3 and 5". */
export const list = (items: (string | number)[]) => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`)

/** Blocking for an error; otherwise Warning for high or medium impact and Advisory for low (or no) impact. */
export const severityOf = (category: Category, impact: Impact): Severity => (category === 'error' ? 'blocking' : impact === 'high' || impact === 'medium' ? 'warning' : 'advisory')

interface Spec {
  rule: string
  /** Not shown on the question's card or in the Outline (`Finding.unlisted`). */
  unlisted?: boolean
  /** Overrides the rule's usual summary (a rule that finds several kinds of problem). */
  summary?: string
  category: Category
  impact?: Impact
  target: string
  headline: string
  detail?: string
  suggestion?: Suggestion
  /** The exact words in the text the finding is about, and what to write instead (see `Finding.inline`). */
  inline?: { text: string; replacement?: string; primary?: boolean }
  fix: FixTarget
  part?: 'title' | 'body'
  option?: number
  addQuestion?: { text: string }
  related?: string
  /** The text the finding is about: its hash goes in the key, so editing that text ends a dismissal. */
  about: string
}

/** The very short first sentence of each rule's message. */
const SUMMARIES: Record<string, string> = {
  'ERR-1': 'Research goal missing.',
  'ERR-2': 'Question is blank.',
  'ERR-3': 'Too few answer options.',
  'ERR-4': 'Too many answer options.',
  'ERR-5': 'Blank or repeated option.',
  'ERR-6': 'Unsupported rating scale.',
  'ERR-7': 'This question’s guidance for the AI moderator is missing.',
  'ERR-8': 'Invalid probe setting.',
  'ERR-9': 'Unsupported option.',
  'ERR-12': 'Over the question limit.',
  'ERR-19': 'Message too long.',
  'ERR-20': 'Add the instructions respondents must follow.',
  'ERR-K': 'Question type not available.',
  'CNT-6': 'Remove scripted transition.',
  'QLT-4': 'Shorten the interview.',
  'QLT-RT': 'Question type doesn’t suit the study.',
  'QLT-DEV': 'Screen recording needs a computer.',
  'QLT-RTM': 'Research method not available for this data collection mode.',
  'QLT-7': 'Rephrase the yes/no question.',
  'ERR-10': 'Skip logic not available.',
  'ERR-13': 'Overlapping options.',
  'ERR-14': 'References an earlier answer.',
  'ERR-15': 'References a missing question.',
  'QLT-CTX': 'Improve this question’s guidance for the AI moderator (in its settings).',
  'QLT-11': 'Reduce open-ended questions.',
  'ERR-16': 'Repeated question.',
  'QLT-MERGE': 'Merge overlapping questions.',
  'QLT-TOPIC': 'Ask for new detail.',
  'QLT-FOCUS': 'Give the question one focus.',
  'QLT-OBJ': 'Add the learning objectives.',
  'QLT-OBJGAP': 'Cover every learning objective.',
  'QLT-OBJCOMBINE': 'Combine questions.',
  'QLT-OBJSPLIT': 'Split the learning objective.',
  'QLT-OBJWORD': 'Improve the learning objective.',
  'ERR-17': 'Question type doesn’t match.',
  'QLT-14': 'Shorten the question.',
  'QLT-LONG': 'Shorten the question.',
  'QLT-AI': 'Improve question wording.',
  'QLT-5': 'Align with the research goal.',
  'QLT-WEL': 'Complete the welcome screen.',
  'QLT-AUD': 'Describe the audience profile.',
  'QLT-BRIEF': 'Improve the research brief.',
  'QLT-L1': 'Two questions in one.',
  'QLT-L2': 'Leading wording.',
  'QLT-L3': 'No “None of these” option.',
  'QLT-L4': 'Unnamed scale ends.',
  'QLT-L5': 'Vague timeframe.',
  'QLT-L6': 'Unexplained abbreviation.',
  'QLT-L7': 'Double negative.',
  'QLT-L8': 'Hard to read.',
}

export function finding({ about, impact, summary, ...spec }: Spec): Finding {
  // What a note offers to write is clean (no stray spaces) and fits the field it goes in: one that would not fit is not offered.
  const offered = spec.suggestion
  if (offered && typeof offered.value === 'string') {
    const value = usable(offered.field, offered.value)
    spec = { ...spec, suggestion: value === undefined ? undefined : { ...offered, value } }
  }
  // A replacement for the whole text is the suggestion itself (same field, same limit); one for just some words only has to be clean.
  if (spec.inline?.replacement !== undefined) spec = { ...spec, inline: { ...spec.inline, replacement: usable(spec.inline.replacement === offered?.value ? offered.field : '', spec.inline.replacement) } }
  return { ...spec, summary: summary ?? SUMMARIES[spec.rule] ?? '', impact: impact ?? 'none', severity: severityOf(spec.category, impact ?? 'none'), key: `${spec.rule}|${spec.target}|${hash(about)}` }
}

/** The numbered position of a question among all of them, for messages. */
export const numberOf = (questions: Question[], q: Question) => questions.indexOf(q) + 1

export const isChoice = (q: Question) => q.kind === 'select-one' || q.kind === 'select-multiple'
