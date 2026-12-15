import { readsAsEnglish } from './englishWords'
import { standardOptions } from './templates'
import { FEATURES } from '../features'
import { defaultContext, type Clarification, type IntakeMode, type Proposal, type ProposedQuestion, type ProposedSettings } from '../ai/intake'
import { ALL_PROFILES_LABEL, PROJECT_AUDIENCE_PROFILES, audienceTextFor, selectionFrom } from '../projectAudiences'
import { MAX_OBJECTIVE_LENGTH, MAX_OBJECTIVES, MIN_OBJECTIVES, MIN_OBJECTIVE_LENGTH, fitName, type BriefField, type QuestionKind, type StudyDetails } from '../types'

/**
 * The system side of creating an activity: everything about the researcher's first message and the questions that follow that a rule can do, so the AI is
 * only asked for what needs understanding (reading a document, proposing answer options, open-ended requests for changes). The replies look like the AI's:
 * they are the same `Proposal` the chat already shows.
 */

/** What is being built up while the chat runs: the same pieces as a `Proposal`, without the words around them. */
export interface Draft {
  name: string
  goal: string
  /** The audience as text, for the cards: what the chosen profile (or all of the project's) says. Empty until the researcher chooses. */
  audience: string
  /** Who the study addresses, chosen from the project's audience profiles (never written by the AI): 'all', or one profile's id. */
  audienceSelection?: string
  /** The learning objectives, when the researcher wrote them or the AI wrote them to be confirmed. */
  objectives?: string[]
  /** The learning objectives are ones the AI drafted that the researcher picked from its choices: still the AI's wording, written to the rules, so they are not reviewed again when the study is built (user, 2026-11-09). */
  objectivesPicked?: boolean
  questions: ProposedQuestion[]
  settings: ProposedSettings
  /** The welcome (introduction) or goodbye message the researcher wrote themselves, kept as written; unset when they gave none. */
  welcome?: string
  goodbye?: string
  /** Links, material wording, stimuli, task length and device (`StudyDetails`), written by the setup assistant. */
  details?: StudyDetails
}

export const emptyDraft = (): Draft => ({ name: '', goal: '', audience: '', questions: [], settings: {} })
export const draftOf = (p: Proposal): Draft => ({ name: p.name, goal: p.goal, audience: p.audience, ...(p.audienceSelection ? { audienceSelection: p.audienceSelection } : {}), ...(p.objectives?.length ? { objectives: p.objectives } : {}), ...(p.objectivesPicked && p.objectives?.length ? { objectivesPicked: true } : {}), questions: p.questions, settings: p.settings, ...(p.welcome ? { welcome: p.welcome } : {}), ...(p.goodbye ? { goodbye: p.goodbye } : {}), ...(p.details ? { details: p.details } : {}) })

/** Whether the name is only the one the rules took from the goal (or none): the researcher or a document did not give one, so the AI names the study. */
export const ruleNamed = (d: { name: string; goal: string }) => !d.name.trim() || d.name === 'New research study' || d.name === nameFromGoal(d.goal)

// ---------------------------------------------------------------------------------------------------------------------------------------------------------
// Messages the researcher wrote

const WELCOME_LABEL = /^\s*(?:welcome(?:\s+(?:message|text|screen))?|intro(?:duction)?(?:\s+(?:message|text))?)\s*(?:[:\-–]\s*(.*))?$/i
const GOODBYE_LABEL = /^\s*(?:good-?bye(?:\s+(?:message|text|screen))?|thank[\s-]?you(?:\s+(?:message|text|screen|note))?|closing(?:\s+(?:message|text))?|exit(?:\s+(?:message|text))?|end(?:\s+(?:message|text|screen))?|farewell(?:\s+message)?)\s*(?:[:\-–]\s*(.*))?$/i
/** The title of a document's next section on a line of its own ("Discussion guide", "Questions"): it ends the welcome above it (Lev's guide, 2026-12-08). */
const SECTION_TITLE = /^\s*(?:(?:discussion|interview|moderator(?:['’]s)?)\s+guide|questions|questionnaire|interview questions|research goal|goal|audience(?:\s+profile)?|learning objectives)\s*:?\s*$/i
/** A line that starts something else: a numbered question or another label ("Research goal: …"). */
const OTHER_BLOCK = /^\s*(?:(?:q(?:uestion)?\s*)?\d{1,2}\s*[.):\-–]\s+\S|[A-Za-z][A-Za-z\s]{1,34}:\s*\S)/i

/**
 * The welcome (introduction) and goodbye messages the researcher wrote, found by their label ("Welcome message: …", "Introduction:", "Goodbye message:", "Thank you:"), with the
 * text after the label (that line only) or, for a label on its own line, the paragraph under it up to a blank line, a numbered question or another label. Returns what is left of the text without them, so they
 * are not also read as questions or as the goal. Only a label with text is taken: nothing is guessed.
 */
export function extractMessages(text: string): { welcome?: string; goodbye?: string; rest: string } {
  const lines = text.split('\n')
  const out: { welcome?: string; goodbye?: string } = {}
  const keep: string[] = []
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    const kind = WELCOME_LABEL.test(line) ? 'welcome' : GOODBYE_LABEL.test(line) ? 'goodbye' : null
    if (!kind || out[kind]) {
      keep.push(line)
      continue
    }
    const inline = (line.match(kind === 'welcome' ? WELCOME_LABEL : GOODBYE_LABEL)?.[1] ?? '').trim()
    const body = inline ? [inline] : []
    let j = i + 1
    // "Label: text" is that one line. A label on its own line takes the paragraph under it, up to a blank line, a numbered question or another label.
    if (!inline) {
      while (j < lines.length && !lines[j].trim()) j++
      while (j < lines.length && lines[j].trim() && !OTHER_BLOCK.test(lines[j]) && !SECTION_TITLE.test(lines[j]) && !WELCOME_LABEL.test(lines[j]) && !GOODBYE_LABEL.test(lines[j])) body.push(lines[j++].trim())
    }
    if (!body.length) {
      keep.push(line)
      continue
    }
    out[kind] = body.join('\n')
    i = j - 1
  }
  return { ...out, rest: keep.join('\n') }
}

// ---------------------------------------------------------------------------------------------------------------------------------------------------------
// Does the text state a goal?

const GOAL_VERBS = 'understand|learn|know|find out|figure out|explore|identify|measure|test|validate|discover|evaluate|assess|determine|investigate|uncover|gauge|compare|map'
const GOAL_PATTERNS: RegExp[] = [
  // "I want to understand…", "we would like to learn…", "we are trying to find out…"
  new RegExp(`\\b(?:i|we)(?:['’]d|['’]re|['’]m)?\\s+(?:(?:would|do|am|are)\\s+)?(?:want|wanna|need|aim|hope|plan|like|trying|looking|seeking|wish|intend)\\b[^.\\n]{0,25}?\\bto\\s+(?:${GOAL_VERBS})\\b`, 'i'),
  new RegExp(`\\b(?:trying|looking|seeking|hoping)\\s+to\\s+(?:${GOAL_VERBS})\\b`, 'i'),
  /\b(?:research\s+)?(?:goal|objective|aim|purpose)\s*(?:is|are|:|-|–)/i,
  // "Understand why…", "To learn how…"
  new RegExp(`^\\s*(?:to\\s+)?(?:${GOAL_VERBS})\\b`, 'i'),
]

/** Does this text say what the researcher is trying to learn? Keyword rules: a miss means the system asks, which is always safe. */
export function looksLikeGoal(text: string): boolean {
  const t = text.trim()
  if (t.split(/\s+/).length < 4) return false
  return GOAL_PATTERNS.some((p) => p.test(t))
}

// ---------------------------------------------------------------------------------------------------------------------------------------------------------
// Questions

const NUMBERED = /^\s*(?:q(?:uestion)?\s*)?\d{1,2}\s*[.):\-–]\s+(\S.*)$/i
const OPTION_MARK = /^\s*(?:\(?[a-hA-H][.)]|[-*•–·]|\(?[ivx]{1,4}[.)])\s+(\S.*)$/
const QUESTION_START = /^(?:describe|tell|explain|rate|rank|select|choose|list|name|share|what|which|who|whom|when|where|why|how|do|does|did|is|are|was|were|can|could|would|will|should|have|has|had|please)\b/i
const endsWithQuestionMark = (s: string) => /\?\s*$/.test(s)
const isChoicePrompt = (s: string) => /\b(?:which|select|choose|pick|rank|order|prefer)\b/i.test(s)

interface RawQuestion {
  text: string
  options: string[]
  /** Written with a number or a bullet, not just a line ending in a question mark. */
  marked: boolean
}

/** Splits text into the questions in it (with the options listed under them) and the plain sentences between them. */
/**
 * A numbered list typed on one line ("Here are my questions: 1) … 2) … 3) …"), one item per line, the words before it on a line of their own. Only numbers that run 1, 2, 3 … in order, each
 * followed by ")" or "." and a space, count, so "a scale of 1 to 10" is left alone (live test, 2026-11-10).
 */
export function splitInlineList(line: string): string[] {
  const marks = [...line.matchAll(/(?:^|\s)(\d{1,2})[.)]\s+/g)]
  const run: RegExpMatchArray[] = []
  for (const m of marks) if (Number(m[1]) === run.length + 1) run.push(m)
  if (run.length < 2) return [line]
  const starts = run.map((m) => m.index! + (m[0].length - m[0].trimStart().length))
  const before = line.slice(0, starts[0]).trim()
  const items = starts.map((at, i) => line.slice(at, starts[i + 1] ?? line.length).trim())
  return [...(before ? [before] : []), ...items]
}

/** A label on a line of its own that only says which question comes next ("Question 4", "Q4:"): the question is on the lines after it. */
/** A line telling the respondent how to take the survey: answer, complete or fill in the questions, survey or form (the following ones, the ones below). */
const SURVEY_INSTRUCTION = /^(?:please\s+)?(?:answer|complete|fill\s+(?:in|out)|read|respond\s+to)\b.*\b(?:questions?|survey|questionnaire|form|following|below)\b[^?]*$/i

const QUESTION_LABEL = /^\s*(?:question|q)\s*\d{1,2}\s*[.:)\-–]?\s*$/i

/**
 * A heading, not a question: words in Title Case with no question mark ("Orthogonal Variable Conflation (Double-Barreled Prompts)"), as numbered sections of a document are written
 * (live test, 2026-11-10: a survey with an analysis section after it).
 */
function isHeading(body: string): boolean {
  if (/[?:]\s*$/.test(body) || QUESTION_START.test(body)) return false
  const words = body.replace(/\([^)]*\)/g, ' ').split(/\s+/).filter((w) => /^[A-Za-z]/.test(w) && w.length > 3)
  return words.length >= 3 && words.filter((w) => /^[A-Z]/.test(w)).length / words.length >= 0.75
}

/**
 * Lines a document wrapped in the middle of a sentence, joined again: a line that does not end a sentence, followed by one that starts in lower case or with a bracket ("How satisfied are you
 * with the manager's" / "communication style?"). Short lines (answer options) are left alone (live test, 2026-11-10).
 */
function joinWrapped(lines: string[]): string[] {
  const out: string[] = []
  for (const line of lines) {
    const prev = out[out.length - 1]?.trim() ?? ''
    if (prev.length >= 25 && !/[?.!:;)\]]$/.test(prev) && !QUESTION_LABEL.test(prev) && /^\s*[a-z(]/.test(line)) out[out.length - 1] = `${out[out.length - 1].trimEnd()} ${line.trim()}`
    else out.push(line)
  }
  return out
}

function splitQuestions(text: string): { questions: RawQuestion[]; prose: string[] } {
  const questions: RawQuestion[] = []
  const prose: string[] = []
  let current: RawQuestion | null = null
  // After a "Question 4" label the next line is that question, whatever it ends with, and the short lines under it, up to a blank line or the next label, are its options.
  let labelled = false
  let underLabel = false
  for (const raw of joinWrapped(text.split(/\r?\n/).flatMap(splitInlineList))) {
    const line = raw.trimEnd()
    const trimmed = line.trim()
    if (!trimmed) {
      underLabel = false
      continue
    }
    // A table row under a question (a grid in a Word file: `docxXmlText` keeps each row as tab-separated cells) belongs to that question, not to the prose around the study
    // (`fitImported` reads it back with `gridTable`).
    if (current && raw.split('\t').length >= 3) continue
    if (QUESTION_LABEL.test(trimmed)) {
      current = null
      labelled = true
      underLabel = false
      continue
    }
    if (labelled) {
      labelled = false
      underLabel = true
      current = { text: trimmed, options: [], marked: true }
      questions.push(current)
      continue
    }
    if (underLabel && current) {
      // A placeholder for the answer box ("[ Open Text Box ]") or a note in brackets ("(Scale: 1 = Never …)") is not an option.
      if (/^\[.*\]$/.test(trimmed)) continue
      if (/^\(.*\)$/.test(trimmed)) {
        current.text = `${current.text} ${trimmed}`
        continue
      }
      if (trimmed.length <= 60 && !/[.?!]$/.test(trimmed)) {
        current.options.push(trimmed)
        continue
      }
      underLabel = false
    }
    const numbered = line.match(NUMBERED)
    if (numbered && isHeading(numbered[1].trim())) {
      current = null
      prose.push(numbered[1].trim())
      continue
    }
    if (numbered) {
      current = { text: numbered[1].trim(), options: [], marked: true }
      questions.push(current)
      continue
    }
    const option = line.match(OPTION_MARK)
    if (option) {
      const body = option[1].trim()
      // A bullet that is itself a question starts a new one; any other bullet under a question is one of its options.
      if (endsWithQuestionMark(body) || (QUESTION_START.test(body) && body.split(/\s+/).length >= 5)) {
        current = { text: body, options: [], marked: true }
        questions.push(current)
      } else if (current) current.options.push(body)
      else prose.push(body)
      continue
    }
    // A question wrapped over two lines (a document or a pasted PDF): a line that starts in lower case under a question that has not ended is the rest of it, not a question of its own.
    if (current && !current.options.length && !/[?.!:;]$/.test(current.text) && /^[a-z(]/.test(trimmed)) {
      current.text = `${current.text} ${trimmed}`
      continue
    }
    if (endsWithQuestionMark(trimmed)) {
      current = { text: trimmed, options: [], marked: false }
      questions.push(current)
      continue
    }
    // An indented line, or a short unpunctuated line under a choice question, is one of its options.
    if (current && ((/^\s{2,}\S/.test(raw) && trimmed.length <= 80) || (isChoicePrompt(current.text) && trimmed.length <= 60 && !/[.!?]$/.test(trimmed) && !QUESTION_START.test(trimmed)))) {
      current.options.push(trimmed)
      continue
    }
    // An instruction to the respondent about the survey itself ("Please answer the following questions.") is not a question (Tamy, 2026-11-13: a file's first line was read in as one).
    if (SURVEY_INSTRUCTION.test(trimmed)) {
      prose.push(trimmed)
      continue
    }
    if (QUESTION_START.test(trimmed) && /^(?:describe|tell|explain|rate|rank|select|choose|list|name|share|please)\b/i.test(trimmed)) {
      current = { text: trimmed, options: [], marked: false }
      questions.push(current)
      continue
    }
    prose.push(trimmed)
    current = null
  }
  return { questions, prose }
}

interface Scale {
  max: number
  lowLabel?: string
  highLabel?: string
}

/** A scale the text states: "1-5", "1 to 7", "5-point", with its ends when they are named ("1 = Poor, 5 = Excellent"). */
export function scaleStated(text: string): Scale | undefined {
  const ends = text.match(/\b([01])\s*=\s*([^,;)\n=]+?)\s*(?:,|;|\bto\b|\band\b|\)|-|–)\s*\b(\d{1,2})\s*=\s*([^,;)\n=]+)/i)
  const range = text.match(/\b([01])\s*(?:-|–|—|to)\s*(\d{1,2})\b/i)
  const points = text.match(/\b(\d{1,2})\s*-?\s*(?:point|pt|star)s?\b/i)
  let max: number | undefined
  if (points) max = Number(points[1])
  else if (range) max = Number(range[2]) - Number(range[1]) + 1
  else if (ends) max = Number(ends[3]) - Number(ends[1]) + 1
  if (!max || max < 2 || max > 11) return undefined
  return { max, ...(ends ? { lowLabel: ends[2].trim(), highLabel: ends[4].trim() } : {}) }
}

// A request to hand over a file or a recording, read from the verb and its object: "Upload a photo of …", "Record a short video of yourself", "Attach your receipt". Up to two
// words may sit between them ("a clear photo"), none of them a word that makes the photo, video or file the subject of the question ("share your thoughts about the photos").
const NOT_A_FILE_REQUEST = '(?!(?:about|on|of|regarding|thoughts|opinions?|feedback|views?|impressions?|reactions?)\\b)'
const handOver = (verbs: string, objects: string) => new RegExp(`\\b(?:${verbs})\\s+(?:us\\s+)?(?:(?:a|an|the|your|some|any|one|two|three|several|up to \\d+|\\d+)\\s+)?(?:${NOT_A_FILE_REQUEST}\\w+\\s+){0,2}?(?:${objects})\\b`, 'i')
const PHOTO_REQUEST = handOver('upload|attach|submit|send|share|take|snap|add', 'photos?|pictures?|images?|selfies?')
const VIDEO_REQUEST = handOver('upload|attach|submit|send|share|record|film|add', 'videos?|clips?|recordings?')
const DOCUMENT_REQUEST = handOver('upload|attach|submit|send|share|add', 'documents?|files?|pdfs?|pptx?|docx?|slides|presentations?|spreadsheets?|receipts?|invoices?')
const SCREEN_REQUEST = /\b(?:record|share|show)\s+(?:us\s+)?(?:your|the)\s+screen\b|\bscreen[-\s]?record(?:ing|ed)?\b/i

/** A bracketed label in a question ("[Single select]", "[Matrix]"). */
const TYPE_LABEL = /\[([^\]]{2,40})\]/

/** The type a question's bracketed label states, if any. */
function statedKind(text: string): QuestionKind | undefined {
  const label = text.match(TYPE_LABEL)?.[1].toLowerCase()
  if (!label) return undefined
  if (/multi|check all|select all|all that apply/.test(label)) return 'select-multiple'
  if (/single|radio|select one|choose one|^sc$|^ss$/.test(label)) return 'select-one'
  if (/\bnps\b|rating|scale|likert/.test(label)) return 'rating'
  if (/open|^oe$|verbatim/.test(label)) return 'open-end'
  return undefined
}

/** The kind of question, from its wording and what was listed under it. */
export function kindOf(text: string, options: string[]): QuestionKind {
  // What respondents are asked to hand over or record comes first: it is the most specific thing a question can say about how it is answered.
  if (SCREEN_REQUEST.test(text)) return 'screen-recording'
  if (PHOTO_REQUEST.test(text)) return 'upload-photo'
  if (VIDEO_REQUEST.test(text)) return 'upload-video'
  // "Upload" or "attach" on its own asks for a file, whatever it is called (a meal plan, a menu): a document, once a photo or a video has been ruled out.
  if (DOCUMENT_REQUEST.test(text) || /\b(?:upload|attach)\b/i.test(text)) return 'upload-document'
  // A type the document states in brackets wins ("[single select]", "[multi select]", "[rating]", "[NPS]", "[open end]"): research documents label their questions this way (Megan, 2026-11-18).
  const labelled = statedKind(text)
  if (labelled) return labelled
  // A question asking to rank its options is asked as a choice (ranking is out of scope, Tamy 2026-12-14): it falls through to the rules below.
  // Answers listed under the question with words, not numbers ("Very fresh", "Somewhat fresh"), make it a choice question even when it is worded like a rating: the labels would be lost
  // on a rating (Megan's usability test, 2026-11-18). Numbered answers ("1 - Not at all … 5 - Extremely") and a scale the text states are a rating.
  const worded = options.length >= 2 && !scaleStated(text) && !options.every((o) => /^\s*\d{1,2}\b/.test(o))
  if (worded) return /\b(?:select|choose|check|tick)\s+all\b|\ball that apply\b|\bmore than one\b|\bmultiple (?:choice|answers|options)\b|\bmulti(?:ple)?[- ]?select\b/i.test(text) ? 'select-multiple' : 'select-one'
  if (/\b(?:rate|rating)\b|\bhow (?:satisfied|likely|easy|difficult|important|useful|helpful|would you rate|much do you agree)\b|\bon a scale\b|\bscale of\b|\bagree or disagree\b/i.test(text) || scaleStated(text)) return 'rating'
  if (/\b(?:select|choose|check|tick)\s+all\b|\ball that apply\b|\bmore than one\b|\bmultiple (?:choice|answers|options)\b|\bmulti(?:ple)?[- ]?select\b/i.test(text)) return 'select-multiple'
  if (options.length >= 2) return 'select-one'
  if (/\bwhich of the following\b|\b(?:select|choose|pick) (?:one|an option|from)\b/i.test(text)) return 'select-one'
  return 'open-end'
}

const firstWords = (text: string, n: number) => text.replace(/[?.!:]+$/g, '').trim().split(/\s+/).slice(0, n).join(' ')

/**
 * Whether the rules read a document's questions badly, so the AI should read it instead: a question that starts in lower case (the end of a wrapped line), one that is a heading, or a
 * "Question 4" label taken as an answer option (live test, 2026-11-10).
 */
export function readLooksBroken(questions: ProposedQuestion[]): boolean {
  return questions.some((q) => /^[a-z]/.test(q.text.trim()) || isHeading(q.text.trim()) || (q.options ?? []).some((o) => QUESTION_LABEL.test(o)))
}

/** The questions in a text, typed by their wording; every detail the text does not state is left for the system to ask about. */
export function parseQuestions(text: string): ProposedQuestion[] {
  return splitQuestions(text).questions.map((raw) => toQuestion(raw))
}

/** A question written with its answers after the question mark ("Which plan? (2 meals, 3 meals)", "How satisfied are you? 1-5, 1 = Poor, 5 = Great"): the question and that tail, without its brackets. */
function answersTail(text: string): { stem: string; tail: string } | undefined {
  const at = text.lastIndexOf('?')
  if (at < 0) return undefined
  const tail = text
    .slice(at + 1)
    .trim()
    .replace(/^\((.*)\)$/s, '$1')
    .replace(/^(?:options|choices|answers|scale|(?:single|multi(?:ple)?)[- ]?(?:select|choice))\s*:\s*/i, '')
    .trim()
  return tail ? { stem: text.slice(0, at + 1).trim(), tail } : undefined
}

/** Options listed inline: two or more short items separated by commas, semicolons, slashes or "or" (a sentence such as "Please explain." is not a list). */
function inlineOptions(tail: string): string[] {
  if (/[.!]$/.test(tail)) return []
  // "Other, please specify" is one option, not two.
  const items = tail
    .replace(/\b(other)\s*,\s*(please specify)\b/gi, '$1 ($2)')
    .split(/\s*(?:,|;|\/|\bor\b)\s*/i)
    .map((s) => s.trim())
    .filter(Boolean)
  return items.length >= 2 && items.every((s) => s.length <= 40 && s.split(/\s+/).length <= 6 && !/^(?:and|but|then|please)\b/i.test(s)) ? items : []
}

/** A question's text without the options or scale written after its question mark, once those are the question's own options or scale. */
export function withoutAnswers(text: string, kind: QuestionKind): string {
  const after = answersTail(text)
  if (!after) return text
  if (kind === 'rating') return scaleStated(after.tail) ? after.stem : text
  return (kind === 'select-one' || kind === 'select-multiple') && inlineOptions(after.tail).length ? after.stem : text
}

function toQuestion(raw: RawQuestion): ProposedQuestion {
  // Answers written after the question mark become the question's options or scale, and leave its text (user, 2026-11-03).
  const after = answersTail(raw.text)
  // A type label written before the answers ("[Select multiple] Beans; Roaster; …") says how to answer, it is not part of the first answer.
  const tail = after ? after.tail.replace(/^\s*\[([^\]]{2,40})\]\s*/, (label, inner: string) => (statedKind(label) || /matrix|grid/i.test(inner) ? '' : label)) : ''
  const listed = !raw.options.length && after ? inlineOptions(tail) : []
  const kind = kindOf(raw.text, listed.length ? listed : raw.options)
  const choice = kind === 'select-one' || kind === 'select-multiple'
  const scaleTail = kind === 'rating' && after ? scaleStated(after.tail) : undefined
  // A rating with its points listed under it as words ("Strongly agree" … "Strongly disagree"): the first and last are its ends, in the order written.
  const words = kind === 'rating' && (raw.options.length === 3 || raw.options.length === 5) && raw.options.every((o) => !/^\d+$/.test(o)) ? raw.options : undefined
  const scale = scaleTail ?? (kind === 'rating' ? scaleStated(raw.text) : undefined) ?? (words ? { max: words.length, lowLabel: words[0], highLabel: words[words.length - 1] } : undefined)
  // A scale stated in brackets after the question ("(Scale: 1 = Never, 5 = Extremely Satisfied)") is the scale, not part of the wording.
  const bracketed = kind === 'rating' && scale ? raw.text.replace(/\s*\((?:scale)\b[^)]*\)\s*$/i, '') : raw.text
  const worded = after && (scaleTail || (choice && listed.length)) ? after.stem : bracketed
  // A type label ("[Single select]", "[Matrix]") is for whoever programs the survey, not the respondent: it leaves the wording (2026-11-20).
  const label = worded.match(TYPE_LABEL)?.[1] ?? ''
  const text = label && (statedKind(worded) || /matrix|grid/i.test(label)) ? worded.replace(TYPE_LABEL, ' ').replace(/\s+/g, ' ').trim() : worded
  return {
    text,
    kind,
    ...(/matrix|grid/i.test(label) ? { grid: true } : {}),
    ...(choice ? { options: listed.length ? listed : raw.options } : {}),
    label: firstWords(text, 4),
    context: defaultContext(),
    ...(scale ? { scale } : {}),
    stated: [],
  }
}

// ---------------------------------------------------------------------------------------------------------------------------------------------------------
// Learning objectives

/** Learning objectives written as a list: one per line (bullets or numbers allowed) or separated by semicolons; sentences that are too short or too long are left out. */
export function parseObjectiveList(text: string): string[] {
  const lines = text.split(/\r?\n/).map((l) => l.replace(/^\s*(?:\(?\d{1,2}[.):]|[-*•–·])\s*/, '').trim()).filter(Boolean)
  const parts = lines.length > 1 ? lines : (lines[0] ?? '').split(/\s*;\s*/).map((p) => p.trim())
  return [...new Set(parts.map((p) => p.replace(/[.;]+$/, '')).filter((p) => p.length >= MIN_OBJECTIVE_LENGTH && p.length <= MAX_OBJECTIVE_LENGTH))].slice(0, MAX_OBJECTIVES)
}

const OBJECTIVES_LABEL = /^\s*(?:learning|research|study)\s+objectives?\s*(?:[:\-–]\s*(.*))?$/i
const LIST_LINE = /^\s*(?:\(?\d{1,2}[.):]|[-*•–·])\s+\S/

/**
 * The learning objectives a text lists under a heading of that name ("Learning objectives: …", with the items on the same line separated by semicolons, or as bullets or numbers under it), and the
 * text without that section (so its numbered lines are not read as questions). A bare "Objectives:" is the goal, as before.
 */
export function extractObjectives(text: string): { objectives: string[]; rest: string } {
  const lines = text.split(/\r?\n/)
  const at = lines.findIndex((l) => OBJECTIVES_LABEL.test(l))
  if (at < 0) return { objectives: [], rest: text }
  const inline = lines[at].match(OBJECTIVES_LABEL)?.[1] ?? ''
  let end = at + 1
  // An objective is a statement: a list line that is a question is where the questions start.
  while (end < lines.length && LIST_LINE.test(lines[end]) && !/\?\s*$/.test(lines[end])) end++
  const objectives = parseObjectiveList([inline, ...lines.slice(at + 1, end)].filter(Boolean).join('\n'))
  return { objectives, rest: [...lines.slice(0, at), ...lines.slice(end)].join('\n') }
}

// ---------------------------------------------------------------------------------------------------------------------------------------------------------
// Audience, settings, name

/** The audience, when the text says who it is ("audience profile: …", "among …"). */
export function extractAudience(text: string): string {
  const named = text.match(/(?:target\s+audience|audience\s+profile|audience|respondents?|participants?)\s*(?:is|are|:|-|–|should be|will be)\s*([^.\n]{5,200})/i) ?? text.match(/(?:^|\n)\s*who\s*:\s*([^.\n]{5,200})/i)
  if (named) return named[1].trim().replace(/[.;,]+$/, '')
  const among = text.match(/\b(?:among|amongst)\s+((?:our|my|the|us|uk|u\.s\.|[a-z]+)\s[^.\n]{4,160})/i)
  return among ? among[1].trim().replace(/[.;,]+$/, '') : ''
}

/** A language found in a text: one the app supports, or any other (which the researcher is asked about). */
export type DetectedLanguage = 'en-US' | 'es-ES' | 'other'

const ISO: Record<string, DetectedLanguage> = { eng: 'en-US', spa: 'es-ES' }
/** Shorter pieces are too small for the detector to tell languages apart. */
const MIN_LANGUAGE_CHARS = 20

/** How close English's score must be to the winner's (1) for a piece read as another language to be taken as English. */
const CLOSE_TO_ENGLISH = 0.85

/** A language that is only a sliver of the text (a stray quoted phrase or brand line) is not the language the researcher writes in. */
const MIN_LANGUAGE_SHARE = 0.1

/**
 * The languages a text is written in, read piece by piece (each line and sentence) with a rule-based detector (no AI), so a text that mixes languages shows
 * all of them. The detector is loaded the first time it is needed, so it is not part of the page's first download.
 */
export async function languagesIn(text: string): Promise<DetectedLanguage[]> {
  const { franc, francAll } = await import('franc-min')
  const chars = new Map<DetectedLanguage, number>()
  for (const piece of text.split(/[\n.?!¿¡]+/)) {
    const clean = piece.replace(/\s+/g, ' ').trim()
    if (clean.length < MIN_LANGUAGE_CHARS) continue
    const code = readsAsEnglish(clean) ? 'eng' : franc(clean, { minLength: MIN_LANGUAGE_CHARS })
    // A short English sentence the detector reads as another language only barely (English scores almost as high) is English: the detector is unreliable on short pieces.
    if (code !== 'und' && !ISO[code] && (francAll(clean, { minLength: MIN_LANGUAGE_CHARS }).find(([c]) => c === 'eng')?.[1] ?? 0) >= CLOSE_TO_ENGLISH) continue
    if (code !== 'und') chars.set(ISO[code] ?? 'other', (chars.get(ISO[code] ?? 'other') ?? 0) + clean.length)
  }
  const total = [...chars.values()].reduce((a, b) => a + b, 0)
  return [...chars].filter(([, n]) => n / total >= MIN_LANGUAGE_SHARE).map(([language]) => language)
}

/**
 * Whether the researcher wrote in a language other than English (studies are English only for now: `FEATURES.otherLanguages`). Spanish, the one other language the detector names, counts
 * whenever it is found; "other" only when no English was found beside it, because the detector reads some short English lines as another language (Tamy, 2026-11-24: an English brief with
 * three research questions got "Studies can only be written in English for now"). German, French and the rest come back as "other" alone.
 */
export const writtenInAnotherLanguage = (found: DetectedLanguage[]): boolean => found.includes('es-ES') || (found.includes('other') && !found.includes('en-US'))

/**
 * What the languages found mean for the study's default language: one supported language sets it; two or more supported ones are a mix the researcher is asked about (in Manual). "other" is not
 * a second language: the detector reads short English sentences as it often ("What made choosing a destination difficult?"), and a language the app can't use is stopped by the guardrails first
 * (user, 2026-11-09: an all-English chat was asked which language to translate from).
 */
export function languageFrom(found: DetectedLanguage[]): { language?: Exclude<DetectedLanguage, 'other'>; conflict: boolean } {
  const supported = [...new Set(found.filter((l): l is Exclude<DetectedLanguage, 'other'> => l !== 'other'))]
  return supported.length === 1 ? { language: supported[0], conflict: false } : { conflict: supported.length > 1 }
}

/** Settings the text asks for directly. */
export function detectSettings(text: string): ProposedSettings {
  const out: ProposedSettings = {}
  const t = ` ${text.toLowerCase().replace(/\s+/g, ' ')} `
  if (/\b(?:in|using)\s+spanish\b|en español|\bespañol\b/.test(t)) out.language = { value: 'es-ES', stated: true }
  else if (/\bin\s+english\b/.test(t)) out.language = { value: 'en-US', stated: true }
  const translate = t.match(/\btranslate\b[^.]{0,30}\b(?:to|into)\s+(spanish|english)\b/)
  if (translate) out.translateTo = { value: translate[1] === 'spanish' ? 'es-ES' : 'en-US', stated: true }
  if (/\baudio[- ]only\b|\bwithout video\b|\bno video\b/.test(t)) out.recordVideo = { value: false, stated: true }
  else if (/\brecord(?:ed|ing)?\s+(?:the\s+)?video\b|\bon video\b|\bwith video\b/.test(t)) out.recordVideo = { value: true, stated: true }
  return out
}

const LEAD = new RegExp(`^(?:(?:i|we)(?:['’]d|['’]re|['’]m)?\\s+(?:(?:would|do|am|are)\\s+)?(?:want|wanna|need|aim|hope|plan|like|trying|looking|seeking|wish|intend)\\s+to\\s+|(?:the\\s+)?(?:research\\s+)?(?:goal|objective|aim|purpose)\\s*(?:is|:)\\s*(?:to\\s+)?|to\\s+)?(?:${GOAL_VERBS})\\s+`, 'i')

/** A label a document puts before its goal ("Research goal: …", "Objective –"): not part of the goal. */
const GOAL_LABEL = /^\s*(?:the\s+)?(?:research\s+)?(?:goal|objective|aim|purpose)\s*[:\-–]\s*/i
export const stripGoalLabel = (goal: string) => goal.replace(GOAL_LABEL, '').trim()

/** Where the subject of a goal ends and its reason begins: a comma or other break, or "so (that)", "because", "in order to", "to decide/inform/…". */
const CLAUSE_BREAK = /\s*[,;:()–—]\s*|\s+(?:so(?:\s+that)?|because|in\s+order\s+to|and\s+then|to\s+(?:decide|inform|help|guide|prioriti[sz]e|plan|shape|improve|support))\s+/i
/** Small words a name never ends on: articles, prepositions, conjunctions, possessives and quantifiers. */
const SMALL_WORD = /^(?:a|an|the|of|on|in|into|for|to|and|or|but|with|at|by|from|about|as|our|their|its|my|your|his|her|this|that|these|those|each|every|some|any|all|is|are|was|were)$/i
/** The most words the rules keep for a name (Tamy, 2026-11-09: names of 2 to 6 words). */
const NAME_WORDS = 6

/**
 * A short name for the activity from the goal, when no model names it ("Customers abandon the checkout on mobile"); a document's own name or the AI's is used when there is one. The goal's
 * label, its opening verb ("Understand why") and its reason ("so we can decide …") are left out; at most six words, never ending on a small word such as "on" or "the" (Tamy, 2026-11-09:
 * the cut name read "Customers abandon the checkout on").
 */
export function nameFromGoal(goal: string): string {
  const body = stripGoalLabel(goal)
    .replace(LEAD, '')
    .replace(/^(?:why|how|what|whether|if|which|who|when|where)\s+/i, '')
    .replace(/^(?:our|my|the|their|these|those)\s+/i, '')
  const subject = body.split(CLAUSE_BREAK)[0] ?? body
  const words = subject.replace(/[.?!]+$/g, '').split(/\s+/).filter(Boolean).slice(0, NAME_WORDS)
  while (words.length > 2 && SMALL_WORD.test(words[words.length - 1].replace(/[^\p{L}]/gu, ''))) words.pop()
  if (words.length < 2) return 'New research study'
  const name = words.join(' ')
  return fitName(`${name.charAt(0).toUpperCase()}${name.slice(1)}`) || 'New research study'
}

// ---------------------------------------------------------------------------------------------------------------------------------------------------------
// The first message

export interface FirstMessage {
  draft: Draft
  /** Text that was neither a goal nor questions (for example "meal kit subscribers"): kept as a note, never used as the goal. */
  note: string
}

/** A sentence that tells the assistant to read the attachment ("Use the attached notes."), or that names the audience ("Audience: US adults…"): neither is part of the goal. */
const GOAL_ASIDE = /^(?:please\s+)?(?:(?:use|using|read|see|check|based\s+on)\b[^.?!]*\b(?:attached|attachment|file|document|pdf|notes|brief)\b|(?:target\s+)?(?:audience|respondents?|participants?)(?:\s+profile)?\s*[:\-–]|who\s*:)/i

/** The goal as the researcher wrote it, without those sentences (the audience is read from its own sentence); the whole text when nothing else is left. */
/** The words that only introduce the list of questions ("Here are my questions:", "My questions are:"), at the end of the prose: not part of the goal (live test, 2026-11-10). */
const LIST_LEAD = /\s*(?:here\s+(?:are|is)|these\s+are|below\s+are|see|and)?\s*(?:my|the|our|some|a\s+few)?\s*(?:draft\s+|rough\s+)?(?:questions?|question\s+list|list(?:\s+of\s+questions)?)(?:\s+(?:are|is|below)|\s+(?:I|we)(?:\s+(?:had|have|was|were|am|are))?\s+(?:in\s+mind|thinking\s+of|thinking\s+about|would\s+ask|want\s+to\s+ask))?\s*:\s*$/i

export function goalWithoutAsides(fullText: string): string {
  // Written under its label ("Goal: …"): the label goes, and so does every other labelled field after it on the line (`BRIEF_LABEL`).
  const labelled = fullText.trim().match(/^(?:research\s+)?goals?\s*[:\-–]\s*(\S[\s\S]*)$/i)
  if (labelled) return upToNextLabel(labelled[1]).replace(LIST_LEAD, '').trim()
  const stripped = fullText.replace(LIST_LEAD, '').trim()
  const text = stripped.split(/\s+/).length >= 4 ? stripped : fullText
  const sentences = text.match(/[^.?!]+[.?!]*\s*/g) ?? [text]
  const kept = sentences.filter((s) => !GOAL_ASIDE.test(s.trim())).join('').trim()
  return kept.split(/\s+/).length >= 4 ? kept : text
}

/** What the researcher's first message gives, by rules: a goal (the text as written), questions, an audience, settings. */
export function readMessage(fullText: string): FirstMessage {
  const { welcome, goodbye, rest: withObjectives } = extractMessages(fullText)
  const listed = extractObjectives(withObjectives)
  // A discussion guide written as "Q1. Title", the question, an "Objective:" note and its answers: read block by block (Lev's guide, 2026-12-08).
  const guide = readGuideBlocks(listed.rest)
  const objectives = listed.objectives.length ? listed.objectives : (guide?.topics ?? [])
  const text = guide ? guide.before : listed.rest
  const split = splitQuestions(text)
  const questions = guide ? split.questions.filter((q) => q.marked && endsWithQuestionMark(q.text)) : split.questions
  const { prose } = split
  const proseText = prose.join(' ').trim()
  const draft = emptyDraft()
  draft.settings = detectSettings(text)
  if (welcome) draft.welcome = welcome
  if (goodbye) draft.goodbye = goodbye
  if (objectives.length) draft.objectives = objectives
  const single = questions.length === 1 && !questions[0].marked && questions[0].options.length === 0 && !proseText
  // One unmarked line such as "Why do subscribers cancel?" is the research question itself: a goal.
  if (single && /^(?:why|how|what|which|who|when)\b/i.test(questions[0].text) && questions[0].text.split(/\s+/).length >= 6) {
    draft.goal = questions[0].text
  } else {
    draft.questions = [...questions.map(toQuestion), ...(guide?.questions ?? [])]
    if (looksLikeGoal(proseText)) draft.goal = goalWithoutAsides(proseText)
  }
  draft.audience = extractAudience(text)
  draft.name = draft.goal ? nameFromGoal(draft.goal) : ''
  return { draft, note: draft.goal ? '' : proseText }
}

/** "Q1. Getting to know you", "Question 12 - Overall experience": a numbered heading with words after it. */
const GUIDE_HEADING = /^\s*(?:q|question)\s*(\d{1,2})\s*[.):\-–]\s*(\S.*)$/i
/** A note for the moderator under a question ("Objective: …", "Probe: …", "Moderator note: …"): the question's guidance, kept word for word. */
const GUIDE_NOTE = /^\s*(?:objectives?|purpose|moderator(?:['’]s)?\s+notes?|notes?\s+(?:for|to)\s+(?:the\s+)?(?:moderator|interviewer|ai)|notes?|probes?|probing|context(?:\s+for\s+(?:the\s+)?ai)?|ai\s+(?:guidance|context|instructions?)|guidance|instructions?|listen\s+for|follow[- ]?ups?)\s*[:\-–]\s*(\S.*)$/i

/**
 * A discussion guide whose questions are written as numbered headings ("Q6. How you feel"), each followed by the question, notes for the moderator ("Objective: …") and any answers listed under it
 * (Lev's guide, 2026-12-08: each heading was read as a question of its own, a question that was a statement ("Tell me…", "To start, tell me…") was dropped, and every "Objective:" note was lost).
 * The heading is the question's label, the notes its guidance (stated, so they are kept as written), and short lines under the question its answers. The numbered statements before the first
 * heading (the topics under the research goal) are the learning objectives. Null unless at least two such headings are found.
 */
export function readGuideBlocks(text: string): { questions: ProposedQuestion[]; before: string; topics: string[] } | null {
  const lines = text.split(/\r?\n/)
  const at = lines.flatMap((l, i) => (GUIDE_HEADING.test(l) ? [i] : []))
  if (at.length < 2) return null
  const questions: ProposedQuestion[] = []
  at.forEach((start, n) => {
    const title = lines[start].match(GUIDE_HEADING)![2].trim()
    const body = lines.slice(start + 1, at[n + 1] ?? lines.length).map((l) => l.trim()).filter(Boolean)
    const notes: string[] = []
    const rest: string[] = []
    for (const line of body) {
      const note = line.match(GUIDE_NOTE)
      if (note) notes.push(note[1].trim())
      // A line under a note, not an answer, carries the note on ("Objective: …" then a second sentence on its own line).
      else if (notes.length && rest.length && line.length > 60) notes[notes.length - 1] += ` ${line}`
      else rest.push(line)
    }
    // The heading itself is the question when it asks one and nothing under it does.
    const asked = endsWithQuestionMark(title) && !rest.some((l) => endsWithQuestionMark(l) || l.length > 60)
    const words = asked ? [title, ...rest] : rest
    if (!words.length) return
    // The wording runs on while a line is long or the wording has not asked yet; short lines after a question are its answers.
    let wording = words[0]
    let i = 1
    while (i < words.length && !endsWithQuestionMark(wording) && (words[i].length > 60 || /^[a-z(]/.test(words[i]))) wording = `${wording} ${words[i++]}`
    const options = words.slice(i).map((o) => o.replace(/^\s*(?:[-*•–·]|\(?[a-z\d]{1,2}[.)])\s+/i, '').trim()).filter(Boolean)
    const q = toQuestion({ text: wording, options, marked: true })
    questions.push({ ...q, ...(asked ? {} : { label: title }), ...(notes.length ? { context: notes.join('\n') } : {}), stated: [...(asked ? [] : (['label'] as const)), ...(notes.length ? (['aiContext'] as const) : [])] })
  })
  if (questions.length < 2) return null
  const intro = lines.slice(0, at[0])
  // The numbered statements before the questions are the topics the guide sets out to learn.
  const topicLines = intro.filter((l) => LIST_LINE.test(l) && !/\?\s*$/.test(l))
  const topics = topicLines.length >= MIN_OBJECTIVES ? parseObjectiveList(topicLines.join('\n')) : []
  const before = topics.length ? intro.filter((l) => !topicLines.includes(l)) : intro
  return { questions, before: before.join('\n'), topics }
}

// ---------------------------------------------------------------------------------------------------------------------------------------------------------
// Gaps: what to ask next

export type AskKind = 'goal' | 'audience' | 'objectives' | 'scale' | 'options' | 'perspective' | 'questions' | 'clarify' | 'unsupported' | 'format' | 'language' | 'country'

export interface Ask {
  kind: AskKind
  clarification: Clarification
  intro: string
  /** The turn a guardrail question (kind `format`, `language` or `country`) interrupted, so the answer carries it on (see `intake/guardrails.ts`). */
  resume?: import('./guardrails').GuardResume
  /** How many clarifying questions were asked so far (kind `clarify`). The `unsupported` kind (another format, or not research) is a message with no question: the next message starts over. */
  rounds?: number
  /** The questions (0-based positions) the ask is about: the ratings without a scale, or the choice question without options. */
  questions?: number[]
}

const CHOICE_KINDS: QuestionKind[] = ['select-one', 'select-multiple']
const needsScale = (q: ProposedQuestion) => q.kind === 'rating' && !q.scale
const needsOptions = (q: ProposedQuestion) => CHOICE_KINDS.includes(q.kind) && (q.options?.filter((o) => o.trim()).length ?? 0) < 2

const list = (ns: number[]) => (ns.length === 1 ? `Question ${ns[0]}` : `Questions ${ns.slice(0, -1).join(', ')} and ${ns[ns.length - 1]}`)

/**
 * A question written as a note about respondents ("How long have they been thinking about it?"): it says they, them or their and never you. Built as written it would be read to the
 * respondent like that, so the chat offers to ask it as "you" (Kirsten Nantz's feedback, 2026-11-05: she expected Build it as written to do this, and the assistant refused).
 */
export const talksAboutRespondents = (q: ProposedQuestion) => !q.keepPerson && /\b(?:they|them|their|theirs|themselves|they['’](?:re|ve|d|ll))\b/i.test(q.text) && !/\b(?:you|your|yours|yourself|you['’](?:re|ve|d|ll))\b/i.test(q.text)

const YOU_FOR: Record<string, string> = { they: 'you', them: 'you', their: 'your', theirs: 'yours', themselves: 'yourself' }
/** The question asked to the respondent: they, them, their, theirs, themselves (and they're, they've, they'd, they'll) become you, your, yours, yourself, keeping a capital letter. */
export function askedAsYou(text: string): string {
  return text.replace(/\b(they|them|their|theirs|themselves)(['’](?:re|ve|d|ll))?\b/gi, (_word: string, base: string, tail: string | undefined) => {
    const you = YOU_FOR[base.toLowerCase()]
    const cased = base[0] === base[0].toUpperCase() ? you.charAt(0).toUpperCase() + you.slice(1) : you
    return cased + (tail ?? '')
  })
}

/** The answers to the offer, as the chat's buttons send them. */
export const ASK_AS_YOU = 'Ask them as “you”'
export const KEEP_AS_THEY = 'Keep my wording'

/** What the AI would say about a gap in how questions are answered: asked in the system's own words. */
const FORMAT_INTRO = 'Before I go on, I need one detail about how a question is answered.'

/**
 * The next thing the system has to ask, or null when the draft is complete. In Manual mode the gaps in how questions are answered come first (a rating's scale, a
 * choice question's options, one at a time), then the goal, then the audience. In Auto mode the system fills those gaps itself and the AI infers the goal and the audience, so it asks only when nothing was given
 * at all (the questions or what the study is about); the goal and the audience are asked only when no model could infer them.
 */
export function nextAsk(draft: Draft, mode: IntakeMode, answered?: AskKind): Ask | null {
  if (mode === 'as-written') {
    const ratings = draft.questions.flatMap((q, i) => (needsScale(q) ? [i] : []))
    if (ratings.length)
      return {
        kind: 'scale',
        intro: FORMAT_INTRO,
        questions: ratings,
        clarification: {
          question: `${list(ratings.map((i) => i + 1))} ${ratings.length === 1 ? 'is a rating question' : 'are rating questions'}: how many points should the scale have, and what do its ends mean?`,
          choices: [{ label: '3 points', description: '1 = Low, 3 = High' }, { label: '5 points', description: '1 = Poor, 5 = Excellent' }],
        },
      }
    const choice = draft.questions.findIndex(needsOptions)
    if (choice >= 0)
      return {
        kind: 'options',
        intro: FORMAT_INTRO,
        questions: [choice],
        clarification: { question: `Question ${choice + 1} asks respondents to choose or rank, but I can’t find the answer options. What are they? Type them separated by commas or on separate lines.` },
      }
    // The wording stays the researcher's: questions that talk about respondents as "they" are only offered as "you", never changed unasked.
    const third = draft.questions.flatMap((q, i) => (talksAboutRespondents(q) ? [i] : []))
    if (third.length) {
      const one = third.length === 1
      return {
        kind: 'perspective',
        intro: 'I kept your questions word for word.',
        questions: third,
        clarification: {
          question: `${list(third.map((i) => i + 1))} ${one ? 'talks' : 'talk'} about respondents as “they”, and the AI moderator reads ${one ? 'it' : 'them'} to the respondent as written. Should I ask ${one ? 'it' : 'them'} as “you”?`,
          choices: [
            { label: ASK_AS_YOU, description: `For example “${askedAsYou(draft.questions[third[0]].text)}”` },
            { label: KEEP_AS_THEY, description: 'Leave the wording exactly as you wrote it.' },
          ],
        },
      }
    }
  }
  // Auto mode never asks for input while there is something to build from: the AI infers the goal and the audience, and suggests the questions when there are none. It asks
  // only when nothing usable was given at all, once, so the chat never loops on it.
  if (mode === 'review' && !draft.questions.length && !draft.goal.trim() && answered !== 'questions')
    return { kind: 'questions', intro: 'Let’s start with what you want to ask.', clarification: { question: 'Paste your questions or attach a file with them, or tell me what you are trying to learn.' } }
  if (!draft.goal.trim()) return { kind: 'goal', intro: 'Let’s start with your research goal.', clarification: { question: 'What are you trying to learn, and why does it matter?' } }
  // The audience: what the researcher said or the AI inferred joins the project's audience profiles (there are no project settings yet); only when there is none is it chosen from the list.
  if (!draft.audience.trim() && !draft.audienceSelection)
    return PROJECT_AUDIENCE_PROFILES.length
      ? { kind: 'audience', intro: 'Next, who you want to hear from.', clarification: { question: 'Who should take part? Choose an audience profile of the project, or tell me about their country, behavior, tenure or demographics.', choices: [...(PROJECT_AUDIENCE_PROFILES.length > 1 ? [{ label: ALL_PROFILES_LABEL, description: 'Every audience profile of the project' }] : []), ...PROJECT_AUDIENCE_PROFILES.map((p) => ({ label: p.name, description: p.text }))] } }
      : { kind: 'audience', intro: 'Next, who you want to hear from.', clarification: { question: 'Who should take part? Tell me about their country, behavior, tenure or demographics.' } }
  // The learning objectives come after the goal and the audience. Auto mode never asks for them (the AI infers them, and a missing set is only suggested in the Summary); Manual asks when no model could write them.
  if (mode === 'as-written' && (draft.objectives?.length ?? 0) < MIN_OBJECTIVES) return { kind: 'objectives', intro: 'Last, what should the study find out?', clarification: { question: 'List at least two topics, one per line, in the order the interview covers them. Start each with a verb, for example “Understand why subscribers cancel.”' } }
  return null
}

/** The ends of a rating scale chosen from the question's wording (Auto mode, when nothing was stated). */
/**
 * The end labels of a rating do not fit its wording: a satisfaction question with agree / disagree ends, or ends in the wrong order (the positive end first). Only for wordings the default
 * scale knows (satisfied, likely, easy, important, agree, useful); anything else is left as it is (Tamy, 2026-11-13: Improve it kept "Strongly Agree … Strongly Disagree" on "How satisfied").
 */
export function scaleMisfits(text: string, low: string, high: string): boolean {
  const fit = defaultScale(text)
  if (fit.lowLabel === 'Poor') return false
  const stem = (label: string) => label.toLowerCase().replace(/^(very|strongly|not at all|extremely)\s+/, '').replace(/^(dis|un)/, '')
  const want = stem(fit.highLabel ?? "")
  const words = (label: string) => label.toLowerCase()
  if (!words(low).includes(want) && !words(high).includes(want)) return true
  // The positive end first: the low label is the default's high one.
  return words(low).trim() === words(fit.highLabel ?? "").trim()
}

export function defaultScale(text: string, max = 5): Scale {
  const t = text.toLowerCase()
  const ends: [RegExp, string, string][] = [
    [/satisf/, 'Very dissatisfied', 'Very satisfied'],
    [/likel/, 'Very unlikely', 'Very likely'],
    [/\beasy|\bdifficult|\beffort/, 'Very difficult', 'Very easy'],
    [/important/, 'Not at all important', 'Extremely important'],
    [/agree/, 'Strongly disagree', 'Strongly agree'],
    [/useful|helpful/, 'Not at all useful', 'Extremely useful'],
  ]
  const hit = ends.find(([re]) => re.test(t))
  return { max, lowLabel: hit?.[1] ?? 'Poor', highLabel: hit?.[2] ?? 'Excellent' }
}

/**
 * A rating that came with its answers listed as words ("Always", "Sometimes", "Never") but no scale takes its scale from them: as many points as answers, the first and last as its ends, in the
 * order written (as `toQuestion` does for a typed list). The document reader can hand one over like that, and the gap then made the assistant ask about it, even in a study built as written
 * (Tamy, 2026-11-10). No wording is changed.
 */
export function withListedScales(draft: Draft): Draft {
  const words = (q: ProposedQuestion) => (q.options ?? []).map((o) => o.trim()).filter(Boolean)
  const listed = (q: ProposedQuestion) => needsScale(q) && words(q).length >= 3 && words(q).length <= 11 && words(q).every((o) => !/^\d+$/.test(o))
  if (!draft.questions.some(listed)) return draft
  return { ...draft, questions: draft.questions.map((q) => (listed(q) ? { ...q, scale: { max: words(q).length, lowLabel: words(q)[0], highLabel: words(q)[words(q).length - 1] } } : q)) }
}

/** Auto mode fills in a rating's scale itself (5 points, ends from the wording). */
export function withDefaultScales(draft: Draft): Draft {
  return { ...draft, questions: draft.questions.map((q) => (needsScale(q) ? { ...q, scale: defaultScale(q.text) } : q)) }
}

/** The choice questions that still have no options (Auto mode asks the AI to propose them, once). */
export const questionsWithoutOptions = (draft: Draft) => draft.questions.flatMap((q, i) => (needsOptions(q) ? [i] : []))

/** The options typed or pasted as a list: one per line, or separated by commas, semicolons or "or". */
export function parseOptionList(text: string): string[] {
  const lines = text.split(/\r?\n/).map((l) => l.replace(/^\s*(?:\(?[a-zA-Z0-9]{1,2}[.)]|[-*•–·])\s+/, '').trim()).filter(Boolean)
  const parts = lines.length > 1 ? lines : (lines[0] ?? '').split(/\s*[,;]\s*|\s+\bor\b\s+/i).map((p) => p.trim().replace(/^and\s+/i, '')).filter(Boolean)
  return [...new Set(parts)].slice(0, 20)
}

/**
 * The researcher's answer to an ask, applied to the draft. Returns null when the answer can't be used (the same ask is then repeated, with a note), so nothing
 * is guessed from a reply that doesn't answer.
 */
export function applyAnswer(draft: Draft, ask: Ask, text: string): Draft | null {
  const answer = text.trim()
  if (!answer) return null
  if (ask.kind === 'questions') {
    // Questions pasted, or only words: those are then the goal.
    const read = readMessage(answer).draft
    return {
      ...draft,
      questions: read.questions,
      goal: draft.goal || read.goal || (read.questions.length ? '' : answer),
      audience: draft.audience || read.audience,
      name: draft.name || read.name,
      settings: { ...detectSettings(answer), ...draft.settings },
    }
  }
  if (ask.kind === 'goal') {
    const audience = draft.audience || extractAudience(answer)
    return { ...draft, goal: answer, name: draft.name || nameFromGoal(answer), audience, settings: { ...detectSettings(answer), ...draft.settings } }
  }
  if (ask.kind === 'objectives') {
    const objectives = parseObjectiveList(answer)
    return objectives.length >= MIN_OBJECTIVES ? { ...draft, objectives } : null
  }
  if (ask.kind === 'audience') {
    // A profile of the project, by its name; words of the researcher's own become a profile of the project when the activity is built.
    const selection = selectionFrom(answer)
    return selection ? { ...draft, audienceSelection: selection, audience: audienceTextFor(selection) } : { ...draft, audience: answer.replace(/^(?:for|it is for|it’s for|it's for|my (?:target )?audience is|(?:target )?audience(?: profile)?:?)\s+/i, '') }
  }
  if (ask.kind === 'scale') {
    const stated = scaleStated(answer) ?? (answer.match(/\b(\d{1,2})\b/) ? { max: Number(answer.match(/\b(\d{1,2})\b/)![1]) } : undefined)
    if (!stated || (stated.max !== 3 && stated.max !== 5)) return null
    return {
      ...draft,
      questions: draft.questions.map((q) => (needsScale(q) ? { ...q, scale: { max: stated.max, lowLabel: stated.lowLabel ?? defaultScale(q.text, stated.max).lowLabel, highLabel: stated.highLabel ?? defaultScale(q.text, stated.max).highLabel } } : q)),
    }
  }
  if (ask.kind === 'perspective') {
    const picked = ask.questions ?? []
    const yes = answer === ASK_AS_YOU || /^(?:yes|yeah|yep|sure|ok(?:ay)?|please|do it|go ahead|change (?:them|it)|ask (?:them|it) as|use (?:“|")?you)\b/i.test(answer)
    const keep = answer === KEEP_AS_THEY || /^(?:no|nope|keep|leave|don['’]?t|as (?:i )?wr[io]te)\b/i.test(answer)
    if (yes === keep) return null
    return { ...draft, questions: draft.questions.map((q, i) => (!picked.includes(i) ? q : yes ? { ...q, text: askedAsYou(q.text) } : { ...q, keepPerson: true })) }
  }
  const options = parseOptionList(answer)
  const at = ask.questions?.[0]
  if (options.length < 2 || at === undefined) return null
  return { ...draft, questions: draft.questions.map((q, i) => (i === at ? { ...q, options } : q)) }
}

/** The choice that rejects the learning objectives on offer: the AI then proposes different ones. */
export const NONE_OF_THE_ABOVE = 'None of the above'

/** The question that offers the drafted learning objectives, all ticked to start with (Tamy and Zolin, 2026-11-05): the researcher unticks what they don't need, asks for others, or types their own. One line (Tamy, 2026-11-05). */
/** What the learning objectives are for, said when the AI writes them (2026-11-13: researchers didn't know what they were or why they appeared). */
export const OBJECTIVES_WHY = 'I split your goal into topics so each question covers one of them and none overlap. Tell me if you’d change any.'

/** What the chat says once the researcher picked what they want to learn. */
/**
 * What the chat says once the researcher picked what they want to learn: how many things the study will cover and how many stay out, with no "Got it" (Tamy, 2026-11-13: say what the
 * answer adds, not that it arrived).
 */
/**
 * The line after the researcher picks what they want to find out: what their answer will do for the study, in plain words (Tamy, 2026-11-17: no "learning objectives" yet, say
 * "topics", never a number without its noun, and say how the answer shapes the questions and what the AI moderator does with it). No "Got it" opener.
 */
export function objectivesPicked(picked: number, offered: number): string {
  const topics = (n: number) => (n === 1 ? 'topic' : `${n} topics`)
  const these = (n: number) => (n === 1 ? 'this topic' : `these ${n} topics`)
  const out = offered - picked
  if (out > 0) return `I’ll build your questions around ${these(picked)} and leave out the other ${out === 1 ? 'one' : topics(out)}.`
  if (picked > offered) return `I’ll build your questions around ${these(picked)}, and the AI moderator will follow up on ${picked === 1 ? 'it' : 'each one'}.`
  return picked === 1
    ? 'This topic will shape your questions, and the AI moderator will dig into it in every interview.'
    : `These ${topics(picked)} will shape your questions, and the AI moderator will dig into each one in every interview.`
}

/** Asks for the learning objectives as the topics to cover, so it doesn't repeat the opening message's "What do you want to learn?" (Tamy, 2026-11-25; matches its "Objectives: the topics to cover"). */
export const OBJECTIVES_QUESTION = 'What topics do you want to cover?'

/** Which of the goal and the audience are still empty (the ones the AI would write). */
export const missingBrief = (draft: Draft): BriefField[] => [...(draft.goal.trim() ? [] : (['goal'] as const)), ...((draft.objectives?.length ?? 0) >= MIN_OBJECTIVES ? [] : (['objectives'] as const))]

/** What the AI reads to write the goal and the audience in Auto mode: the questions as the researcher listed them, with their options, and the goal when there is one. */
export function briefSource(draft: Draft, written: string): string {
  const listed = draft.questions.map((q, i) => [`${i + 1}. ${q.text}`, ...(q.options ?? []).map((o) => `   - ${o}`)].join('\n'))
  return [draft.goal ? `Research goal: ${draft.goal}` : '', draft.objectives?.length ? `Learning objectives:\n${draft.objectives.map((o, i) => `${i + 1}. ${o}`).join('\n')}` : '', listed.length ? `Questions:\n${listed.join('\n')}` : written].filter(Boolean).join('\n\n')
}

// ---------------------------------------------------------------------------------------------------------------------------------------------------------
// The reply

const OUTRO = 'Tell me if I got anything wrong, or what you’d change.'

/** The chat message for a draft: the next question when something is missing, otherwise the goal and audience to confirm. Same shape as the AI's. */
export function replyFor(draft: Draft, ask: Ask | null, note?: string): Proposal {
  const found = draft.questions.length
  return {
    ...draft,
    name: draft.name || 'New research study',
    intro: ask ? `${note ? `${note} ` : ''}${ask.intro}` : `${found ? `From your ${found === 1 ? 'question' : `${found} questions`}, I’ve drafted the research goal, the audience and the topics to find out about.` : 'I’ve drafted the research goal, the audience and the topics to find out about.'}${FEATURES.askObjectives ? '' : ` ${OBJECTIVES_WHY}`}`,
    outro: !ask && note ? `${note} ${OUTRO}` : OUTRO,
    clarifications: ask ? [ask.clarification] : [],
  }
}

// ---------------------------------------------------------------------------------------------------------------------------------------------------------
// Without AI: what a document says about itself, and fallbacks for when no model can answer

/** The goal, the audience and a name as the document itself states them ("Research goal: …", "Audience: …", "Title: …"), or, failing that, a goal-sounding paragraph and an audience phrase. Whatever it can't find is left empty (the chat then asks for it). */
/**
 * The research goal and audience a message or file states under an explicit label, word for word ("Research goal" on its own line with the paragraph under it, or "Audience: …" on one line),
 * so they are kept as written (Tamy, 2026-11-13: a detailed brief built as written came out with its goal and audience slightly reworded). Empty when there is no such label.
 */
/**
 * A brief's own labels ("Goal:", "Audience:", "Objectives:", "My questions:"…): where one starts, the field before it ends. A brief typed as one paragraph puts them all on one line
 * (Tamy, 2026-12-15: "Goal: … Audience: … Objectives: … My questions: 1. …" made the whole message the research goal).
 */
const BRIEF_LABEL = /(?:^|[\s.;])((?:research\s+)?goals?|purpose|(?:target\s+)?audience(?:\s+profile)?|respondents?|participants?|(?:learning\s+)?objectives?|topics?|(?:(?:my|the|our)\s+)?(?:draft\s+)?questions?|discussion\s+guide|background(?:\s+context)?|context|study\s+name|welcome(?:\s+message)?|goodbye(?:\s+message)?)\s*:/i

/** The text up to the next brief label on the same line, without a trailing list lead-in. */
const upToNextLabel = (value: string): string => {
  const at = value.slice(1).search(BRIEF_LABEL)
  return (at < 0 ? value : value.slice(0, at + 1)).trim()
}

export function statedBrief(text: string): { goal: string; audience: string } {
  const lines = text.split(/\r?\n/)
  const section = (label: RegExp) => {
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim()
      const inline = line.match(new RegExp(`^(?:${label.source})\\s*[:\\-–]\\s*(\\S.*)$`, 'i'))
      if (inline) return upToNextLabel(inline[1])
      // After another labelled field on the same line ("Goal: … Audience: …"): only after a sentence ends, and only with a colon.
      const later = line.match(new RegExp(`[.;]\\s+(?:${label.source})\\s*:\\s*(\\S.*)$`, 'i'))
      if (later && BRIEF_LABEL.test(line.slice(0, 40))) return upToNextLabel(later[1])
      if (!new RegExp(`^(?:${label.source})\\s*:?$`, 'i').test(line)) continue
      const body: string[] = []
      for (let j = i + 1; j < lines.length; j++) {
        const next = lines[j].trim()
        if (!next) {
          if (body.length) break
          continue
        }
        // The next heading ("Learning objectives") or a numbered list ends the section.
        if (body.length && (NUMBERED.test(next) || (!/[.!?]$/.test(next) && next.split(/\s+/).length <= 4))) break
        body.push(next)
      }
      return body.join(' ')
    }
    return ''
  }
  return { goal: section(/(?:research\s+)?goal/), audience: section(/(?:target\s+)?audience(?:\s+profile)?/) }
}

export function readDocumentBrief(text: string, fileName = ''): { goal: string; audience: string; name: string } {
  const labelled = (label: string) => text.match(new RegExp(`^\\s*(?:${label})\\s*[:\\-–]\\s*(\\S.*)$`, 'im'))?.[1].trim().replace(/[.;]+$/, '') ?? ''
  const lines = text.split(/\n+/).map((l) => l.trim()).filter(Boolean)
  const prose = lines.filter((l) => !NUMBERED.test(l) && !OPTION_MARK.test(l) && !endsWithQuestionMark(l))
  const goal = labelled('(?:research\\s+)?(?:goals?|objectives?|aims?|purpose)') || prose.find((l) => l.split(/\s+/).length >= 6 && looksLikeGoal(l)) || ''
  const audience = labelled('(?:target\\s+)?(?:audience(?:\\s+profile)?|respondents|participants|sample|who)') || extractAudience(text)
  const named = labelled('(?:title|study|project|activity(?:\\s+name)?|name)')
  const heading = prose[0] && prose[0].split(/\s+/).length <= 8 && !/[:.]$/.test(prose[0]) && !looksLikeGoal(prose[0]) ? prose[0] : ''
  const fromFile = fileName.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim()
  const name = named || heading || (goal ? nameFromGoal(goal) : '') || (fromFile ? `${fromFile.charAt(0).toUpperCase()}${fromFile.slice(1)}` : '')
  return { goal, audience, name }
}

/** Answer options for a choice question that came with none, when no model can propose them: the standard list if there is one, otherwise numbered placeholders to edit. */
export function placeholderOptions(text: string): string[] {
  return standardOptions(text) ?? ['Option 1', 'Option 2', 'Option 3']
}

/** A request for changes to the goal, the audience or the name, read by rules ("change the audience to US adults"); null for anything else. */
export function applyOfflineChange(draft: Draft, request: string): Draft | null {
  const m = request.trim().replace(/[.!]+$/, '').match(/^(?:please\s+)?(?:change|set|update|rewrite|make|replace)\s+(?:the\s+)?(research goal|goal|target audience|audience profile|audience|learning objectives?|activity name|name)\s*(?:to|as|:|should be|is)\s+(.+)$/i) ?? request.trim().replace(/[.!]+$/, '').match(/^(?:the\s+)?(research goal|goal|target audience|audience profile|audience|learning objectives?|activity name|name)\s*(?:is|:|should be)\s+(.+)$/i)
  if (!m) return null
  const value = m[2].trim().replace(/^["“'‘]+|["”'’]+$/g, '')
  if (!value) return null
  if (/objective/i.test(m[1])) {
    const objectives = parseObjectiveList(value)
    return objectives.length >= MIN_OBJECTIVES ? { ...draft, objectives } : null
  }
  if (/audience/i.test(m[1])) {
    // A profile of the project, by its name (or all of them); otherwise the words become a profile of the project when the activity is built.
    const selection = selectionFrom(value)
    return selection ? { ...draft, audienceSelection: selection, audience: audienceTextFor(selection) } : { ...draft, audienceSelection: undefined, audience: value }
  }
  return { ...draft, [/goal/i.test(m[1]) ? 'goal' : 'name']: value }
}
