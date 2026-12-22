import type { QuestionType } from '@discuss-ds/ui'
import type { ResearchTypeId } from './researchTypes'

/** Matches the design system's QuestionType so icons/nav items map 1:1. Ranking is out of scope (Tamy, 2026-12-14), so it isn't one. */
export type QuestionKind =
  | 'open-end'
  | 'select-one'
  | 'select-multiple'
  | 'rating'
  | 'screen-recording'
  | 'upload-video'
  | 'upload-photo'
  | 'upload-document'

export const QUESTION_KIND_LABELS: Record<QuestionKind, string> = {
  'open-end': 'Open end',
  'select-one': 'Select one',
  'select-multiple': 'Select multiple',
  rating: 'Rating scale',
  'screen-recording': 'Screen recording',
  'upload-video': 'Video',
  'upload-photo': 'Photo',
  'upload-document': 'PDF, PPTX, or DOCX',
}


/** How the activity is run; its name titles the summary card. */
export type ResearchMethod = 'ai-interview' | 'live-interview' | 'self-paced'

export const RESEARCH_METHOD_LABELS: Record<ResearchMethod, string> = {
  'ai-interview': 'AI interview',
  'live-interview': 'Live interview',
  'self-paced': 'Self-paced study',
}

export interface RatingConfig {
  max: number
  lowLabel: string
  highLabel: string
}

/** Question settings the AI can fill in from its own understanding (and tag as Inferred); `text` says the AI wrote the question itself, so a change to it is a minor one. */
export type QuestionField = 'label' | 'kind' | 'followUps' | 'aiContext' | 'text'

export interface Question {
  id: string
  kind: QuestionKind
  /** Text shown to respondents. */
  text: string
  /** Internal label, not seen by respondents. */
  label: string
  /** Choices for select-one / select-multiple. */
  options: string[]
  rating: RatingConfig
  /** Live interview: minutes allotted to this question. */
  minutes: number
  /** Max AI follow-up questions. */
  followUps: number
  /** Briefing for the AI moderator. */
  aiContext: string
  stimulus?: Stimulus
  /** Settings the AI set without being asked directly; each tag goes away once the researcher changes that setting. */
  inferred?: QuestionField[]
  /** An AI note about the question's quality (not an error); cleared when the question text is edited. */
  qualityNote?: string
  /** The AI's suggested rewording, offered with the note; the researcher decides whether to apply it. */
  qualitySuggestion?: string
  /** The header of that note's card: what to change and what it gains, written by the AI. */
  qualityTitle?: string
  /** The exact words of the question text that note is about, and what to write instead for just those words (so the note can sit on them). */
  qualityQuote?: string
  qualityReplacement?: string
  /** A note from the activity-level quality check (the first check, Run quality check); kept apart from `qualityNote`, which the per-question wording check rewrites, so neither erases the other. Cleared when the question text is edited. */
  reviewNote?: string
  /** The chat review's note was matched to this question by the words the AI echoed for it. A note saved without it may sit on the wrong question (an older review could be off by one) and is dropped when the activity is opened. */
  reviewVerified?: boolean
  reviewSuggestion?: string
  reviewTitle?: string
  /** The exact words of the question text that note is about, and what to write instead for just those words (so the note can sit on them). */
  reviewQuote?: string
  reviewReplacement?: string
  /** The AI found this question asks the same thing as an earlier one (`key` is that question's wording at the time); it stands only while neither question's wording changes. */
  repeatOf?: { id: string; key: string; note: string; /** The one question that replaces both, written when the AI found the overlap, so combining needs no AI. */ combined?: string }
  /** AI notes about confusing or badly written answer options (`index` is 0-based); each goes once its option text changes. */
  optionNotes?: { index: number; option: string; note: string; title?: string; quote?: string; replacement?: string; suggestion?: string; kind?: 'confusing' | 'engagement' }[]
  /** Whether the AI's note on the question text is about confusing wording (a medium issue) or a way to engage this audience better (a low-impact recommendation). */
  qualityKind?: 'confusing' | 'engagement'
  /** The AI's note on the Context for AI (too generic to guide probing, a script, or nothing about what a good answer holds) and its rewritten context; cleared when the context is edited. */
  contextNote?: string
  contextSuggestion?: string
  /** The AI's note that the question has no single focus (what it mixes), and the focus it could have in one line; cleared when the question text is edited. */
  focusNote?: string
  focusSuggestion?: string
  /** The learning objective this question serves (an id in `Activity.learningObjectives`); cleared when that objective is removed. */
  objectiveId?: string
  /** The AI found this question builds on a topic an earlier one may already have drawn out (not a repeat): that question (`key` is its wording at the time), the shared topic, and this question reworded to invite new detail. Stands only while neither question's wording changes. */
  topicOverlap?: { id: string; key: string; note: string; suggestion?: string }
  /** The AI's note that the question seems to address neither the research goal nor the audience profile; cleared when the question text is edited. */
  scopeNote?: string
  /** Screen recording only: optional link respondents are given (e.g. to a recording tool). */
  url?: string
  /** Select one or select multiple: each respondent sees the answer options in a random order (Zolin, 2026-11-20). */
  randomizeChoices?: boolean
  /** Video upload only: the longest video respondents may send, in minutes (one of `VIDEO_LENGTHS`); unset means `DEFAULT_VIDEO_MINUTES`. */
  videoMinutes?: number
  /** Screen recording only: the instructions under the task (the question text is the short task), a paragraph like the welcome message's. Unset means `DEFAULT_TASK_INSTRUCTIONS`; an empty string means none (Tamy, 2026-12-18). */
  instructions?: string
  /** Open-ended, in a study that records video and allows phones: respondents on a phone may switch to the back camera to show something (Zolin and Tamy, 2026-12-18). */
  cameraFlip?: boolean
}

/**
 * An image or video shown with a question. `url` is a data URL (images) or an object URL (an uploaded video, made from the file kept in this browser
 * under `local`, src/videoStore.ts). A YouTube video (Tamy, 2026-12-18) has `youtube`; its `name` is the video's title, `size` its length ('' when unknown) and `url` its thumbnail.
 */
export interface Stimulus {
  name: string
  size: string
  kind: 'image' | 'video'
  url?: string
  youtube?: { id: string; start?: number; seconds?: number }
  /** An uploaded video's key in this browser's video store (Tamy, 2026-12-22): the file stays with the study, and goes when browser data is cleared. */
  local?: string
  /** What the AI moderator says when it shows the stimulus. */
  caption?: string
}

/** Activity-level options shown in the Activity Settings sidebar. Which ones apply depends on the research method. */
export interface ActivityOptions {
  /** Language the activity is written in, and the one respondents see it translated into ('none' for no translation). */
  language: string
  translateTo: string
  /** The language respondents see first when the activity exists in more than one. */
  defaultLanguage: string
  /** ISO date-time the activity closes, or '' for no end date. */
  endDate: string
  limitRespondents: boolean
  respondentLimit: number
  /** AI interview: the interviewer's voice, and whether respondents are recorded on video. */
  voice: string
  recordVideo: boolean
  /** AI interview and self-paced: ask the questions in a random order. */
  randomizeOrder: boolean
  /** Self-paced: respondents see one question at a time. */
  oneAtATime: boolean
  /** Respondents sign a consent form before they start (Tamy, 2026-12-01: a setting under Respondent experience; the forms themselves are added to the project). */
  requireConsent: boolean
  /** Which of the project's consent forms they sign (`PROJECT_CONSENT_FORMS`), preselected when consent is switched on. */
  consentFormId: string
  /** AI interview: devices respondents can use. */
  computer: boolean
  mobile: boolean
  /** Self-paced: a label shown beside the activity's name ('none' for no label). */
  label: string
}

/** The consent form attached to an activity: its file name and, for an image, a thumbnail data URL. */
export interface ConsentForm {
  name: string
  url?: string
}

/** The respondent-facing text of one question in another language. Anything missing falls back to the written language. */
export interface QuestionTranslation {
  text?: string
  /** Same number of options, in the same order, as the question itself. */
  options?: string[]
  lowLabel?: string
  highLabel?: string
}

/** The respondent-facing text of an activity in another language (machine-translated, then edited by the researcher). Structure and settings are never translated: they are shared. */
export interface Translation {
  welcomeTitle?: string
  welcome?: string
  goodbyeTitle?: string
  goodbye?: string
  /** The consent form for this language: each language has its own (none until one is attached). */
  consentForm?: ConsentForm
  /** By question id. */
  questions: Record<string, QuestionTranslation>
  /** The written-language text each part was translated from, so only what has changed since is translated again. */
  sources?: Record<string, string>
  /** Parts the researcher edited by hand in this translation: never overwritten by a new translation. */
  edited?: string[]
}

/** The AI's notes on the research goal and the audience profile, checked against the built-in checklist (`src/quality/brief.ts`). They stand while `key` matches the goal, audience and method they were made for. */
export interface BriefReview {
  key: string
  goal?: { practice: string; note: string; suggestion?: string }
  audience?: { practice: string; note: string; suggestion?: string }
}

/** The AI's recommendations for the welcome and goodbye headers and paragraphs: wording that suits the research goal and audience. They stand while `key` matches the text and goal they were made for. */
export interface MessageReview {
  key: string
  welcomeTitle?: { note: string; title?: string; suggestion?: string }
  welcome?: { note: string; title?: string; suggestion?: string }
  goodbyeTitle?: { note: string; title?: string; suggestion?: string }
  goodbye?: { note: string; title?: string; suggestion?: string }
}

/** One message of the conversation that led to an activity being built, as it is kept with the activity (dates as text, so it can be saved). */
export interface CreationMessage {
  id: string
  role: 'user' | 'ai'
  text: string
  at: string
  file?: { name: string; type: string }
  /** The research goal and audience profile the AI proposed, shown under its text. */
  proposal?: { goal: string; audience: string; audienceSelection?: string; objectives?: string[] }
  /** Text shown after the goal and audience cards. */
  after?: string
}

/** The parts of the brief the AI can write for the researcher and that carry an Inferred tag until they confirm or rewrite them. */
/** The parts of the brief the AI can write (and tag Inferred). The audience profile is one of them for now (decided 2026-11-02): there are no project settings yet to inherit its options from. */
export type BriefField = 'goal' | 'objectives' | 'audience'

/** Everything of the study the AI can write and the researcher can confirm or edit: the parts of the brief and the two messages. */
export type InferredField = BriefField | 'welcome' | 'goodbye' | 'background'

/** What the AI found when it read the questions against the learning objectives: the objectives no question covers (by meaning, whatever the questions are linked to). `key` is what it read; it stands while that is unchanged. */
export interface CoverageReview {
  key: string
  gaps: { objectiveId: string; note: string; question?: string }[]
  /** An objective with more questions than it needs: two of them (in the order they come) that one question could replace, and that question. */
  combine?: { objectiveId: string; questionIds: [string, string]; note: string; question?: string }[]
  /** An objective that holds several objectives typed on one line: the objectives it should be split into, and why. */
  split?: { objectiveId: string; parts: string[]; note?: string }[]
  /** An objective that does not follow research design best practice, as the researcher wrote it, and the objective rewritten so it does. */
  wording?: { objectiveId: string; note: string; suggestion: string }[]
  /** For each question that served no objective when the AI read the study: the objective it serves, or null when it serves none (it is outside the study). Applied to the questions as the review lands. */
  assignments?: { questionId: string; objectiveId: string | null; /** When it serves none: one short sentence on why it is outside the study, from the learning objectives. */ note?: string }[]
}

/** What the AI improved in Auto mode: the researcher's own words, the improved text now in the activity (the tag shows only while the text is still this one) and why, in a few words. */
export interface Improvement {
  original: string
  improved: string
  reason: string
}

/** How big an improvement is: a minor one keeps what the item asks or says (spelling, a clearer word); a major one changes it. When unsure it is major. */
export type ChangeSize = 'minor' | 'major'

/**
 * An improvement the AI suggests and the researcher has not answered yet. Nothing is changed until they say so (in the chat); `key` says what it changes: `goal`, `objectives`, `welcome`, `goodbye`,
 * `q:<question id>:text`, `q:<question id>:options`, `q:<question id>:guidance` (the researcher's guidance for the AI moderator, Tamy 2026-12-08), `combine:<earlier id>:<later id>` (the later question is joined into the earlier one, which takes the combined wording),
 * `split:<question id>` (a question that asks two things becomes two: `improved` holds both, one per line) or `q:<question id>:focus` (a text with several questions keeps one, and the
 * others go in `probe`, for the moderator to ask as follow-ups; Tamy, 2026-11-10: nothing the researcher asked is dropped).
 */
export interface SuggestedChange {
  id: string
  key: string
  /** What the researcher sees it called: "Question 2", "Research goal", "Welcome message" … */
  label: string
  original: string
  improved: string
  reason: string
  size: ChangeSize
  /** `focus` only: the questions taken out of the text, added to the question's Context for AI so the moderator still asks them. */
  probe?: string
}

/** One thing the study sets out to learn (a sentence that starts with a verb: understand, identify, compare …). */
export interface LearningObjective {
  id: string
  text: string
}

export const MIN_OBJECTIVE_LENGTH = 10
export const MAX_OBJECTIVE_LENGTH = 200
export const MAX_OBJECTIVES = 5
/** A study has at least two learning objectives (user, 2026-10-28): one is a restatement of the goal. */
export const MIN_OBJECTIVES = 2
/** The rule on how many learning objectives the AI defines, as the prompts say it: at least two, never more than the maximum. */
export const OBJECTIVE_COUNT_RULE = `at least two and no more than ${MAX_OBJECTIVES}, never a single one (when the study seems to have one aim, split it into its main parts, for example what drives it and what should change as a result; when more topics come up, group related ones under one objective instead of adding another)`

/** The learning objectives of an activity (none for one saved before they existed). */
export const objectivesOf = (a: { learningObjectives?: LearningObjective[] }): LearningObjective[] => a.learningObjectives ?? []

/**
 * A question can go (combined into an earlier one, dropped as off the subject or as a repeat) only while every learning objective it serves keeps another question: a build must never end with an
 * objective nothing asks about (Zolin's log review, 2026-11-19: 4 of 12 builds lost the only question for an objective).
 */
export function canRemove(a: { learningObjectives?: LearningObjective[] }, questions: Question[], id: string, gone: ReadonlySet<string> = new Set()): boolean {
  const q = questions.find((x) => x.id === id)
  if (!q?.objectiveId || !objectivesOf(a).some((o) => o.id === q.objectiveId)) return true
  return questions.some((x) => x.id !== id && !gone.has(x.id) && x.objectiveId === q.objectiveId)
}

export interface Activity {
  id: string
  name: string
  /** When the researcher set the study as completed from the Overview's More menu (`studyStatus`); unset while it is a Draft or Published. */
  completedAt?: string
  /**
   * The version last published (Publish in the top bar or the Overview's More menu, Tamy 2026-12-14): when, its number, and its content (`contentKey`). Unset while the study is a Draft
   * that was never published. Edits after it make a draft version (`draftVersion`) that respondents don't get until it is published.
   */
  published?: { at: string; version: number; content: string }
  projectName: string
  /** Header of the welcome card; `welcome` is its paragraph. */
  options: ActivityOptions
  /** No longer set (2026-11-25: a screen recording question no longer switches Mobile off); kept so older saves still read. */
  mobileOffForRecording?: boolean
  /** The conversation that led to this activity being built: it opens the activity's chat. Kept with the activity; reconstructed for activities that were not made in the New activity chat. */
  creationChat?: CreationMessage[]
  /** Built by the AI from the New study chat: the study's content as it was built (`contentKey`), so Review study waits until something in it changes (`untouchedSinceBuild`). */
  builtContent?: string
  /** Options the AI set from its own understanding rather than because the researcher asked; cleared per option when edited. */
  inferredOptions?: (keyof ActivityOptions)[]
  /** The research goal and audience profile the AI wrote (from the questions or a document) because the researcher didn't; each tag goes once that text is edited or confirmed. */
  /** The research goal exactly as the AI wrote it when the study was created (not set when the researcher wrote the goal): brief-review is skipped at creation while the goal is still this text. */
  aiGoal?: string
  /** What the AI wrote that the researcher has neither edited nor confirmed (a thumbs up): the goal, the audience profile, the learning objectives and the welcome and goodbye messages. A change to any of them is a minor one. */
  inferred?: InferredField[]
  /** The file a study was imported from (Start from a file, 2026-11-20): its Inferred tags show in the builder for what the file did not have. */
  importedFrom?: string
  /**
   * What the AI (or the app's template) wrote and nobody has edited since, whether or not it is still tagged Inferred (objectives picked from the AI's draft are the researcher's choice, untagged,
   * but still the AI's words). The quality check's AI review skips it: it was written to the same criteria (Tamy, 2026-11-12). An edit takes the field out.
   */
  aiWritten?: InferredField[]
  /** The content the AI improved in Auto mode, by field (`goal`, `objectives`, `welcome`, `goodbye`, `q:<question id>:text`, `q:<question id>:options`): shown as an Inferred tag with the original and a way back. */
  improvements?: Record<string, Improvement>
  /** The improvements the AI suggested for what the researcher wrote and that wait for their answer in the chat (see `SuggestedChange`). */
  suggestedChanges?: SuggestedChange[]
  /** Shown above the welcome message once attached; not movable. */
  consentForm?: ConsentForm
  /** Live interview: minutes allotted to the welcome and goodbye messages. */
  welcomeMinutes: number
  goodbyeMinutes: number
  /** Goodbye settings: send respondents to `redirectUrl` instead of showing the goodbye message. */
  redirectUrl: string
  /** Goodbye settings (AI interview): ask respondents whether they would join a future live interview. */
  collectInterest: boolean
  welcomeTitle: string
  welcome: string
  /** Header of the goodbye card, shown after the last question; `goodbye` is its paragraph. */
  goodbyeTitle: string
  goodbye: string
  goal: string
  /** Links, material wording, stimuli count, task length and device the setup assistant wrote (`StudyDetails`). */
  studyDetails?: StudyDetails
  /** What the study sets out to learn, in the order the interview covers it: one or several (a study has one research goal). Each question points to the one it serves (`Question.objectiveId`). Unset means none. */
  learningObjectives?: LearningObjective[]
  audience: string[]
  /** Who the study addresses: 'all' for every audience profile of the project, or the id of one (`src/projectAudiences.ts`). Unset for a study whose audience was written as text before profiles. */
  audienceSelection?: string
  /** The audience as text, for the AI to read: the selected profile or profiles' text, kept in step with `audienceSelection` (or the text a study was made with). */
  audienceDescription: string
  /** Background context the researcher typed for the whole study (the AI reads it as context for every question), and the documents they uploaded with it. */
  backgroundContext?: string
  backgroundFiles?: { name: string; type: string; text?: string }[]
  /** The files attached in the chat that made the study or in its builder chat, with the text read from them (up to 20,000 characters each): the assistants get them as `Attached file` sections on every turn, so a document can be referred to long after it was attached. Not part of the background context, so a file is never sent twice. */
  attachedFiles?: { name: string; type: string; text: string }[]
  /** The AI's recommendations for the welcome and goodbye messages. */
  messageReview?: MessageReview
  /** The AI's notes on the research goal and the audience profile. */
  briefReview?: BriefReview
  /** The AI's reading of whether the questions cover every learning objective (Run quality check). */
  coverageReview?: CoverageReview
  /** The chat's quality review (chat-quality-review) as it was read for the study as it is now (`key`, `chatReviewKey`): Run quality check reuses it instead of asking again (Tamy, 2026-11-12). */
  chatReview?: { key: string; issues: import('./ai/review').QualityIssue[]; recommendations: import('./ai/review').Recommendation[] }
  /** The `coverageKey` the AI could not read the questions against the objectives for (no model answered): only then does the rule-based note for an objective with no linked question show. */
  coverageFailedKey?: string
  questions: Question[]
  /** Keys of the quality findings the researcher dismissed (see src/quality). A key includes a hash of the text it is about, so a dismissal ends when that text changes. */
  dismissed?: string[]
  /** AI interview: the kind of study this is (concept, ad, packaging, usability …, or 'unknown'), which sets suited and excluded question types and the device restriction. Unset when none was found. */
  researchType?: ResearchTypeId
  /** The type was chosen by the AI (or by rules) rather than by the researcher; the tag goes once they confirm or change it. */
  inferredResearchType?: boolean
  /** How the activity's questions and messages were supplied: 'as-written' (Manual: the researcher's own text is kept exactly, so errors about its wording don't block launch) or 'review' (Auto). Unset means 'review'. */
  handling?: 'as-written' | 'review'
  /** The respondent-facing text in other languages, by language code (see `Translation`). */
  translations?: Record<string, Translation>
  /** ISO timestamp of the last edit. */
  updatedAt: string
  status: 'draft' | 'published'
  method: ResearchMethod
}

/**
 * Question text: at least 20 characters (enough for a question that stands on its own; "Why?" is too short to probe) and at most 4,000
 * (SurveyMonkey's published cap). Past 200 characters the text drops to the regular body style with a recommendation: a question that long
 * tires respondents. The quality check flags a spoken question over 35 words too.
 */
export const MIN_QUESTION_LENGTH = 20
export const RECOMMENDED_QUESTION_LENGTH = 200
export const MAX_QUESTION_LENGTH = 4000
/** Answer option text: at least 1 character, at most 250 (SurveyMonkey caps row choices at 250 and column choices at 100). */
export const MIN_OPTION_LENGTH = 1
export const MAX_OPTION_LENGTH = 250
export const MAX_CAPTION_LENGTH = 2000
export const MAX_LABEL_LENGTH = 100
export const MAX_CONTEXT_LENGTH = 2000
export const MAX_FOLLOW_UPS = 5
/** Probes a new open-ended question starts with, in the blank card and in the creation chat. */
export const DEFAULT_FOLLOW_UPS = 2
/** The welcome screen may be up to 2,000 characters and the exit (goodbye) message up to 800 (Tamy and Zolin, 2026-11-05; they were 4,000 from 2026-11-04, and 500 and 800 before). */
export const MAX_INTRODUCTION_LENGTH = 2000
export const MAX_EXIT_LENGTH = 800
/**
 * The length the welcome the app writes itself stays within, whatever the limit the researcher may type up to. 900 since the "Before you start:" instructions joined it
 * (design review, 2026-12-18); 500 before.
 */
export const WRITTEN_WELCOME_LENGTH = 900
/** The activity's name: 3 to 50 characters (spaces at the ends don't count). */
export const NAME_LENGTH = { min: 3, max: 50 }
/** A name as it may be saved: spaces tidied and, when too long, cut at a word. Empty when it is then too short (the caller keeps the name it had). */
export function fitName(name: string): string {
  const tidy = name.replace(/\s+/g, ' ').trim()
  const head = tidy.slice(0, NAME_LENGTH.max)
  const lastSpace = head.lastIndexOf(' ')
  // Cut at a word when there is one to cut at; a single very long word is simply cut.
  const cut = tidy.length <= NAME_LENGTH.max ? tidy : tidy[NAME_LENGTH.max] === ' ' || lastSpace < NAME_LENGTH.min ? head.trimEnd() : head.slice(0, lastSpace)
  return cut.length >= NAME_LENGTH.min ? cut : ''
}
/** Most answer choices a question can have. */
export const MAX_CHOICES = 20
/** A choice question needs at least this many options to pick from. */
export const MIN_CHOICES = 2

/** The longest video a respondent may upload, in minutes: the choices, and the one used until the researcher picks another. */
export const VIDEO_LENGTHS = [1, 2, 3, 5, 10]
export const DEFAULT_VIDEO_MINUTES = 3
/** The time limits a screen recording task can have, in minutes (Tamy, 2026-12-17, from the research-tool comparison). */
/** What a new screen recording task tells respondents under the task, until the researcher rewrites it. */
export const DEFAULT_TASK_INSTRUCTIONS = 'Go through it as you normally would, and talk through what you look at and what you think as you go. There are no right or wrong answers: we are testing the site, not you.'

/** A screen recording task's instructions: its own, else the default. */
export const taskInstructions = (q: { instructions?: string }): string => q.instructions ?? DEFAULT_TASK_INSTRUCTIONS


export const videoMinutesOf = (q: Pick<Question, 'videoMinutes'>) => q.videoMinutes ?? DEFAULT_VIDEO_MINUTES

/** Question types where the respondent uploads a file. */
export const UPLOAD_KINDS: QuestionKind[] = ['upload-video', 'upload-photo', 'upload-document']
export const isUploadKind = (kind: QuestionKind) => UPLOAD_KINDS.includes(kind)

/** The design system's question-type icon for a kind: every kind has its own, a video file, an image and a document file for the three uploads. */
export const iconType = (kind: QuestionKind): QuestionType => kind

/**
 * Study details the questions depend on, as the setup assistant writes them (Zolin's item 3, built by Tamy's go-ahead on 2026-11-16): before, they sat in the research goal's last sentence and were
 * lost when the goal was edited or reworded. The Study Plan shows them and questions-from-type reads them as their own lines.
 */
export interface StudyDetails {
  /** Every link respondents open during the interview (the site, app or prototype): a screen recording question's link. */
  links?: string[]
  /**
   * Links respondents are given at the end (an incentive, a follow-up survey, more information), each with what it is for: they go in the goodbye message. The assistant says where each
   * link goes (Tamy, 2026-12-04: "AI needs to identify where links should go").
   */
  goodbyeLinks?: { url: string; label?: string }[]
  /** The exact wording of what is tested (taglines, names, messages). */
  material?: string[]
  /** How many images or videos are shown. */
  stimuli?: number
  /** How long the task on the site or prototype takes, in minutes (not the interview's length). */
  taskMinutes?: number
  /** The device the study needs: desktop for screen recording, mobile to flip the camera. */
  device?: 'any' | 'desktop' | 'mobile'
  /** Anything else the researcher said matters: the brand, the context, a constraint (Tamy, 2026-11-27; no longer shown since the Study details step was removed, Tamy 2026-12-04: the assistant still reads it). */
  context?: string[]
}

export const hasStudyDetails = (d?: StudyDetails): d is StudyDetails => !!d && (!!d.links?.length || !!d.goodbyeLinks?.length || !!d.material?.length || !!d.stimuli || !!d.taskMinutes || (!!d.device && d.device !== 'any') || !!d.context?.length)

/** The study details as lines: what the Study Plan lists and what questions-from-type reads. */
export function studyDetailLines(d?: StudyDetails): string[] {
  if (!d) return []
  return [
    ...(d.links?.length ? [`Links: ${d.links.join(', ')}`] : []),
    ...(d.goodbyeLinks?.length ? [`Links in the goodbye message: ${d.goodbyeLinks.map((l) => (l.label ? `${l.label}: ${l.url}` : l.url)).join(', ')}`] : []),
    ...(d.material?.length ? [`Material to test, word for word: ${d.material.map((m) => `"${m}"`).join('; ')}`] : []),
    ...(d.stimuli ? [`Images or videos shown: ${d.stimuli}`] : []),
    ...(d.taskMinutes ? [`Task length: about ${d.taskMinutes} minutes`] : []),
    ...(d.device && d.device !== 'any' ? [`Device: ${d.device}`] : []),
    ...(d.context ?? []),
  ]
}
