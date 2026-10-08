import type { QuestionType } from '@discuss-ds/ui'

/** Matches the design system's QuestionType so icons/nav items map 1:1. */
export type QuestionKind =
  | 'open-end'
  | 'select-one'
  | 'select-multiple'
  | 'ranking'
  | 'rating'
  | 'screen-recording'
  | 'upload-video'
  | 'upload-photo'
  | 'upload-document'

export const QUESTION_KIND_LABELS: Record<QuestionKind, string> = {
  'open-end': 'Open end',
  'select-one': 'Single choice',
  'select-multiple': 'Multiple choice',
  ranking: 'Ranking',
  rating: 'Rating scale',
  'screen-recording': 'Screen recording',
  'upload-video': 'Video',
  'upload-photo': 'Photo',
  'upload-document': 'PDF, PPTX, or DOCX',
}

/** How the activity is run; its name titles the summary card. */
export type ResearchMethod = 'ai-interview' | 'live-interview' | 'self-paced'

export const RESEARCH_METHOD_LABELS: Record<ResearchMethod, string> = {
  'ai-interview': 'AI Interview',
  'live-interview': 'Live Interview',
  'self-paced': 'Self-Paced',
}

export interface RatingConfig {
  max: number
  lowLabel: string
  highLabel: string
}

export interface Question {
  id: string
  kind: QuestionKind
  /** Text shown to respondents. */
  text: string
  /** Internal label, not seen by respondents. */
  label: string
  /** Choices for select-one / select-multiple / ranking. */
  options: string[]
  rating: RatingConfig
  /** Live interview: minutes allotted to this question. */
  minutes: number
  /** Max AI follow-up questions. */
  followUps: number
  /** Briefing for the AI moderator. */
  aiContext: string
  stimulus?: Stimulus
  /** Screen recording only: optional link respondents are given (e.g. to a recording tool). */
  url?: string
}

/** An image or video shown with a question. `url` is a data URL (images) or a session-only object URL (videos). */
export interface Stimulus {
  name: string
  size: string
  kind: 'image' | 'video'
  url?: string
  /** What the AI moderator says when it shows the stimulus. */
  caption?: string
}

/** The consent form attached to an activity: its file name and, for an image, a thumbnail data URL. */
export interface ConsentForm {
  name: string
  url?: string
}

export interface Activity {
  id: string
  name: string
  projectName: string
  /** Header of the welcome card; `welcome` is its paragraph. */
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
  audience: string[]
  audienceDescription: string
  questions: Question[]
  /** ISO timestamp of the last edit. */
  updatedAt: string
  status: 'draft' | 'published'
  method: ResearchMethod
}

export const MAX_QUESTION_LENGTH = 2000
export const MAX_CAPTION_LENGTH = 2000
export const MAX_LABEL_LENGTH = 100
export const MAX_CONTEXT_LENGTH = 2000
export const MAX_FOLLOW_UPS = 5
/** Most answer choices a question can have. */
export const MAX_CHOICES = 20

/** Question types where the respondent uploads a file. */
export const UPLOAD_KINDS: QuestionKind[] = ['upload-video', 'upload-photo', 'upload-document']
export const isUploadKind = (kind: QuestionKind) => UPLOAD_KINDS.includes(kind)

/** The design system's question-type icon for a kind (all upload kinds share one). */
export const iconType = (kind: QuestionKind): QuestionType => (isUploadKind(kind) ? 'upload' : (kind as Exclude<QuestionKind, 'upload-video' | 'upload-photo' | 'upload-document'>))
