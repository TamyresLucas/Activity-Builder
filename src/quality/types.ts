/** The three kinds of feedback. Errors stop an activity from launching; content mistakes and quality issues only lower the score. */
export type Category = 'error' | 'content' | 'quality'

/**
 * How firmly a finding is held against launch: Blocking stops it (the rule is an error); Warning is a content or quality issue of high or medium impact
 * (review it); Advisory is a low-impact suggestion. Warnings and advisories never stop launch.
 */
export type Severity = 'blocking' | 'warning' | 'advisory'

/** How much an open issue deducts from the quality score. Errors have no impact level; each open one deducts like a high-impact issue. */
export type Impact = 'high' | 'medium' | 'low' | 'none'

/** Which control fixes a finding: the "Edit" action opens it. */
export type FixTarget = 'text' | 'options' | 'scale' | 'probes' | 'context' | 'kind' | 'goal' | 'audience' | 'welcome' | 'goodbye' | 'structure' | 'objectives'

/** A change the researcher can approve with one click; it is never applied without them. */
export interface Suggestion {
  field: 'text' | 'followUps' | 'goal' | 'audience' | 'welcome' | 'goodbye' | 'welcomeTitle' | 'goodbyeTitle' | 'option' | 'context' | 'objective'
  value: string | number
  /** `option` only: the 0-based position of the answer option to replace. */
  index?: number
  /** What applying it does, for the button: "Add a question mark", "Set follow-ups to 0". */
  label: string
}

export interface Finding {
  /** The rule's id from the spec: ERR-2, CNT-6, QLT-9 … (ERR-K is the question type not offered by the method). */
  rule: string
  category: Category
  impact: Impact
  /** Derived from the category and impact (see `severityOf`), except that an error about text the researcher supplied as written is only a Warning. */
  severity: Severity
  /** A question id, or 'welcome', 'goodbye', 'goal', 'audience' or 'interview' (the activity as a whole). */
  target: string
  /** A very short first sentence that sums the finding up ("All capitals.", "Placeholder text."); the message shows it in the label style, then the headline and detail. */
  summary: string
  /** One short sentence naming the exact text at fault, in quotes. */
  headline: string
  detail?: string
  suggestion?: Suggestion
  fix: FixTarget
  /** Welcome and goodbye messages: whether the finding is about the header or the paragraph. Findings about the same part share one recommendation on the card. */
  part?: 'title' | 'body'
  /** A repeated or overlapping question: the id of the other question the finding is about. */
  related?: string
  /** Answer options: the 0-based position of the option the finding is about, so each option gets its own message on the card. */
  option?: number
  /** A question the AI recommends adding (for a learning objective no question covers): shown as a recommendation to create, like the ones in the chat, and linked to the objective in `related`. */
  addQuestion?: { text: string }
  /**
   * The exact words of the question text (or of the answer option `option`) the finding is about, and what to write instead when that is known. When the words are
   * still in the text they are underlined there, with the message in a card on them (Dismiss, and Apply when there is a replacement), and the finding is not also listed under the question.
   */
  inline?: { text: string; replacement?: string; primary?: boolean; /** What the card on the words says, when it is not the finding's headline and detail (a long note moved off the list reads in full here). */ message?: string; /** Applying it on the text runs the finding's fix (it changes more than these words: splitting a question into two) instead of replacing the words. */ fixOnApply?: boolean }
  /** Stable id of this finding on this text: `rule|target|hash`. A dismissal is remembered by key, so it ends when the text changes (the PRD says it should last for the activity: a known difference). */
  key: string
  /**
   * Not shown on the question's card or in the Outline (Tamy, 2026-11-16: no error for a question that is still empty): an empty question text, an empty answer option, and "add at least 2
   * options" while the options are there but empty. They still count toward launch, so a study never goes live with an empty question.
   */
  unlisted?: boolean
}

export type Band = 'high' | 'medium' | 'low'

export interface Report {
  /** Open findings (not dismissed), errors first, then by impact. */
  findings: Finding[]
  /** Findings the researcher dismissed, still matching their text. */
  dismissed: Finding[]
  /** Open findings of each target (a question id, 'welcome', 'goodbye', 'goal', 'audience' or 'interview'). */
  byTarget: Record<string, Finding[]>
  /** The number of open Blocking findings. */
  errors: number
  /** Open findings of each severity. */
  bySeverity: Record<Severity, number>
  /** Open findings that are not Blocking, by impact. */
  byImpact: Record<'high' | 'medium' | 'low', number>
  /** 0 to 100. */
  score: number
  band: Band
  /** The message for the band. */
  message: string
  /** No open Blocking findings: the activity could launch. */
  canLaunch: boolean
}
