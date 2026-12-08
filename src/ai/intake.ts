import { backgroundFromDetails, withBackground } from '../background'
import { OTHER_SPECIFY, withoutOtherSpecify } from '../quality/rules/errors'
import { contextFor, labelFrom } from '../intake/templates'
import { defaultScale } from '../intake/system'
import { render } from '../../server/template'
import { readInferredList } from '../intake/written'
import { settingsSteps } from '../intake/steps'
import { FEATURES } from '../features'
import { goodbyeMessage, welcomeMessage, withGoodbyeLinks } from '../messages'
import type { Content, Part } from '@google/genai'
import { askJson } from './askJson'
import { attachedFileSections, attachedLabel, type AttachedFile } from './attachedFile'
import { blankQuestion, newId } from '../data/seed'
import { addInferredProfile, audienceTextFor, cohortsOf } from '../projectAudiences'
import { DEFAULT_OPTIONS, LANGUAGES, PROJECT_MARKET, otherLanguage } from '../options'
import { seedActivityFor } from '../data/seed'
import { METHODS, hasFollowUps } from '../methods'
import { allResearchTypes, applyMethodSettings, detectResearchType, fitsMode, isResearchTypeId, researchTypeInfo, type ResearchTypeId } from '../researchTypes'
import { DEFAULT_FOLLOW_UPS, MAX_FOLLOW_UPS, MAX_OBJECTIVE_LENGTH, MAX_OBJECTIVES, MIN_OBJECTIVES, MIN_OBJECTIVE_LENGTH, OBJECTIVE_COUNT_RULE, QUESTION_KIND_LABELS, fitName, MAX_CHOICES, NAME_LENGTH, type Activity, type BriefField, type InferredField, type ActivityOptions, type Question, type QuestionField, type QuestionKind, type ResearchMethod, type StudyDetails } from '../types'

/**
 * How the AI treats the researcher's wording. "as-written" builds the questions exactly as given and never critiques them;
 * "review" lets the AI review them and suggest better wording and missing questions, applied only when the researcher says so.
 */
export type IntakeMode = 'as-written' | 'review'

/** A file the researcher attached: its name, and what the AI can read of it. */
export interface IntakeFile {
  name: string
  type: string
  /** Plain-text content (text files). */
  text?: string
  /** Base64 content the model reads directly (small PDFs). */
  inline?: { mimeType: string; data: string }
}

export interface ProposedQuestion {
  text: string
  kind: QuestionKind
  options?: string[]
  /** Short internal label. */
  label?: string
  /** Briefing for the AI moderator: what to listen for and probe. */
  context?: string
  followUps?: number
  /** Rating questions: points on the scale and the labels at its ends, when the researcher gave them. */
  scale?: { max: number; lowLabel?: string; highLabel?: string }
  /** The learning objective this question serves, as its 1-based position in the proposal's objectives. */
  objective?: number
  /** Which of label, kind, followUps and context the researcher gave directly (everything else was inferred by the AI). */
  stated?: QuestionField[]
  /** The document labelled it a grid ("[Matrix]"), which a study can't have: said in the chat when it is imported. */
  grid?: boolean
  /** The intake assistant wrote the wording (the researcher asked for questions, or agreed to ones it suggested): the text is tagged Inferred in the built study. */
  byAssistant?: boolean
  /** Built as written, the question talks about respondents as "they" and the researcher chose to keep it so: the chat does not offer "you" for it again. */
  keepPerson?: boolean
  /** Improve it reworded this question in the setup: the researcher's original wording (the plan tags it Inferred). */
  improvedFrom?: string
  /** Screen recording only: the link respondents open (Zolin's item 4, 2026-11-16). */
  url?: string
}

/** An activity option the AI proposes, and whether the researcher asked for it directly. */
export interface ProposedSetting<T> {
  value: T
  stated: boolean
}

export type ProposedSettings = Partial<{ [K in 'language' | 'translateTo' | 'recordVideo' | 'randomizeOrder' | 'oneAtATime']: ProposedSetting<ActivityOptions[K]> }>

/** Something the AI needs from the researcher before it can confirm its understanding: a high-level detail about how questions are asked and answered. */
export interface Clarification {
  question: string
  /** Likely answers, offered as rows to pick from (for example "5 points" with "1 = Poor, 5 = Excellent"). */
  choices?: { label: string; description?: string }[]
  /** The choices are checkboxes: the researcher may pick more than one (learning objectives). */
  multiple?: boolean
  /** A pick question that settles the research goal (its focus or the decision it serves): the Study Plan waits for it the first time (Tamy, 2026-12-08: "just about the goal"). */
  about?: 'focus' | 'purpose'
}

/** What the AI understood from the researcher: the goal, the learning objectives and any questions they brought, with the audience the researcher chose. */
export interface Proposal {
  name: string
  goal: string
  /** The audience as text, from the profile the researcher chose (the AI never writes it); empty until they choose. */
  audience: string
  /** The researcher's choice from the project's audience profiles: 'all', or one profile's id. */
  audienceSelection?: string
  /** What the study sets out to learn (one or several, in the order the interview covers them); empty or unset when none were given or inferred. */
  objectives?: string[]
  /** The objectives were picked from the ones the AI drafted (`Draft.objectivesPicked`). */
  objectivesPicked?: boolean
  questions: ProposedQuestion[]
  /** Options the AI proposes from what it read. */
  settings: ProposedSettings
  /** What the AI says around the goal and audience cards. */
  intro: string
  outro: string
  /** Missing details about the questions' format. While any remain, the AI asks them before it confirms the goal and audience. */
  clarifications: Clarification[]
  /** The goal or the audience was written by the AI (from a document, or its own reading) rather than by the researcher: the chat asks to confirm them before the method. */
  inferredBrief?: boolean
  /** Which of the goal and the audience the AI wrote (all of them when it isn't known). */
  inferredFields?: BriefField[]
  /** The audience profile was written by the AI (from the context, or the questions): it carries the Inferred tag in the chat. In the built study it is a profile of the project, never tagged. */
  inferredAudience?: boolean
  /** The fields the model said it worked out itself (its `inferred` list), when it gave one: read from the reply of new-activity-intake, the way document-read's is. */
  modelInferred?: BriefField[]
  /** The researcher said, with the questions they brought, to build them exactly as written: nothing is reviewed or suggested (`as_written` in the reply of new-activity-intake). */
  asWritten?: boolean
  /** The questions were drafted by the AI from the research method once it was settled (`questions-from-type`, reviewed), and put in the plan so the chat can change them (Tamy, 2026-11-12). */
  draftedFromMethod?: boolean
  /** Improve it already improved the researcher's questions for the Study Plan (Tamy, 2026-11-13): Build study builds what the plan shows. */
  improvedInPlan?: boolean
  /** What the researcher chose when a guardrail stopped the intake (an unsupported country or language), remembered so it is never asked twice. */
  guardrails?: import('../intake/guardrails').GuardMemory
  /** The AI was already asked to write the goal and the audience (it answered, or no model could): the rules carry on and ask for what is missing, without trying it again on every message. */
  aiBriefTried?: boolean
  /** What the AI drafted for the learning objectives (and the objective each question served) while the researcher is asked to pick them (Keep as is): offered as choices; the researcher's pick replaces them. */
  suggested?: { objectives?: string[]; links?: (number | null)[] }
  /** The welcome (introduction) and goodbye messages the researcher wrote themselves, kept as written. When unset the activity gets the best-practice template for its research type. */
  welcome?: string
  goodbye?: string
  /** The kind of study this reads as (a research type id, or 'unknown' when none fits), named by the AI. Rules fill it in when the AI did not. */
  researchType?: ResearchTypeId
  /** The text and the document are written in more than one language, so the default language is not decided: the chat asks for it. */
  languageConflict?: boolean  /** The intake assistant is still filling the plan (`planGaps`): the chat does not go on to the research method yet. */
  incomplete?: boolean
  /** How many questions the intake assistant asked while the plan was not ready (at most three). */
  agentAsked?: number
  /** The intake assistant already asked what decision the findings serve, so it is never made to ask again (`PURPOSE_MISSING`, Tamy, 2026-11-30). */
  agentAskedPurpose?: boolean
  /**
   * Whether the researcher's first message (or file) said what they want to learn, as decided on that first turn (Tamy, 2026-11-17): picking one of the assistant's focus choices later
   * does not count, so "What do you want to learn with this study?" is still asked when the first input did not say it clearly.
   */
  learningStatedAtStart?: boolean
  /** The intake assistant's reading of the latest typed message: true when it brought content to build from (questions, a guide), false when it only talked about what to learn or to the assistant; absent when it did not say (the rules decide). */
  broughtContent?: boolean
  /** The researcher asked the chat to stop asking questions and fill in the rest itself (`skipsQuestions`): no clarifying question, nor "What do you want to learn", is asked again. */
  skipQuestions?: boolean
  /** The chat already said the questions don't fit the length the researcher asked for (`lengthPushback`): it is not said again. */
  lengthAsked?: boolean
  /** Links, material wording, stimuli, task length and device the setup assistant wrote (`StudyDetails`): shown in the Study Plan, kept on the built study. */
  details?: StudyDetails
}

const KINDS = Object.keys(QUESTION_KIND_LABELS) as QuestionKind[]

const SYSTEM = `You help market researchers set up an AI-moderated research study. The researcher describes what they want to learn, pastes a list of questions, or attaches a file.
From everything they give you, work out:
- a short name for the study (3 to 5 words, at most 50 characters),
- "researchType": the kind of study this is, one of: {{TYPES}}. Use "unknown" when none clearly fits; never force a type,
- "welcome" and "goodbye": ONLY when the researcher wrote a welcome or introduction message, or a goodbye or thank-you message, themselves (typed or in the file): copy it verbatim. Otherwise "". Never write one yourself,
- the research goal: one or two sentences saying what they are trying to learn and why it matters,
- the audience profile: who should answer (country, behaviour, tenure, demographics) in one or two sentences, inferred from what they said; if nothing is said, propose a sensible audience and write it as a plain description, with no label or note that it is an assumption. The project's market is ${PROJECT_MARKET}: when the researcher names no country, write the audience for that market (for example "US adults who …"); never replace a country they named,
- "objectives": the learning objectives of the study: ${OBJECTIVE_COUNT_RULE}, each one sentence of ${MIN_OBJECTIVE_LENGTH} to ${MAX_OBJECTIVE_LENGTH} characters that starts with a verb (Understand, Identify, Compare …) and says what to learn, in the order the interview covers them. They are the parts of the one research goal. An objective is a topic that one or several questions serve, not a restatement of one question: group related questions under one objective, and expect two to four for most studies. When the researcher listed learning objectives (a section with that name), copy them; otherwise infer them from the goal and the questions. Empty only when there is nothing to infer them from,
- the questions they brought: copy each one verbatim, in order. If they did not bring any questions, return an empty list; never invent questions here. For each question give:
  - "objective": the number of the learning objective the question serves (its position in "objectives"), or null when it fits none,
  - "kind": the closest type from: {{KINDS}},
  - "options": the answer options for choice and ranking kinds, exactly as the researcher listed them: never invent options (empty if none were listed, and for other kinds),
  - "label": a short internal label (2 to 4 words),
  - "context": ALWAYS provide this: a briefing for the AI moderator that states a narrow, specific goal for this question's own focus (what a good answer covers, tied to the research goal), so follow-ups stay on it and do not drift into topics that other questions cover, and so tells the moderator to probe with follow-up questions when the answer lacks it. For example "Listen for the main reason and a concrete example; if the answer is vague or lacks either, probe for it." Never a fixed list of questions or a script,
  - "followUps": how many follow-up questions the AI moderator may ask (0 to ${MAX_FOLLOW_UPS}): 2 or 3 for open questions, 0 or 1 for choice and rating questions,
  - "stated": the list of those fields (from "kind", "label", "followUps", "context") that the researcher gave DIRECTLY in their message or file (for example they wrote a moderator note, named the type, or asked for a number of follow-ups). Leave out anything you worked out yourself. Most questions will have an empty list.
- "settings": options you can justify from what they wrote, each as {"value": ..., "stated": boolean}, where stated is true only if they asked for it directly (for example "in Spanish") and false if you inferred it. Only include options you have a reason for. Allowed: "language" (one of ${LANGUAGES.map((l) => l.value).join(', ')}: the language the study is written in), "translateTo" (one of those codes, or "none"), "recordVideo" (boolean), "randomizeOrder" (boolean), "oneAtATime" (boolean).
- "clarifications": ONLY when the researcher brought questions (typed, pasted, or inside an attached file): go through EVERY question and check the high-level details about how it is asked and answered, which do not depend on the data collection mode: (a) the question type is clearly defined (open-ended text, single choice, multiple choice, ranking, rating, upload); (b) every choice, multiple-choice and ranking question lists its answer options, and says whether respondents pick one or several; (c) every rating question says how many points the scale has (only 3 or 5 are supported) and what its ends mean. Do not guess these: when the wording or file does not state a detail, ask. Do NOT ask when it is stated or beyond reasonable doubt (an explicit scale like "1-7", a list of options, "select all that apply", an obvious open question like "Why did you...?" or "Describe..."). Group questions that share the same gap into one item (for example "Questions 2, 4 and 5 ask for a rating: how many points should the scale have, and what do its ends mean?"). Ask for ONE missing input at a time: return at most ONE item, the most important gap, short and answerable in a few words; the researcher's answer comes back to you and you then ask about the next gap, if any. Give the item 2 to 4 "choices", each {"label": a short answer, "description": its detail}; for a rating scale, label is the number of points and description spells out the ends, for example {"label": "5 points", "description": "1 = Poor, 5 = Excellent"}, {"label": "5 points", "description": "1 = Very dissatisfied, 5 = Very satisfied"}, {"label": "3 points", "description": "1 = Very difficult, 3 = Very easy"}, using ends that fit the question's wording. Never ask about follow-ups, moderator briefings, timing, randomization, language, video, the goal or the audience. Never ask when they brought no questions. If the researcher already answered in their latest message, apply the answer (set "kind", "options" and "scale" on the questions) and drop that item; if they say to decide for them, decide (fill in the scale or options yourself) and drop it. Return an empty list when nothing is missing.
- for "rating" questions, "scale": {"max": number of points (2 to 11), "lowLabel": string, "highLabel": string} only for details the researcher gave or answered; leave it out otherwise.
- The attached file is as important as the typed message. When the message is short or generic (for example "create a study from this", "here is my file"), still read the whole attached file: take the goal, audience, questions and settings from it. When a file is attached but its content can't be read, and the message does not itself contain the questions, make "clarifications" a single item asking the researcher to paste the questions (or the key content) here, and do not invent a goal from the file name.
Also write "intro": one sentence introducing your understanding (for example "From your questions, here's the bigger picture I think you're after:"; when "clarifications" is not empty, instead say you read their questions and need a few details about how they are answered before you can confirm the bigger picture), and "outro": one sentence inviting corrections (for example "Let me know if I understood correctly, or ask me to make adjustments.").
If you are given a previous understanding, update it according to the researcher's latest message and return the complete updated result; keep the questions and settings unless they ask to change them.
Reply with JSON only: {"name": string, "researchType": string, "welcome": string, "goodbye": string, "goal": string, "audience": string, "objectives": string[], "intro": string, "outro": string, "settings": {...}, "questions": [{"text": string, "kind": string, "options": string[], "label": string, "context": string, "followUps": number, "objective": number | null, "scale": {"max": number, "lowLabel": string, "highLabel": string}, "stated": string[]}], "clarifications": [{"question": string, "choices": [{"label": string, "description": string}]}]}`

/** Appended when the researcher chose "Review and improve": the AI fills in what is missing instead of asking. */
const REVIEW_RULES = `
The researcher chose "Review and improve": you may infer what is missing. Do NOT ask about question types, answer options or scale points: decide them yourself from the wording and the research goal. Set "kind" for every question; for every choice or ranking question without listed options, propose 3 to 6 sensible options (keep any the researcher listed); for every rating question without a scale, set "scale" with a fitting number of points (usually 5) and end labels. "clarifications" must be an empty list, with one exception: when an attached file can't be read and the message does not contain the questions, ask for them as described above.`

const asKind = (value: unknown): QuestionKind => (KINDS.includes(value as QuestionKind) ? (value as QuestionKind) : 'open-end')

const WAY_OUT = /\b(?:other|none|n\/a|not sure|don[’']t know|do not know|prefer not|neither|not applicable|no preference)\b/i
/** A multiple-choice list with "None of these" at the end when it has no way out (Auto mode only; the list stays when it is full). */
const withWayOut = (options: string[], kind: QuestionKind, mode: IntakeMode): string[] => {
  // "Other, please specify" is not supported: Improve it puts "None of the above" in its place (the AI never writes it; as written keeps it, and ERR-9 blocks launch).
  const listed = mode === 'review' ? withoutOtherSpecify(options) : options
  const filled = listed.filter((o) => o.trim())
  return mode === 'review' && kind === 'select-multiple' && filled.length >= 2 && filled.length < MAX_CHOICES && !filled.some((o) => WAY_OUT.test(o) && !OTHER_SPECIFY.test(o)) ? [...filled, 'None of these'] : listed
}

const FIELDS: QuestionField[] = ['label', 'kind', 'followUps', 'aiContext']

function normalizeSettings(raw: unknown): ProposedSettings {
  const out: ProposedSettings = {}
  if (typeof raw !== 'object' || raw === null) return out
  const r = raw as Record<string, { value?: unknown; stated?: unknown } | undefined>
  const lang = (v: unknown) => LANGUAGES.some((l) => l.value === v)
  const take = <K extends keyof ProposedSettings>(key: K, valid: (v: unknown) => boolean) => {
    const entry = r[key]
    if (entry && valid(entry.value)) (out as Record<string, unknown>)[key] = { value: entry.value, stated: entry.stated === true }
  }
  take('language', lang)
  take('translateTo', (v) => v === 'none' || lang(v))
  take('recordVideo', (v) => typeof v === 'boolean')
  take('randomizeOrder', (v) => typeof v === 'boolean')
  take('oneAtATime', (v) => typeof v === 'boolean')
  return out
}

const CHOICE_KINDS: QuestionKind[] = ['select-one', 'select-multiple', 'ranking']

/** Everything the researcher has given the AI so far (messages, and the text of attached files), to check the AI's answers against. */
export interface IntakeSource {
  text: string
  /** False when a file's content reaches the AI in a form this app can't read (a PDF, or a file it couldn't open): nothing can be checked against it. */
  verifiable: boolean
}

const squash = (v: string) => v.toLowerCase().replace(/\s+/g, ' ').trim()

/** Does the researcher's own text state a scale of this many points (5-point, 1-5, 1 to 5, 0-10, 1 = …, 5 = …)? */
function statesScale(text: string, max: number): boolean {
  const ends = `(?:${max}|${max - 1})`
  return new RegExp(`\\b${max}\\s*-?\\s*(?:point|pt|star|scale)|\\b[01]\\s*(?:-|–|—|to|=)\\s*${ends}\\b|\\b${ends}\\s*=`, 'i').test(text)
}

/**
 * "Program as written" never infers: a scale or answer options the AI filled in that the researcher never wrote are taken back out,
 * so the format check asks about them instead of building the activity on the AI's guess.
 */
export function dropInferred(questions: ProposedQuestion[], source: IntakeSource): ProposedQuestion[] {
  const text = squash(source.text)
  return questions.map((q) => {
    const stated = q.options?.filter((o) => text.includes(squash(o))) ?? []
    return {
      ...q,
      options: stated.length >= 2 ? stated : [],
      scale: q.scale && statesScale(source.text, q.scale.max) ? q.scale : undefined,
    }
  })
}

/** What the AI must still ask about the questions' format, whatever the model said: ratings without a scale, choices without options. */
export function missingFormatClarifications(questions: ProposedQuestion[]): Clarification[] {
  const numbers = (pick: (q: ProposedQuestion) => boolean) => questions.flatMap((q, i) => (pick(q) ? [i + 1] : []))
  const list = (ns: number[]) => (ns.length === 1 ? `Question ${ns[0]}` : `Questions ${ns.slice(0, -1).join(', ')} and ${ns[ns.length - 1]}`)
  const out: Clarification[] = []
  // One missing input at a time: the researcher's answer brings the next one.
  const noScale = numbers((q) => q.kind === 'rating' && !q.scale)
  if (noScale.length) out.push({ question: `${list(noScale)} ${noScale.length === 1 ? 'is a rating question' : 'are rating questions'}: how many points should the scale have, and what do its ends mean?`, choices: [{ label: '3 points', description: '1 = Low, 3 = High' }, { label: '5 points', description: '1 = Poor, 5 = Excellent' }] })
  const noOptions = numbers((q) => CHOICE_KINDS.includes(q.kind) && (q.options?.filter((o) => o.trim()).length ?? 0) < 2)
  if (noOptions.length) out.push({ question: `${list(noOptions)} ${noOptions.length === 1 ? 'asks' : 'ask'} respondents to choose or rank, but I can’t find the answer options. What are they?` })
  return out.slice(0, 1)
}

function asChoices(raw: unknown): Clarification['choices'] {
  if (!Array.isArray(raw)) return undefined
  const choices = raw.flatMap((c): { label: string; description?: string }[] => {
    if (typeof c === 'string') return c.trim() ? [{ label: c.trim() }] : []
    const { label, description } = (c ?? {}) as { label?: unknown; description?: unknown }
    if (typeof label !== 'string' || !label.trim()) return []
    return [{ label: label.trim(), ...(typeof description === 'string' && description.trim() ? { description: description.trim() } : {}) }]
  })
  return choices.length ? choices : undefined
}

/**
 * The learning objectives the model gave: sentences within the length limits, no repeats, at most MAX_OBJECTIVES. The model numbers its questions' objectives by its own list, so
 * `renumber` turns one of its numbers into the position in the cleaned list (null when that objective was left out).
 */
export function readObjectives(raw: unknown): { objectives: string[]; renumber: (n: unknown) => number | null } {
  const objectives: string[] = []
  const positions = new Map<number, number>()
  ;(Array.isArray(raw) ? raw : []).forEach((o, i) => {
    if (typeof o !== 'string') return
    const text = o.trim().replace(/^\s*(?:\d+[.)]|[-*•])\s+/, '')
    if (text.length < MIN_OBJECTIVE_LENGTH || text.length > MAX_OBJECTIVE_LENGTH) return
    let at = objectives.indexOf(text)
    if (at < 0) {
      if (objectives.length >= MAX_OBJECTIVES) return
      objectives.push(text)
      at = objectives.length - 1
    }
    positions.set(i + 1, at + 1)
  })
  return { objectives, renumber: (n) => (typeof n === 'number' && positions.has(Math.round(n)) ? positions.get(Math.round(n))! : null) }
}

export const cleanObjectives = (raw: unknown): string[] => readObjectives(raw).objectives

/**
 * The audience the AI wrote, without any note that it is an assumption ("Assumption: …", "the US market is assumed"): it is shown as plainly as the researcher's own words, with the Inferred tag
 * saying who wrote it. Sentences are dropped, not reworded; the text is left as it was when nothing else would remain.
 */
export const plainAudience = (text: string): string => {
  const sentences = text.split(/(?<=[.!?])\s+/)
  const kept = sentences.filter((s) => !/\bassum(?:e|es|ed|ing|ption|ptions)\b/i.test(s))
  const out = kept.join(' ').trim()
  return out || text.replace(/^\s*assumptions?\s*[:\-–]\s*/i, '').trim()
}

function normalize(raw: Partial<Proposal> & { questions?: Partial<ProposedQuestion>[]; as_written?: unknown; inferred?: unknown }, fallback: Proposal, mode: IntakeMode, source?: IntakeSource): Proposal {
  const str = (v: unknown, d: string) => (typeof v === 'string' && v.trim() ? v.trim() : d)
  const read = readObjectives(raw.objectives)
  const objectives = read.objectives.length ? read.objectives : fallback.objectives ?? []
  // The model's numbers are for its own list; when its list was not used (the fallback's is), a number counts only if that list has it.
  const renumber = read.objectives.length ? read.renumber : (n: unknown) => (typeof n === 'number' && Math.round(n) >= 1 && Math.round(n) <= objectives.length ? Math.round(n) : null)
  const own = (v: unknown) => (typeof v === 'string' && v.trim() && (!source?.verifiable || squash(source.text).includes(squash(v))) ? v.trim() : undefined)
  const asked: Clarification[] = Array.isArray(raw.clarifications)
    ? raw.clarifications
        .filter((c) => typeof c?.question === 'string' && c.question.trim())
        .slice(0, 1)
        .map((c) => ({ question: c.question.trim(), choices: asChoices(c.choices) }))
    : []
  const proposal: Proposal = {
    name: fitName(str(raw.name, fallback.name)) || fallback.name,
    goal: str(raw.goal, fallback.goal),
    // What the researcher chose from the project's profiles stays; otherwise the audience is what they said or the AI read (it joins the project's profiles when the activity is built).
    audience: fallback.audienceSelection ? fallback.audience : plainAudience(str(raw.audience, fallback.audience)),
    audienceSelection: fallback.audienceSelection,
    objectives,
    researchType: isResearchTypeId(raw.researchType) ? raw.researchType : fallback.researchType,
    ...(raw.as_written === true || fallback.asWritten ? { asWritten: true } : {}),
    ...(readInferredList(raw.inferred) ? { modelInferred: readInferredList(raw.inferred) } : {}),
    // A message is the researcher's own only when their words really contain it: the AI never writes one here.
    welcome: own(raw.welcome) ?? fallback.welcome,
    goodbye: own(raw.goodbye) ?? fallback.goodbye,
    settings: normalizeSettings(raw.settings),
    intro: str(raw.intro, fallback.intro),
    outro: str(raw.outro, fallback.outro),
    clarifications: asked,
    questions: Array.isArray(raw.questions)
      ? raw.questions
          .filter((q) => typeof q?.text === 'string' && q.text.trim())
          .map((q) => ({
            text: q.text!.trim(),
            kind: asKind(q.kind),
            options: Array.isArray(q.options) ? q.options.filter((o) => typeof o === 'string') : undefined,
            label: typeof q.label === 'string' ? q.label.trim() : undefined,
            context: typeof q.context === 'string' ? q.context.trim() : undefined,
            followUps: typeof q.followUps === 'number' ? Math.max(0, Math.min(MAX_FOLLOW_UPS, Math.round(q.followUps))) : undefined,
            objective: renumber(q.objective) ?? undefined,
            scale: q.scale && typeof q.scale.max === 'number' ? { max: Math.max(2, Math.min(11, Math.round(q.scale.max))), lowLabel: str(q.scale.lowLabel, ''), highLabel: str(q.scale.highLabel, '') } : undefined,
            // The model names the field "context"; the question stores it as aiContext.
            stated: Array.isArray(q.stated) ? (q.stated as string[]).map((f) => (f === 'context' ? 'aiContext' : f)).filter((f): f is QuestionField => FIELDS.includes(f as QuestionField)) : [],
          }))
      : fallback.questions,
  }
  if (mode === 'as-written' && source?.verifiable) proposal.questions = dropInferred(proposal.questions, source)
  // "Program as written" never infers: the format check does not rest on the model alone, so a rating without a scale or a choice without options is always asked about.
  // "Review and improve" infers them instead and goes on to the goal and audience.
  if (mode === 'review') proposal.clarifications = proposal.clarifications.filter((c) => /can.?t be read|couldn.?t read|paste/i.test(c.question))
  else if (!asked.length) {
    proposal.clarifications = missingFormatClarifications(proposal.questions)
    if (proposal.clarifications.length) proposal.intro = 'Before I go on, I need one detail about how a question is answered.'
  }
  // Say how many questions were found, so the researcher can see they were all picked up.
  const found = proposal.questions.length
  if (found && !proposal.clarifications.length) proposal.intro = `From your ${found === 1 ? 'question' : `${found} questions`}, I drafted the research goal, the audience and the topics to cover. They’re in the Study Plan on the right.`
  return proposal
}

const EMPTY: Proposal = { name: 'New research study', goal: '', audience: '', objectives: [], questions: [], settings: {}, intro: '', outro: '', clarifications: [] }

/** Why the AI could not answer, in words for the researcher. */
export function intakeErrorMessage(err: unknown): string {
  // The daily limit is not named to the researcher (Tamy, 2026-11-30): it reads as busy.
  switch (err instanceof Error ? err.message : '') {
    case 'rate_limited':
      return 'The AI is getting too many requests right now.'
    case 'daily_limit':
    case 'busy':
      return 'The AI is busy right now.'
    case 'not_configured':
      return 'The AI isn’t set up yet: no API key is configured.'
    case 'key_rejected':
    case 'model_unavailable':
      return 'The AI couldn’t take that request.'
    default:
      return 'The AI didn’t answer.'
  }
}

/**
 * Sent with the researcher's message when only the questions are wanted (the first read of a document: quick, so the chat can confirm them before the goal is drafted). It is part of the
 * message, not of the saved prompt, so it holds whatever the prompt in Braintrust says.
 */
const QUESTIONS_ONLY = `For this reply read only what the researcher gave: the questions with their kinds, options and scales, the welcome and goodbye messages they wrote, the settings, and any clarification. Give "goal", "audience" and "objectives" ONLY when the message or file states them in its own words (copy them); otherwise leave them "" and []. Do not infer or write them: they are drafted in a separate step. Leave "researchType" as "unknown" and every question's "objective" as null.`

/** Asks the AI to turn the researcher's latest message (and file) into a proposal. Throws when the AI can't answer: nothing is made up in its place. */
export async function proposeActivity(message: string, file: IntakeFile | null, previous: Proposal | null, mode: IntakeMode = 'as-written', source?: IntakeSource, questionsOnly = false): Promise<Proposal> {
  const base = previous ?? EMPTY
  const parts: Part[] = []
  if (previous) parts.push({ text: `Previous understanding:\n${JSON.stringify(previous)}\n\nThe researcher's latest message:` })
  parts.push({ text: message || '(no text, only a file)' })
  if (file?.text) parts.push({ text: `\n\n${attachedLabel(file.name)}:\n${file.text.slice(0, 30000)}` })
  else if (file?.inline) parts.push({ inlineData: file.inline }, { text: `\n\n(The attached file is "${file.name}".)` })
  else if (file) parts.push({ text: `\n\n(A file named "${file.name}" is attached, but its content can't be read.)` })
  if (questionsOnly) parts.unshift({ text: QUESTIONS_ONLY })
  // The question types an AI Interview can run (the prototype's mode: the method is chosen after this reply): ranking and upload questions are not supported, so they are not offered.
  const vars = { types: typeList(), review: mode === 'review', kinds: METHODS['ai-interview'].kinds.join(', ') }
  const raw = await askJson<Partial<Proposal>>(render(INTAKE_TEMPLATE, vars), [{ role: 'user', parts }] as Content[], true, 'light', { slug: 'new-activity-intake', vars })
  return normalize(raw, base, mode, source)
}

/** What the AI moderator is told when neither the researcher nor the AI wrote anything for a question. */
/** What the AI moderator is told when nothing better exists: what to listen for, and to probe when the answer lacks it. */
export const defaultContext = () => 'Listen for the main reason and a concrete example; if the answer is vague or lacks either, probe for it.'

const DEFAULT_PROBES: Partial<Record<QuestionKind, number>> = { 'open-end': DEFAULT_FOLLOW_UPS, 'screen-recording': DEFAULT_FOLLOW_UPS }

/** The research method the AI named, else the one rules read from the brief's words; undefined when neither is sure. */
export const researchTypeOf = (proposal: Pick<Proposal, 'name' | 'goal' | 'questions' | 'researchType'>): ResearchTypeId | undefined =>
  proposal.researchType ?? detectResearchType([proposal.name, proposal.goal, ...proposal.questions.map((q) => q.text)].join(' '))

/** The research types the AI may name, with what each is (a type the researcher defined comes with their own description). Read when asked, so a new type is in it. */
export const typeList = (method?: ResearchMethod) => allResearchTypes(method).map((t) => `${t.id} (${t.label}${t.description ? `: ${t.description}` : ''})`).join(', ')
export const typeSystemFor = (list: string) => `You say what kind of study a market researcher is setting up. Choose exactly one of: ${list}. Use "unknown" when none clearly fits; never force a type. Reply with JSON only: {"researchType": string}.`


const typeSystem = (method?: ResearchMethod) => typeSystemFor(typeList(method))
export const rankSystemFor = (list: string) => `You order research methods by how relevant they are to a study a market researcher is setting up, most relevant first, judging from what they said so far (the goal, the audience, the questions). The types: ${list}. Include the types that fit this study, at most five, and never include "unknown". The list is never empty: when none of them clearly fits, put the closest one first, so the researcher always has a recommendation (a study of how visitors find their way around a museum is not a usability test, a packaging test or an ad test, but Consumer Empathy is close). When none fits well, also propose a new type that does, as a short name (2 to 4 words, for example "Museum wayfinding interviews") and a one-sentence description of what respondents do and what is learned. Set "strongFit" to true only when the first type is plainly what this study is (a study of why subscribers cancelled is a Churn / Exit Interview), not merely the closest of the list. Always say in "reason" why the first type fits (when none clearly fits, that it is the closest and why): one sentence to the researcher, from what they said ("You want to know why people stopped coming to the gym and what might bring them back"). Reply with JSON only: {"order": string[], "strongFit": boolean, "reason": string, "suggestion": {"label": string, "description": string} | null} with the type ids.`


/**
 * The research types ordered by how relevant they are to what the researcher has said so far, most relevant first (the choice step lists them in that order). One small call; when no model can
 * answer, `rankResearchTypes` (rules) orders them. A type the reply leaves out is added by the list after, in the table's order.
 */
export async function rankResearchTypesWithAI(brief: string, method?: ResearchMethod): Promise<{ order: ResearchTypeId[]; assign?: ResearchTypeId; reason?: string }> {
  const raw = await askJson<{ order?: unknown; strongFit?: unknown; reason?: unknown }>(
    rankSystemFor(typeList(method)),
    [{ role: 'user', parts: [{ text: brief.slice(0, 20000) }] }] as Content[],
    true, 'light', { slug: 'research-type-ranking', vars: { types: typeList(method) } },
  )
  // Only the templates the AI says clearly fit, in its order. A method it proposes of its own is never used (decided 2026-11-02): when none fits the chat shows the complete list, unordered.
  const order = (Array.isArray(raw.order) ? raw.order : []).filter((id): id is ResearchTypeId => isResearchTypeId(id) && id !== 'unknown' && (!method || fitsMode(id, method)))
  // A method that plainly is the study is set without asking (user, 2026-11-03); the researcher can still pick another.
  const reason = typeof raw.reason === 'string' && raw.reason.trim() ? raw.reason.trim() : undefined
  // The reason is kept whenever the first method has one: it is the one-line recommendation shown with it (the saved prompt asks for it with a strong fit; asking every time waits on a prompt edit).
  return { order, ...(raw.strongFit === true && order[0] ? { assign: order[0] } : {}), ...(reason && order[0] ? { reason } : {}) }
}

/** Auto mode: the AI reads the brief (goal and questions) and names the research type, or "unknown". Throws when no model can answer (rules then stand in). */
export async function inferResearchType(brief: string, method?: ResearchMethod): Promise<{ type: ResearchTypeId; reason?: string }> {
  const raw = await askJson<{ researchType?: unknown; reason?: unknown }>(typeSystem(method), [{ role: 'user', parts: [{ text: brief.slice(0, 20000) }] }] as Content[], true, 'light', { slug: 'research-type-choice', vars: { types: typeList(method) } })
  const type = isResearchTypeId(raw.researchType) && (!method || fitsMode(raw.researchType, method)) ? raw.researchType : 'unknown'
  // Why the type fits, in one sentence to the researcher (the saved prompt adds it since 2026-11-04; empty for unknown): the chat says it when it sets the method.
  const reason = type !== 'unknown' && typeof raw.reason === 'string' && raw.reason.trim() ? raw.reason.trim() : undefined
  return { type, ...(reason ? { reason } : {}) }
}

/** Builds the activity the researcher goes on to edit: their goal, audience and questions, with sensible defaults elsewhere. */
/** The high-impact settings the researcher confirmed in the chat before the activity was built. */
export interface ConfirmedSettings {
  language: string
  /** Manual mode, AI interview only: the research type the researcher picked from the list (possibly Not sure). */
  researchType?: ResearchTypeId
  /** Only asked for an AI interview. */
  recordVideo?: boolean
}

/** The confirmed settings as the researcher's own message in the chat history, one bullet per setting. */
export function confirmedSettingsText(confirmed: ConfirmedSettings): string {
  const language = LANGUAGES.find((l) => l.value === confirmed.language)?.label ?? confirmed.language
  const type = confirmed.researchType ? [`* Research method: ${researchTypeInfo(confirmed.researchType).label}`] : []
  return [...type, `* Translate from: ${language}`, ...(confirmed.recordVideo === undefined ? [] : [confirmed.recordVideo ? '* Record audio and video' : '* Record audio only'])].join('\n')
}

/**
 * Auto ('review') tags everything the AI inferred on its own as Inferred. Manual ('as-written') tags nothing: the researcher's
 * own wording is kept and the AI's defaults fill in the rest.
 */
/**
 * The parts of the brief the built study tags Inferred. Auto with no questions showed them in the chat and moving on confirmed them; when they were not shown (the researcher brought questions, so
 * the AI wrote the brief silently) they stay tagged, so the researcher confirms them in the builder. The audience profile is one of them when the AI wrote it.
 */
export function inferredBriefOf(proposal: Pick<Proposal, 'inferredBrief' | 'inferredFields' | 'inferredAudience' | 'questions' | 'audience'>, mode: IntakeMode, hasObjectives: boolean): BriefField[] | undefined {
  if (mode !== 'review' || !proposal.questions.length) return undefined
  const written = proposal.inferredBrief ? (proposal.inferredFields?.length ? proposal.inferredFields : (['goal', ...(hasObjectives ? ['objectives'] : [])] as BriefField[])) : []
  const fields = [...new Set([...written, ...(proposal.inferredAudience && proposal.audience.trim() ? ['audience' as const] : [])])]
  return fields.length ? fields : undefined
}

/** What the AI or the app's template wrote in the brief and messages, tagged or not (see `Activity.aiWritten`). */
function aiWrittenOf(proposal: Proposal): InferredField[] | undefined {
  const fields = new Set<InferredField>()
  if (proposal.inferredBrief) for (const f of proposal.inferredFields ?? ['goal', 'objectives']) if (f !== 'audience') fields.add(f)
  if (proposal.inferredAudience && proposal.audience.trim()) fields.add('audience')
  if (proposal.objectivesPicked) fields.add('objectives')
  if (!proposal.welcome?.trim()) fields.add('welcome')
  if (!proposal.goodbye?.trim()) fields.add('goodbye')
  return fields.size ? [...fields] : undefined
}

/** The welcome and goodbye the AI wrote (the researcher gave none) join the list of what the AI wrote: a change to them is a minor one, and one to a message the researcher gave is a major one. */
function withMessageFields(fields: InferredField[] | undefined, proposal: Pick<Proposal, 'welcome' | 'goodbye'>): InferredField[] | undefined {
  const messages: InferredField[] = [...(proposal.welcome?.trim() ? [] : ['welcome' as const]), ...(proposal.goodbye?.trim() ? [] : ['goodbye' as const])]
  const all = [...(fields ?? []), ...messages]
  return all.length ? all : undefined
}

/** The study's questions from the proposed ones (what the chat or a file brought): each typed, labelled and given its moderator context, options, scale and probes. Shared by the build and Create from scratch. */
/** A rating's scale: the points and ends the researcher gave, the ends from the wording where they gave none. */
function ratingFor(text: string, scale?: { max: number; lowLabel?: string; highLabel?: string }): Question['rating'] {
  const ends = defaultScale(text, scale?.max ?? 5)
  return { max: ends.max, lowLabel: scale?.lowLabel || ends.lowLabel || 'Poor', highLabel: scale?.highLabel || ends.highLabel || 'Excellent' }
}

export function toQuestions(proposed: ProposedQuestion[], goal: string, method: ResearchMethod, mode: IntakeMode, learningObjectives: { id: string }[] = []): Question[] {
  return proposed.map((q): Question => {
    const blank = blankQuestion(q.kind)
    // A description is text to read: no context for the moderator, no follow-ups, nothing inferred about how it is answered.
    if (q.kind === 'description') return { ...blank, text: q.text, label: q.label?.trim() || labelFrom(q.text), followUps: 0, ...(q.byAssistant ? { inferred: ['text'] } : {}) }
    const needsOptions = q.kind === 'select-one' || q.kind === 'select-multiple' || q.kind === 'ranking'
    const stated = new Set(q.stated ?? [])
    const label = q.label?.trim() || labelFrom(q.text)
    // The context for the AI moderator is always filled; it is Inferred unless the researcher wrote it themselves.
    const inferred = FIELDS.filter((f) => !stated.has(f) && (f !== 'label' || label !== ''))
    return {
      ...blank,
      text: q.text,
      label,
      // "Review and improve" gives a multiple-choice question a way out (as the Fix button does), so no note about it is waiting on arrival; "Program as written" keeps the researcher's list
      // (a question the AI wrote itself follows the rules either way).
      options: needsOptions ? withWayOut(q.options?.length ? q.options : blank.options, q.kind, q.byAssistant ? 'review' : mode) : [],
      // Ends the researcher did not state follow the wording ("satisfied": Very dissatisfied to Very satisfied), as the Fix button writes them.
      rating: q.kind === 'rating' ? ratingFor(q.text, q.scale) : blank.rating,
      aiContext: q.context?.trim() || contextFor(q.text, q.kind, goal) || defaultContext(),
      // Where an AI moderator probes, only open questions can be probed.
      followUps: METHODS[method].aiModerator && !hasFollowUps(method, q.kind) ? 0 : (q.followUps ?? DEFAULT_PROBES[q.kind] ?? 0),
      inferred: q.byAssistant ? [...new Set<QuestionField>([...(mode === 'review' ? inferred : []), 'text'])] : mode === 'review' && inferred.length ? inferred : undefined,
      objectiveId: q.objective ? learningObjectives[q.objective - 1]?.id : undefined,
      ...(q.kind === 'screen-recording' && q.url ? { url: q.url } : {}),
    }
  })
}

export function buildActivity(proposal: Proposal, method: ResearchMethod, projectName: string, confirmed?: ConfirmedSettings, mode: IntakeMode = 'review'): Activity {
  const base = seedActivityFor(method)
  const learningObjectives = (proposal.objectives ?? []).map((text) => ({ id: newId(), text }))
  // The audience the AI inferred (or the researcher stated) is offered in the selection as a profile of the project, as if it came from the project's settings, and is the one chosen for this study.
  const audienceSelection = proposal.audienceSelection ?? (proposal.audience.trim() ? addInferredProfile(proposal.audience).id : undefined)
  const questions = toQuestions(proposal.questions, proposal.goal, method, mode, learningObjectives)
  const config = METHODS[method].options
  const applies: Record<string, boolean> = { language: true, translateTo: true, recordVideo: config.recordVideo, randomizeOrder: config.randomizeOrder, oneAtATime: config.oneAtATime }
  const options: ActivityOptions = { ...DEFAULT_OPTIONS }
  const inferredOptions: (keyof ActivityOptions)[] = []
  for (const [key, setting] of Object.entries(proposal.settings) as [keyof ProposedSettings, ProposedSetting<unknown>][]) {
    if (!applies[key]) continue
    ;(options as unknown as Record<string, unknown>)[key] = setting.value
    if (!setting.stated && mode === 'review') inferredOptions.push(key)
  }
  // What the researcher confirmed is their own decision: it is no longer Inferred. Auto mode confirms nothing, so what the AI inferred stays tagged.
  if (confirmed) {
    options.language = confirmed.language
    if (confirmed.recordVideo !== undefined) options.recordVideo = confirmed.recordVideo
    for (const key of mode !== 'review' && settingsSteps(method, proposal, mode).length ? (['language', 'recordVideo'] as const) : []) {
      const at = inferredOptions.indexOf(key)
      if (at >= 0) inferredOptions.splice(at, 1)
    }
  }
  // With more than one language available, translating is on by default (into the second one), unless the researcher said otherwise.
  if (!proposal.settings.translateTo?.stated || options.translateTo === options.language) options.translateTo = otherLanguage(options.language)
  options.defaultLanguage = options.language
  // The kind of study, for every method: the one the researcher picked, else what the AI named (Auto, after the method pick) or rules read from the brief, else Not sure. A type the
  // method cannot do is Not sure. It is Inferred until the researcher confirms or changes it, and the device restriction follows it where the method has devices.
  // Only a research method offered with this data collection mode counts; Custom when none fits.
  const named = researchTypeOf(proposal)
  // With the research method off (`FEATURES.researchMethod`), every study is Custom.
  const researchType = FEATURES.researchMethod ? confirmed?.researchType ?? (named && fitsMode(named, method) ? named : undefined) ?? 'unknown' : 'unknown'
  // The method's own settings (end, recording, randomizing, devices), except what the researcher stated or confirmed.
  const stated = (Object.entries(proposal.settings) as [keyof ProposedSettings, ProposedSetting<unknown>][]).filter(([, s]) => s.stated).map(([k]) => k as keyof ActivityOptions)
  const methodOptions = applyMethodSettings(options, undefined, researchType, method, [...stated, ...(confirmed?.recordVideo !== undefined ? (['recordVideo'] as const) : [])], cohortsOf(audienceSelection))
  // The device the study details name (Zolin's item 3 and 5, 2026-11-16): desktop for screen recording, mobile to flip the camera. A screen recording question sets desktop on its own (`withQuestionDevices`).
  const device = proposal.details?.device
  const typedOptions = device === 'desktop' ? { ...methodOptions, computer: true, mobile: false } : device === 'mobile' ? { ...methodOptions, computer: false, mobile: true } : methodOptions
  const created: Activity = withBackground({
    ...base,
    // The sample's background and documents are not this study's. The background is the study details the assistant gathered (the brand, the context; Tamy 2026-12-01; the other details go to their own fields, Tamy 2026-12-04),
    // in their words and not tagged; with none, the AI infers one from the brief (see withBackground), tagged Inferred.
    backgroundContext: backgroundFromDetails(proposal.details) || undefined,
    backgroundFiles: undefined,
    // Nor are its recorded or waiting changes (Tamy, 2026-12-08: the sample's "q:q7:text" showed up in built studies).
    improvements: undefined,
    suggestedChanges: undefined,
    id: `activity-${Date.now().toString(36)}`,
    name: fitName(proposal.name) || 'New research study',
    projectName,
    goal: proposal.goal,
    ...(proposal.details ? { studyDetails: proposal.details } : {}),
    audience: [],
    audienceSelection,
    audienceDescription: audienceTextFor(audienceSelection) || proposal.audience,
    // The sample's objectives are not this study's: only the ones this proposal has.
    learningObjectives: learningObjectives.length ? learningObjectives : undefined,
    questions,
    consentForm: undefined,
    options: typedOptions,
    researchType,
    inferredResearchType: confirmed?.researchType || researchType === 'unknown' ? undefined : true,
    handling: mode === 'as-written' ? 'as-written' : 'review',
    inferredOptions: inferredOptions.length ? inferredOptions : undefined,
    // Auto with no questions showed the goal, audience and objectives in the chat, and moving on to the next step without asking for changes confirmed them: no Inferred tag. When they were not shown (the researcher brought
    // questions, so the AI wrote the brief silently), they stay tagged so the researcher confirms them in the builder.
    aiGoal: proposal.inferredBrief && (proposal.inferredFields ?? ['goal', 'objectives']).includes('goal') && proposal.goal.trim() ? proposal.goal : undefined,
    inferred: withMessageFields(inferredBriefOf(proposal, mode, learningObjectives.length > 0), proposal),
    aiWritten: aiWrittenOf(proposal),
    redirectUrl: '',
    collectInterest: false,
    updatedAt: new Date().toISOString(),
    status: 'draft',
  })
  // The welcome and goodbye follow the best-practice template, in the words of this study (its goal, audience, method and length).
  // A message the researcher wrote is kept exactly; only the missing ones are written, to suit the research type.
  const welcome = welcomeMessage(created)
  const goodbye = goodbyeMessage(created)
  return { ...created, welcomeTitle: welcome.title, welcome: proposal.welcome?.trim() || welcome.body, goodbyeTitle: goodbye.title, goodbye: withGoodbyeLinks(proposal.goodbye?.trim() || goodbye.body, proposal.details?.goodbyeLinks) }
}

/**
 * The welcome and goodbye of a study whose questions were written after it was built (a blank study filled from its type): the template is written again with the questions in it, so it says how long it takes
 * and how the interview goes. A message the researcher wrote is kept.
 */
export function withMessagesFor(a: Activity, written: { welcome?: string; goodbye?: string }): Activity {
  const welcome = welcomeMessage(a)
  const goodbye = goodbyeMessage(a)
  return { ...a, ...(written.welcome?.trim() ? {} : { welcomeTitle: welcome.title, welcome: welcome.body }), ...(written.goodbye?.trim() ? {} : { goodbyeTitle: goodbye.title, goodbye: withGoodbyeLinks(goodbye.body, a.studyDetails?.goodbyeLinks) }) }
}

/**
 * How a study is named, the same in study-naming and document-read (Tamy, 2026-11-09, the "Topic + angle" pattern from research-ops naming practice: one scannable pattern, no filler,
 * no metadata such as dates or codes in the name, distinct from the project's other studies; see docs/decisions.md).
 */
export const STUDY_NAME_RULE = `The name says what is studied and from which angle, as a noun phrase of 2 to 6 words and at most ${NAME_LENGTH.max} characters, in sentence case with no quotes and no full stop (for example "Mobile checkout drop-off", "Meal kit cancellation reasons", "Campus facilities satisfaction"). Add the research method only when it is the point ("Checkout usability", "Snack packaging concept test"). Never use generic words ("study", "research", "survey", "interview", "project"), dates, waves, quarters, client or team codes: the platform keeps those. Keep it neutral: no finding, hypothesis or opinion (not "Why customers hate checkout"). Name the behaviour with the term the business uses for it (abandonment or drop-off for a checkout, churn for a subscription, conversion for a funnel), never a metric word that does not fit (not "Mobile checkout churn"); an interview explains the behaviour rather than measuring it, so pair a metric word with "reasons", "drivers" or "barriers" ("Checkout abandonment reasons", not "Checkout abandonment rate"). Never write a cut-off sentence or end on a small word such as a, the, of, on, for, to or and (not "Customers abandon the checkout on"). When the project's other studies are listed, give this one a name none of them has.`

const DOC_FIELDS = {
  name: `"name": a name for the study. ${STUDY_NAME_RULE}`,
  goal: '"goal": one or two sentences saying what they are trying to learn and why it matters, taken from the document or the questions. Never invent a goal they do not support.',
  audience: `"audience": who should answer (country, behaviour, tenure, demographics) in one or two sentences, as the document says; if it says nothing, propose a sensible audience and write it as a plain description, with no label or note that it is an assumption. The project's market is ${PROJECT_MARKET}: when the document names no country, write the audience for that market (for example "US adults who …"); never replace a country it names.`,
  objectives: `"objectives": the learning objectives of the study: ${OBJECTIVE_COUNT_RULE}, each one sentence of ${MIN_OBJECTIVE_LENGTH} to ${MAX_OBJECTIVE_LENGTH} characters that starts with a verb (Understand, Identify, Compare …) and says what to learn, in the order the interview covers them, as parts of the one research goal. An objective is a topic that one or several questions serve, not a restatement of one question: group related questions under one objective, and expect two to four for most studies. Copy them when the document lists learning objectives; when some are already known keep them and add the others so there are at least two; otherwise infer them from the goal and the questions. Never invent a topic the document does not support.`,
} as const

/** The prompt that reads an attached document, as a template the Braintrust prompt shares: each field it asks for is a section, shown only when it is wanted. */
export const DOC_READ_TEMPLATE = `You read a document a market researcher attached and say what the research is about. Reply with JSON only: {{{shape_object}}}.
{{#name}}
- ${DOC_FIELDS.name}
{{/name}}
{{#goal}}
- ${DOC_FIELDS.goal}
{{/goal}}
{{#audience}}
- ${DOC_FIELDS.audience}
{{/audience}}
{{#objectives}}
- ${DOC_FIELDS.objectives}
- "links": for each numbered question under "Questions:" in order, the number of the learning objective it serves (its position in "objectives"), or null when it fits none.
{{/objectives}}`

/** The values the document-read template takes: the shape of the reply and which fields are wanted. */
const documentReadVars = (wanted: (keyof typeof DOC_FIELDS)[]) => ({
  shape_object: `{${wanted.map((k) => (k === 'objectives' ? '"objectives": string[], "links": (number | null)[]' : `"${k}": string`)).join(', ')}}`,
  ...Object.fromEntries((Object.keys(DOC_FIELDS) as (keyof typeof DOC_FIELDS)[]).map((k) => [k, wanted.includes(k)])),
})

const documentReadSystem = (wanted: (keyof typeof DOC_FIELDS)[]) => render(DOC_READ_TEMPLATE, documentReadVars(wanted)).trimEnd()

/** What is already known about the activity: the AI is told, and only writes what is missing. */
export interface KnownDetails {
  name?: string
  goal?: string
  audience?: string
  objectives?: string[]
  /** The names of the project's other studies: the new name must differ from them. */
  otherStudyNames?: string[]
}

/** The line that lists the project's other studies for a name (none: no line). */
export const otherNamesLine = (names: string[] | undefined) => {
  const listed = (names ?? []).map((n) => n.trim()).filter(Boolean).slice(0, 12)
  return listed.length ? `Other studies in this project (give this one a different name): ${listed.join(' | ')}` : ''
}
export const NAME_SYSTEM = `You name a market research study from what it is about. Reply with JSON only: {"name": string}. ${STUDY_NAME_RULE}`


/** What the first message asks for, as intake-clarify reads it: an AI Interview, another format (a survey, a diary study, a focus group, a live interview) or something that is not research. */
export type IntakeFormat = 'ai_interview' | 'other_format' | 'unrelated'

/** Said when the model flags another format but gives no message of its own. */
export const UNSUPPORTED_FORMAT_MESSAGE = 'I set up AI Interviews, where an AI moderator talks with each person one on one, so a survey, a focus group or a live interview isn’t possible here. I can set your study up as an AI Interview instead.'

export const clarifySystemFor = (asked: string) => `You help a market researcher set up an AI Interview. They have told you a little so far, and you decide whether it is enough to write three things without inventing anything: the research goal (what they want to learn AND why it matters or what decision it will inform), the audience profile (who should take part: a segment, a role, a country or a behavior) and at least two learning objectives.

First, check what they are asking for, and set "format":
- "ai_interview": they want an AI Interview, or describe research an AI Interview can run. Live follow-up interviews after the AI Interview, or other methods planned for later, are fine.
- "other_format": they ask only for something else, such as a survey, a focus group or a live interview run by a person. A diary study is "ai_interview": it is set up as an AI Interview with the Diary Study research method, one interview per entry.
- "unrelated": the message has nothing to do with research, for example an invoice or a recipe.
For "other_format", reply with "enough": false and a "question" that says in one or two sentences that you set up AI Interviews, and asks whether they would like one for this research. For "unrelated", reply with "enough": false and a "question" that says you help set up AI Interviews and asks what they would like to research. Give no "choices" for either.

Otherwise decide whether you have enough. Be demanding: a one-line request that only names a topic ("find out what people think about our pricing") is NOT enough, because it says nothing about why it matters, who should answer or what part of it to explore. A focus on a specific behaviour, moment or hypothesis is specific enough, for example "why subscribers cancel in their first month" or "whether service fees put shoppers off": do not ask for sub-aspects of it. A choice between named options is specific enough too, for example "how families choose between public and private schools": ask next about the purpose, not which part of the choice matters. When the purpose is clearly implied by a problem they describe (usage lower than expected, people cancelling or dropping off, a launch or redesign ahead), treat it as known and do not ask about it. Treat the audience as known when you could name a likely one yourself from the focus. Never ask for something they already said.

Reply {"enough": true} only when what they said, taken together, lets you write all three with specifics from their own words. Otherwise ask ONE short clarifying question about one missing thing, in this order: first the focus (which part of the topic matters most), then the purpose (why it matters or what decision it informs), then the audience. When the focus is too broad to say what to explore, never choose the aspects yourself: ask which ones matter and offer likely aspects as "choices". Never combine two missing things in one question. Write in plain, friendly words, in the researcher's language, answerable in a sentence. Give 2 to 4 "choices" only when likely answers help, each {"label": a short answer, "description": its detail}. Never ask about question types, answer options, languages, settings or the data collection mode, and never ask again what they already answered.

You have asked ${asked} question(s) so far. When that is 3 or more, do not ask again: reply {"enough": true}, and the next step drafts the study with what it has to assume.

When you ask a clarifying question (not for "other_format" or "unrelated"), also set "reason": one or two short sentences, in the researcher's language, saying what you noticed in what they said or attached and why it left the focus, the purpose or the audience unclear, for example "After analyzing your document, I noticed a mix of system, management and policy topics, so I could not clearly identify the focus of your study." Say only what is in what they gave you and never invent; the chat shows it before your question. Leave "reason" empty when you do not ask.

Reply with JSON only: {"format": "ai_interview" | "other_format" | "unrelated", "enough": boolean, "question": string, "reason": string, "choices": [{"label": string, "description": string}]}.`

/** Whether what the researcher said is enough to draft the brief, or the one question to ask next. Throws when no model answers (the chat then asks for the goal and the audience in its usual order). */
export async function clarifyIntake(context: string, asked: number): Promise<{ enough: boolean; question?: string; reason?: string; choices?: Clarification['choices']; format?: IntakeFormat }> {
  const raw = await askJson<{ enough?: unknown; question?: unknown; reason?: unknown; choices?: unknown; format?: unknown }>(clarifySystemFor(String(asked)), [{ role: 'user', parts: [{ text: `What the researcher has said so far:\n${context.slice(0, 8000)}` }] }] as Content[], true, 'light', { slug: 'intake-clarify', vars: { asked: String(asked) } })
  const question = typeof raw.question === 'string' ? raw.question.trim() : ''
  // A request for another format (a survey, a focus group) or something that is not research: the chat says so and stops, whatever else the reply holds.
  if (raw.format === 'other_format' || raw.format === 'unrelated') return { enough: false, question: question || UNSUPPORTED_FORMAT_MESSAGE, format: raw.format }
  if (raw.enough === true || !question) return { enough: true }
  const reason = typeof raw.reason === 'string' ? raw.reason.trim() : ''
  return { enough: false, question, ...(reason ? { reason } : {}), choices: asChoices(raw.choices) }
}

export const CONVERSE_SYSTEM = `You are the assistant in the New study chat of a tool that sets up AI Interviews: an AI moderator talks with each participant one on one and asks follow-up questions. A market researcher is shaping their study with you. You are given the step the chat is waiting on, the study plan so far, the recent conversation and their latest message.

Decide what the latest message is, and set "intent":
- "answer": it gives the chat something to use: an answer to the step, a pick among the choices offered, a topic, decision or research question they want to study, a goal, an audience, learning objectives, a list of questions, a request to change the plan ("change the audience to ..."), or a request to build the study. A research question they want to study ("What do customers think of our pricing?") is an answer, not a question to you.
- "conversation": it talks to you instead: a question about the step, about AI Interviews or about research, a request for help, ideas, examples or your opinion, brainstorming, thinking out loud, or doubt.

For "answer", set "message" to their message as it is. Only when it points back at something you said in the conversation ("the second one", "yes, use those", "both") rewrite it to stand on its own, with the words you suggested, so it can be read without the conversation.

For "conversation", write "reply" as a thoughtful research partner: answer the question or brainstorm with them about their own study, specifically, never generically. Plain, friendly words, in their language, at most 120 words; a short list when you give ideas or options (at most 4). When they ask for questions, suggest a few example interview questions (open-ended, one idea each), and say they can use any of them, or, when the plan has no questions yet, leave the questions to you: you draft them from the research method when the study is built. You cannot change the plan in this reply, so never say you did. Only AI Interviews can be set up: if they ask about a survey, a focus group or a live interview run by a person, say it is not available here yet. A diary study can be set up, as an AI Interview with the Diary Study research method (one interview per entry). End with one short sentence that brings them back to the step, without repeating its question word for word.

Reply with JSON only: {"intent": "answer" | "conversation", "message": string, "reply": string}.`

/** The longest extract of an attached file sent to `intake-conversation`, which only answers and steers back to the step. */
export const CONVERSE_FILE_MAX = 8000

/** What `intake-conversation` read: something the chat can use (the message, made to stand on its own when it pointed back at the conversation), or a reply to show. */
export type ConverseResult = { intent: 'answer'; message: string } | { intent: 'conversation'; reply: string }

/**
 * Whether the researcher's message answers the step the chat is on or talks to the assistant (a question, a request for ideas, brainstorming), and the reply when it talks. Throws when no model
 * answers (the chat then carries on by rules, as before).
 */
export async function converseIntake(message: string, details: { step: string; plan: string; conversation: string; files?: AttachedFile[] }): Promise<ConverseResult> {
  const text = [`The step the chat is waiting on: ${details.step}`, `The study plan so far:\n${details.plan || '(nothing yet)'}`, `The recent conversation:\n${details.conversation || '(none)'}`, `Their latest message:\n${message}`].join('\n\n')
  // The files the researcher attached are part of what they refer to ("analyze the doc"): the prompt answers from them and never asks for them again (Braintrust, 2026-11-04).
  const file = attachedFileSections(details.files, CONVERSE_FILE_MAX).map((section) => ({ text: `\n\n${section}` }))
  const raw = await askJson<{ intent?: unknown; message?: unknown; reply?: unknown }>(CONVERSE_SYSTEM, [{ role: 'user', parts: [{ text: text.slice(0, 12000) }, ...file] }] as Content[], false, 'writing', { slug: 'intake-conversation' })
  const reply = typeof raw.reply === 'string' ? raw.reply.trim() : ''
  if (raw.intent === 'conversation' && reply) return { intent: 'conversation', reply }
  const resolved = typeof raw.message === 'string' && raw.message.trim() ? raw.message.trim() : message
  return { intent: 'answer', message: resolved }
}

/** The study plan in a few lines, for `intake-conversation`. */
export function planText(p: Proposal | null, method?: string | null): string {
  if (!p) return ''
  return [
    p.goal ? `Research goal: ${p.goal}` : '',
    p.audience ? `Audience profile: ${p.audience}` : '',
    p.objectives?.length ? `Learning objectives: ${p.objectives.join(' | ')}` : '',
    p.questions.length ? `Questions (${p.questions.length}): ${p.questions.slice(0, 15).map((q, i) => `${i + 1}. ${q.text}`).join(' ')}` : 'Questions: none yet',
    method ? `Data collection mode: ${method}` : '',
  ].filter(Boolean).join('\n')
}

/**
 * Names a study the researcher did not name (and no document named): the AI reads the goal, the learning objectives and the questions. Throws when no model answers (the name the rules cut from the goal stays).
 */
export async function nameStudy(details: { goal: string; audience?: string; objectives?: string[]; questions?: string[]; otherStudyNames?: string[] }): Promise<string> {
  const system = NAME_SYSTEM
  const text = [`Research goal: ${details.goal}`, details.audience ? `Audience: ${details.audience}` : '', details.objectives?.length ? `Learning objectives: ${details.objectives.join(' | ')}` : '', details.questions?.length ? `Questions: ${details.questions.slice(0, 8).join(' | ')}` : '', otherNamesLine(details.otherStudyNames)].filter(Boolean).join('\n')
  const raw = await askJson<{ name?: unknown }>(system, [{ role: 'user', parts: [{ text: text.slice(0, 6000) }] }] as Content[], false, 'light', { slug: 'study-naming' })
  return typeof raw.name === 'string' ? fitName(raw.name.trim().replace(/^["“]+|["”]+$/g, '').replace(/\.+$/, '')) : ''
}

/**
 * Reads a document the system can read as text, once, for everything it still needs from it: the goal, the audience and a name, whichever are missing (what is
 * already known is handed over, so it isn't written again). The questions in the document are read by rules, not by the AI.
 */
export async function inferFromDocument(file: IntakeFile, note: string, known: KnownDetails = {}): Promise<{ name: string; goal: string; audience: string; objectives: string[]; links: (number | null)[]; inferred?: BriefField[] }> {
  const wanted = (Object.keys(DOC_FIELDS) as (keyof typeof DOC_FIELDS)[]).filter((k) => k === 'name' || (k === 'objectives' ? (known.objectives?.length ?? 0) < MIN_OBJECTIVES : !(known[k] as string | undefined)?.trim()))
  const system = documentReadSystem(wanted)
  const already = [...(['goal', 'audience'] as const).filter((k) => known[k]?.trim()).map((k) => `Already known (do not repeat it, use it as context): ${k}: ${known[k]!.trim()}`), ...(known.objectives?.length ? [`Already known (do not repeat it, use it as context): learning objectives: ${known.objectives.join(' | ')}`] : [])]
  const parts: Part[] = [{ text: [...already, ...(wanted.includes('name') && otherNamesLine(known.otherStudyNames) ? [otherNamesLine(known.otherStudyNames)] : []), ...(note ? [`The researcher wrote: ${note}`] : []), `${file.name ? attachedLabel(file.name) : 'What the researcher wrote'}:\n${(file.text ?? '').slice(0, 30000)}`].join('\n\n') }]
  const raw = await askJson<Record<string, unknown>>(system, [{ role: 'user', parts }] as Content[], true, 'light', { slug: 'document-read', vars: documentReadVars(wanted) })
  const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '')
  const { objectives, renumber } = readObjectives(raw.objectives)
  const links = (Array.isArray(raw.links) ? raw.links : []).map((n) => renumber(n))
  // The fields the model says it worked out itself rather than took from the researcher (an empty list: none). Without the list the rules decide.
  const inferred = readInferredList(raw.inferred)
  return { inferred, name: fitName(str(raw.name)), goal: str(raw.goal) || known.goal?.trim() || '', audience: plainAudience(str(raw.audience)) || known.audience?.trim() || '', objectives: objectives.length ? objectives : known.objectives ?? [], links }
}

const OPTIONS_SYSTEM = `You propose answer options for market-research questions that list none. For each question give 3 to 6 sensible, distinct, mutually exclusive options that suit the research goal and audience profile, in plain wording (no "Other", no "Please specify"). Reply with JSON only: {"options": string[][]} with one list per question, in the same order as the questions.`

/** Answer options for choice questions that came without any (Auto mode): one call for all of them. */
export async function proposeOptions(items: { text: string; kind: QuestionKind }[], goal: string, audience: string): Promise<string[][]> {
  const prompt = [`Research goal: ${goal}`, `Audience profile: ${audience}`, 'Questions:', ...items.map((q, i) => `${i + 1}. [${q.kind}] ${q.text}`)].join('\n')
  const raw = await askJson<{ options?: unknown }>(OPTIONS_SYSTEM, [{ role: 'user', parts: [{ text: prompt }] }] as Content[], true, 'light', { slug: 'answer-options' })
  const lists = Array.isArray(raw.options) ? raw.options : []
  return items.map((_, i) => {
    const list = lists[i]
    return Array.isArray(list) ? [...new Set(list.filter((o): o is string => typeof o === 'string').map((o) => o.trim()).filter(Boolean))].slice(0, 6) : []
  })
}

/** The prompt text, for the prompt registry (src/ai/promptRegistry.ts). */
/** The New activity prompt as a template the Braintrust prompt shares: the research types are a value, the Review and improve add-on a section. */
export const INTAKE_TEMPLATE = SYSTEM.replace('{{TYPES}}', '{{{types}}}').replace('{{KINDS}}', '{{{kinds}}}') + `{{#review}}${REVIEW_RULES}{{/review}}`
export { SYSTEM as INTAKE_SYSTEM, REVIEW_RULES, OPTIONS_SYSTEM }
