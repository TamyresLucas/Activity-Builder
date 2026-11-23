/**
 * Whether an attached file or pasted text is a question list to build from: a discussion guide, or a document that clearly lists interview questions for respondents (Tamy, 2026-11-23).
 * A brief, concepts, stimulus, notes or a list of research questions ("Why do customers churn?") is not: Start from an idea then runs as if the researcher brought no questions, with no
 * "improve or build as written" and the Study Plan's Build study button. The intake assistant decides (`question_list` on update_plan); this is the rules' reading when it doesn't say or
 * no model answers.
 */

/** A document that names itself a guide or questionnaire, or numbers its questions as one does. */
const GUIDE = /\b(?:discussion|interview|moderator(?:'s)?|conversation)\s+guide\b|\bquestionnaire\b|\bsurvey questions\b|\binterview questions\b|^\s*(?:Q\s?\d+|Question\s+\d+)\s*[.:)-]/im

/** A question asked of the respondent: it ends with a question mark and speaks to them ("you", "your"). */
const RESPONDENT_QUESTION = /\b(?:you|your|yours|you've|you're|you'd)\b[^\n]*\?\s*$/i

/** Rules: at least one question speaks to the respondent, and a guide's heading or numbering is there or at least half its questions do (research questions speak about people). */
export function isQuestionList(text: string): boolean {
  const lines = text.split('\n').map((l) => l.trim())
  const questions = lines.filter((l) => l.endsWith('?')).length
  const asked = lines.filter((l) => RESPONDENT_QUESTION.test(l)).length
  return asked >= 1 && (GUIDE.test(text) || asked * 2 >= questions)
}
