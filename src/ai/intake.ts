import type { Content, Part } from '@google/genai'
import { askJson } from './askJson'
import { blankQuestion } from '../data/seed'
import { DEFAULT_OPTIONS, LANGUAGES } from '../options'
import { seedActivityFor } from '../data/seed'
import { METHODS } from '../methods'
import { QUESTION_KIND_LABELS, type Activity, type ActivityOptions, type Question, type QuestionField, type QuestionKind, type ResearchMethod } from '../types'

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
  /** Which of label, kind, followUps and context the researcher gave directly (everything else was inferred by the AI). */
  stated?: QuestionField[]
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
  /** Likely answers, shown as hints. */
  choices?: string[]
}

/** What the AI understood from the researcher: the goal, the audience and any questions they brought. */
export interface Proposal {
  name: string
  goal: string
  audience: string
  questions: ProposedQuestion[]
  /** Options the AI proposes from what it read. */
  settings: ProposedSettings
  /** What the AI says around the goal and audience cards. */
  intro: string
  outro: string
  /** Missing details about the questions' format. While any remain, the AI asks them before it confirms the goal and audience. */
  clarifications: Clarification[]
}

const KINDS = Object.keys(QUESTION_KIND_LABELS) as QuestionKind[]

const SYSTEM = `You help market researchers set up an AI-moderated research activity. The researcher describes what they want to learn, pastes a list of questions, or attaches a file.
From everything they give you, work out:
- a short name for the activity (3 to 5 words),
- the research goal: one or two sentences saying what they are trying to learn and why it matters,
- the target audience: who should answer (country, behaviour, tenure, demographics) in one or two sentences, inferred from what they said; if nothing is said, propose a sensible audience and say it is an assumption,
- the questions they brought: copy each one verbatim, in order. If they did not bring any questions, return an empty list; never invent questions here. For each question give:
  - "kind": the closest type from: ${KINDS.join(', ')},
  - "options": the answer options for choice, ranking and rating-less kinds (empty otherwise),
  - "label": a short internal label (2 to 4 words),
  - "context": ALWAYS provide this: one or two sentences briefing the AI moderator on what to listen for and probe in this question, tied to the research goal,
  - "followUps": how many follow-up questions the AI moderator may ask (0 to 5): 2 or 3 for open questions, 0 or 1 for choice and rating questions,
  - "stated": the list of those fields (from "kind", "label", "followUps", "context") that the researcher gave DIRECTLY in their message or file (for example they wrote a moderator note, named the type, or asked for a number of follow-ups). Leave out anything you worked out yourself. Most questions will have an empty list.
- "settings": options you can justify from what they wrote, each as {"value": ..., "stated": boolean}, where stated is true only if they asked for it directly (for example "in Spanish") and false if you inferred it. Only include options you have a reason for. Allowed: "language" (one of ${LANGUAGES.map((l) => l.value).join(', ')}: the language the activity is written in), "translateTo" (one of those codes, or "none"), "recordVideo" (boolean), "randomizeOrder" (boolean), "oneAtATime" (boolean).
- "clarifications": ONLY when the researcher brought questions (typed, pasted or in a file): check each one for the high-level details about how it is asked and answered, which do not depend on the research method: whether it is open-ended or has answer options; for choice questions, whether respondents pick one or several and what the options are; for rating questions, how many points the scale has and what its ends mean; for ranking, what is ranked. If the wording or file makes a detail clear (an explicit scale like "1-7", a list of options, "select all that apply", an obvious open question like "Why did you...?"), do NOT ask about it. Ask only about what is missing or ambiguous and cannot be reliably told from the text, grouping questions that share the same gap into one item (for example "Questions 2, 4 and 5 ask for a rating: how many points should the scale have, and what do its ends mean?"), at most 4 items, each short and answerable in a few words, with "choices" as optional likely answers. Never ask about follow-ups, moderator briefings, timing, randomization, language, video, the goal or the audience. Never ask when they brought no questions. If the researcher already answered in their latest message, apply the answer (set "kind", "options" and "scale" on the questions) and drop that item; if they say to decide for them, decide and drop it. Return an empty list when nothing is missing.
- for "rating" questions, "scale": {"max": number of points (2 to 11), "lowLabel": string, "highLabel": string} only for details the researcher gave or answered; leave it out otherwise.
Also write "intro": one sentence introducing your understanding (for example "From your questions, here's the bigger picture I think you're after:"; when "clarifications" is not empty, instead say you read their questions and need a few details about how they are answered before you can confirm the bigger picture), and "outro": one sentence inviting corrections (for example "Let me know if I understood correctly, or ask me to make adjustments.").
If you are given a previous understanding, update it according to the researcher's latest message and return the complete updated result; keep the questions and settings unless they ask to change them.
Reply with JSON only: {"name": string, "goal": string, "audience": string, "intro": string, "outro": string, "settings": {...}, "questions": [{"text": string, "kind": string, "options": string[], "label": string, "context": string, "followUps": number, "scale": {"max": number, "lowLabel": string, "highLabel": string}, "stated": string[]}], "clarifications": [{"question": string, "choices": string[]}]}`

const asKind = (value: unknown): QuestionKind => (KINDS.includes(value as QuestionKind) ? (value as QuestionKind) : 'open-end')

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

function normalize(raw: Partial<Proposal> & { questions?: Partial<ProposedQuestion>[] }, fallback: Proposal): Proposal {
  const str = (v: unknown, d: string) => (typeof v === 'string' && v.trim() ? v.trim() : d)
  return {
    name: str(raw.name, fallback.name),
    goal: str(raw.goal, fallback.goal),
    audience: str(raw.audience, fallback.audience),
    settings: normalizeSettings(raw.settings),
    intro: str(raw.intro, fallback.intro),
    outro: str(raw.outro, fallback.outro),
    clarifications: Array.isArray(raw.clarifications)
      ? raw.clarifications
          .filter((c) => typeof c?.question === 'string' && c.question.trim())
          .slice(0, 4)
          .map((c) => ({ question: c.question.trim(), choices: Array.isArray(c.choices) ? c.choices.filter((o) => typeof o === 'string' && o.trim()) : undefined }))
      : [],
    questions: Array.isArray(raw.questions)
      ? raw.questions
          .filter((q) => typeof q?.text === 'string' && q.text.trim())
          .map((q) => ({
            text: q.text!.trim(),
            kind: asKind(q.kind),
            options: Array.isArray(q.options) ? q.options.filter((o) => typeof o === 'string') : undefined,
            label: typeof q.label === 'string' ? q.label.trim() : undefined,
            context: typeof q.context === 'string' ? q.context.trim() : undefined,
            followUps: typeof q.followUps === 'number' ? Math.max(0, Math.min(5, Math.round(q.followUps))) : undefined,
            scale: q.scale && typeof q.scale.max === 'number' ? { max: Math.max(2, Math.min(11, Math.round(q.scale.max))), lowLabel: str(q.scale.lowLabel, ''), highLabel: str(q.scale.highLabel, '') } : undefined,
            // The model names the field "context"; the question stores it as aiContext.
            stated: Array.isArray(q.stated) ? (q.stated as string[]).map((f) => (f === 'context' ? 'aiContext' : f)).filter((f): f is QuestionField => FIELDS.includes(f as QuestionField)) : [],
          }))
      : fallback.questions,
  }
}

/** Used when the AI service can't be reached: questions are the lines that end in a question mark; the goal is the researcher's own words. */
export function fallbackProposal(text: string, previous: Proposal | null): Proposal {
  const questions = text
    .split(/\n|(?<=\?)\s+/)
    .map((l) => l.replace(/^\s*(?:\d+[.)]|[-*•])\s*/, '').trim())
    .filter((l) => l.endsWith('?'))
    .map((q) => ({ text: q, kind: 'open-end' as QuestionKind }))
  const sentence = text.split(/(?<=[.!?])\s+/)[0]?.trim() ?? ''
  return {
    name: previous?.name ?? 'New research activity',
    goal: previous?.goal ?? (sentence ? sentence.replace(/^I want to /i, 'Understand ').replace(/\?$/, '.') : 'Describe what you are trying to learn.'),
    audience: previous?.audience ?? 'People who match your study criteria (an assumption: tell me who you want to hear from).',
    questions: previous?.questions.length ? previous.questions : questions,
    settings: previous?.settings ?? {},
    clarifications: [],
    intro: 'From what you shared, here’s the bigger picture I think you’re after:',
    outro: 'Let me know if I understood correctly, or ask me to make adjustments.',
  }
}

/** Asks the AI to turn the researcher's latest message (and file) into a proposal; falls back to a simple reading when it can't. */
export async function proposeActivity(message: string, file: IntakeFile | null, previous: Proposal | null): Promise<Proposal> {
  const fallback = fallbackProposal(message, previous)
  const parts: Part[] = []
  if (previous) parts.push({ text: `Previous understanding:\n${JSON.stringify(previous)}\n\nThe researcher's latest message:` })
  parts.push({ text: message || '(no text, only a file)' })
  if (file?.text) parts.push({ text: `\n\nAttached file "${file.name}":\n${file.text.slice(0, 30000)}` })
  else if (file?.inline) parts.push({ inlineData: file.inline }, { text: `\n\n(The attached file is "${file.name}".)` })
  else if (file) parts.push({ text: `\n\n(A file named "${file.name}" is attached, but its content can't be read.)` })
  try {
    const raw = await askJson<Partial<Proposal>>(SYSTEM, [{ role: 'user', parts }] as Content[])
    return normalize(raw, fallback)
  } catch (err) {
    console.error(err)
    return fallback
  }
}

/** What the AI moderator is told when neither the researcher nor the AI wrote anything for a question. */
export const defaultContext = (goal: string) => `Understand the respondent’s reasons and concrete examples behind their answer, in service of the research goal: ${goal}`

const DEFAULT_FOLLOW_UPS: Partial<Record<QuestionKind, number>> = { 'open-end': 2, 'screen-recording': 2 }

/** Builds the activity the researcher goes on to edit: their goal, audience and questions, with sensible defaults elsewhere. */
/** The high-impact settings the researcher confirmed in the chat before the activity was built. */
export interface ConfirmedSettings {
  language: string
  /** Only asked for an AI interview. */
  recordVideo?: boolean
}

export function buildActivity(proposal: Proposal, method: ResearchMethod, projectName: string, confirmed?: ConfirmedSettings): Activity {
  const base = seedActivityFor(method)
  const questions: Question[] = proposal.questions.map((q) => {
    const blank = blankQuestion(q.kind)
    const needsOptions = q.kind === 'select-one' || q.kind === 'select-multiple' || q.kind === 'ranking'
    const stated = new Set(q.stated ?? [])
    const label = q.label ?? ''
    // The context for the AI moderator is always filled; it is Inferred unless the researcher wrote it themselves.
    const inferred = FIELDS.filter((f) => !stated.has(f) && (f !== 'label' || label !== ''))
    return {
      ...blank,
      text: q.text,
      label,
      options: needsOptions ? (q.options?.length ? q.options : blank.options) : [],
      rating: q.kind === 'rating' && q.scale ? { max: q.scale.max, lowLabel: q.scale.lowLabel || blank.rating.lowLabel, highLabel: q.scale.highLabel || blank.rating.highLabel } : blank.rating,
      aiContext: q.context?.trim() || defaultContext(proposal.goal),
      followUps: q.followUps ?? DEFAULT_FOLLOW_UPS[q.kind] ?? 0,
      inferred,
    }
  })
  const config = METHODS[method].options
  const applies: Record<string, boolean> = { language: true, translateTo: true, recordVideo: config.recordVideo, randomizeOrder: config.randomizeOrder, oneAtATime: config.oneAtATime }
  const options: ActivityOptions = { ...DEFAULT_OPTIONS }
  const inferredOptions: (keyof ActivityOptions)[] = []
  for (const [key, setting] of Object.entries(proposal.settings) as [keyof ProposedSettings, ProposedSetting<unknown>][]) {
    if (!applies[key]) continue
    ;(options as unknown as Record<string, unknown>)[key] = setting.value
    if (!setting.stated) inferredOptions.push(key)
  }
  // What the researcher confirmed is their own decision: it is no longer Inferred.
  if (confirmed) {
    options.language = confirmed.language
    if (confirmed.recordVideo !== undefined) options.recordVideo = confirmed.recordVideo
    for (const key of ['language', 'recordVideo'] as const) {
      const at = inferredOptions.indexOf(key)
      if (at >= 0) inferredOptions.splice(at, 1)
    }
  }
  if (options.translateTo === options.language) options.translateTo = 'none'
  options.defaultLanguage = options.language
  return {
    ...base,
    id: `activity-${Date.now().toString(36)}`,
    name: proposal.name,
    projectName,
    goal: proposal.goal,
    audience: [],
    audienceDescription: proposal.audience,
    welcome: 'Thank you for joining this research activity! We will ask you a few questions about your experience.\n\nWe’re excited to hear your thoughts—have fun!',
    goodbye: 'Thank you for taking part! Your answers will help us a lot.\n\nWe really appreciate your time.',
    questions,
    consentForm: undefined,
    options,
    inferredOptions: inferredOptions.length ? inferredOptions : undefined,
    redirectUrl: '',
    collectInterest: false,
    updatedAt: new Date().toISOString(),
    status: 'draft',
  }
}
