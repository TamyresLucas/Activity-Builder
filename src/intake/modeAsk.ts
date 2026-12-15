import type { IntakeFile, IntakeMode } from '../ai/intake'
import { statesAsWritten } from './asWritten'
import { readMessage } from './system'
import { FEATURES } from '../features'

/** The two answers to the review of what the researcher brought; both build the study (Tamy, 2026-11-17: "Build with improvements", not "Improve it"). */
export const IMPROVE_IT = 'Build with improvements'
export const BUILD_IT_AS_IS = 'Build it as written'

/** What the chat says when the researcher brought something to build from. */
export const MODE_QUESTION = 'Should I build your study with improvements (fixing the wording and filling in what’s missing), or build it as written?'
/** What the chat says when the review of their questions could not be made (no model answered, even after a retry): the Improve my questions switch beside Build study is the choice
 *  (Tamy, 2026-11-28), so it says what each position does instead of asking the old question. */
export const REVIEW_UNAVAILABLE = FEATURES.studyPlanPanel
  ? 'I couldn’t check your questions just now. Keep Improve my questions on and I’ll fix the wording and fill in what’s missing as I build, or turn it off to keep them as written. Then click Build study.'
  : // Improve my questions is a button beside Build study without the Study Plan panel (first release; Tamy, 2026-12-15).
    'I couldn’t check your questions just now. Click Improve my questions and I’ll fix the wording and fill in what’s missing as I build, or Build study to keep them as written.'

/**
 * The first message brought content to build from (a list of questions in the text, or a file) and did not already say how to treat it. Only then is the researcher asked whether to improve it or
 * build it as written (user, 2026-11-02, from the Team Voyage design review: it replaces the Auto / Manual switch); a description of what to learn is not asked about.
 */
export const shouldAskMode = (text: string, file: IntakeFile | null): boolean =>
  !statesAsWritten(text) && !/\b(improve|review|polish|fix)\b/i.test(text) && bringsMaterial(text, file)

/**
 * The message brings content to build from, by rules: a file (or pasted text, which comes as one), or a list of at least two questions in its text. One line ending in "?" in an idea is the
 * research question, not a guide (Tamy, 2026-11-18: "Which brands do my customers prefer?" in a three-line idea was asked "How should I treat what you brought?"). The intake assistant
 * decides for typed text when it answers (`brought_content`); this is the fallback when it does not.
 */
export const bringsMaterial = (text: string, file: IntakeFile | null): boolean => !!file || readMessage(text).draft.questions.length >= 2

/**
 * "Improve it, or build it as written?" has something to ask about only when the plan holds questions of the researcher's own (Melanie, 2026-11-20). A file that is not a question list
 * leaves none (`isQuestionList`, Tamy 2026-11-23), so the chat never asks and the Study Plan keeps its Build study button.
 */
export const hasOwnQuestions = (proposal: { questions: { byAssistant?: boolean }[] } | null | undefined): boolean => !!proposal?.questions.some((q) => !q.byAssistant)

/** The name of the attachment a pasted block becomes, and its type badge. */
export { PASTED_NAME } from '../ai/attachedFile'
export const PASTED_TYPE = 'TEXT'

/** How long a paste must be to become a "Pasted text" chip: characters, or non-empty lines. */
export const PASTE_CHIP_CHARS = 600
export const PASTE_CHIP_LINES = 10

/**
 * A paste into the chat box long enough to become a "Pasted text" attachment, as Claude turns a long paste into a chip: 600 or more characters, or 10 or more non-empty lines. A shorter
 * paste stays in the box as text the researcher can read and edit (Kirsten's walkthrough, Tamy 2026-12-02; it was any 3 lines or 2 questions since 2026-11-18). The chat still reads the
 * questions in a typed message (`readMessage`).
 */
export const looksPasted = (text: string): boolean => {
  const t = text.trim()
  return t.length >= PASTE_CHIP_CHARS || t.split(/\r?\n/).filter((l) => l.trim()).length >= PASTE_CHIP_LINES
}

/** How the message itself says to treat what it brings ("build it as written", "improve these"), or null when it does not say. */
export const statedMode = (text: string): IntakeMode | null => (statesAsWritten(text) ? 'as-written' : /\b(improve|review|polish|fix)\b/i.test(text) ? 'review' : null)

/**
 * What the chat says once the plan is ready (nothing when the researcher just answered "Build with improvements / Build it as written", which builds it at once; Tamy, 2026-11-17): what the study will be built from, then that
 * they can add or change something here and click Build study, a button on the plan (Tamy, 2026-11-18; it was an option in the chat box, "Ready for me to build the study?", from
 * 2026-11-17). A typed yes still builds it (`readsReady`).
 */
/**
 * The last question before building (Jilleun, design review 2026-11-20), asked in the chat's own words since 2026-11-27 (Tamy: "show only in chat instead of displaying as option to
 * choose"): no "No, that’s everything" button. The researcher types what else matters, or clicks Build study.
 */
export const PLAN_READY_QUESTION = 'Is there anything else I should know, like the brand or the context?'

/** The plan is on screen beside the chat and the line before this one already says how many topics (`objectivesPicked`), so this doesn't repeat them (Tamy, 2026-11-28). */
/** A message's text without the plan-ready lines: the review of what they brought ends with its own next step (`previewClose`), so the two never stack (Tamy, 2026-11-28). */
export const withoutPlanReady = (text: string): string =>
  text
    .split('\n\n')
    .filter((p) => !p.startsWith('I have what I need to build your study') && !p.startsWith(PLAN_READY_QUESTION))
    .join('\n\n')

/** "I have what I need to build your study." is no longer said: it is a status, shown while the assistant works ("Checking I have what I need…", `thinkingLabel` in IntakeChat), not a line of its reply (Tamy, 2026-11-30). */
export const planReadyText = (_objectives: number): string => `${PLAN_READY_QUESTION} Tell me here, or click Build study whenever you’re ready.`

/** The words of the question once asked in the chat box when the plan was ready (2026-11-17 to 2026-11-18); `DRAFT_IT` is still read as a yes. */
export const READY_QUESTION = 'Ready for me to build the study?'
export const DRAFT_IT = 'Build the study'
export const ADD_OR_CHANGE = 'Add or change something'

/** A short typed yes to that question ("yes", "go ahead", "build it"): the study is built, as with the button. Anything longer is a change for the assistant. */
export const readsReady = (text: string): boolean => {
  const t = text.trim().replace(/[.!]+$/, '')
  return t === DRAFT_IT || (t.split(/\s+/).length <= 5 && /^(yes|yep|yeah|yup|sure|ok|okay|ready|go|go ahead|do it|let(?:'|’)?s go|let(?:'|’)?s do it|(draft|build)( it| the (interview|study))?|i(?:'|’)?m ready|sounds good|perfect)\b(?!.*\b(but|change|add|remove|except)\b)/i.test(t))
}

/** The reply without its call to action to click Build study: the plan is not shown yet, because the choice of how to build it comes first. */
export const withoutCallToAction = (text: string): string =>
  text
    .split(/\n{2,}/)
    // Line by line, so a list keeps its lines (Tamy, 2026-12-02).
    .map((p) =>
      p
        .split('\n')
        .map((line) => line.split(/(?<=[.!?])[ \t]+/).filter((sentence) => !/\bBuild study\b/i.test(sentence)).join(' ').trim())
        .filter(Boolean)
        .join('\n'),
    )
    .filter(Boolean)
    .join('\n\n')

/**
 * The reply without what it says about the next step ("A draft to review comes next", "click Build study"): the app says that itself when the plan shows (`planReadyText`) or asks a
 * question first, so the assistant's own line would be wrong or said twice (Tamy, 2026-11-16).
 */
export const withoutNextStep = (text: string): string =>
  withoutCallToAction(text)
    .split(/\n{2,}/)
    // Line by line, so a list keeps its lines (Tamy, 2026-12-02: structured replies; joining the sentences with spaces put the bullets on one line).
    .map((p) =>
      p
        .split('\n')
        .map((line) => line.split(/(?<=[.!?])[ \t]+/).filter((sentence) => !/\b(comes? next|next step|draft (to review|is coming|for you to review))\b/i.test(sentence)).join(' ').trim())
        .filter(Boolean)
        .join('\n'),
    )
    .filter(Boolean)
    .join('\n\n')

/** Whether a question the assistant asked is that same choice, in its own words ("Should I build your questions as written, or improve them first?"). */
export const asksMode = (question: string): boolean => /\bas (written|is)\b/i.test(question) && /\b(improv|review|polish)/i.test(question)

/** The answer to that question, read from what the researcher typed (the two buttons send the same words); null when it is neither. */
export function readModeReply(text: string): IntakeMode | null {
  const t = text.trim().replace(/[.!]+$/, '')
  if (!t) return null
  // The researcher keeps chatting while the two answers wait (Tamy, 2026-11-17), so only a short reply is an answer: "Can you reword question 3?" is a request, not "Build with improvements".
  if (t !== IMPROVE_IT && t !== BUILD_IT_AS_IS && (t.split(/\s+/).length > 5 || /\?$/.test(t) || /\b(question|q)\s*\d+/i.test(t))) return null
  if (t === IMPROVE_IT || t === 'Improve it' || /\b(improve|improvements?|review|polish|fix|better|rewrite|reword)\b/i.test(t)) return 'review'
  if (t === BUILD_IT_AS_IS || statesAsWritten(t) || /\b(as (written|is)|exactly|unchanged|don(?:'|’)t change)\b/i.test(t)) return 'as-written'
  return null
}

/**
 * Whether the chat may go on to the AI interview and the research method: a brief was drafted, no method is chosen yet, nothing is busy, and no question about the researcher's questions
 * (a rating scale, answer options) is still waiting for its answer, and the intake assistant is not still filling the plan (`incomplete`). Going on earlier asks the next question before the first one is answered.
 */
export const readyToChooseMode = (proposal: { clarifications: unknown[]; incomplete?: boolean } | null, method: unknown, building: boolean, status: string): boolean =>
  !!proposal && !method && !building && status === 'idle' && proposal.clarifications.length === 0 && !proposal.incomplete
