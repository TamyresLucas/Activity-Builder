/**
 * Whether the researcher's own words already say what they want to learn. Then "What do you want to learn with this study?" is not asked: they just told us, and asking again reads as not
 * listening (Zolin and Tamy, 2026-11-16). It is asked only when what to learn was worked out by the AI: a document or questions with no stated aim, a vague topic, or a request to brainstorm or
 * draft questions. The setup assistant says which with `learning_stated` on update_plan; this rule is the fallback when it does not say, and the only check when no model answers.
 */
const LEARN_VERBS = '(learn|understand|know|find out|figure out|explore|discover|uncover|see|hear|measure|test|validate|evaluate|assess|compare|identify|gauge|get a sense of|get feedback on)'
const PATTERNS: RegExp[] = [
  // "I want to understand why…", "we need to find out whether…", "I'm trying to learn…", "our aim is to measure…"
  new RegExp(`\\b(i|we|i'?d|we'?d|i'?m|we'?re|the team|my team|my client|the client)( (really|also|mainly|mostly|just))? (want|wants|need|needs|would like|'d like|like|hope|hoping|trying|looking|aim|aiming|plan|planning|are trying|am trying|are looking|am looking) to ${LEARN_VERBS}\\b`),
  new RegExp(`\\b(goal|aim|objective|purpose|point) (of (this|the) (study|research|interview)s? )?(is|was|will be) to ${LEARN_VERBS}\\b`),
  new RegExp(`\\b(help|helps) (me|us) ${LEARN_VERBS}\\b`),
  // Labelled sections: "Research goal:", "Learning objectives:", "Objectives:", "What we want to learn:"
  /(^|\n)\s*(research goals?|study goals?|goals?|learning objectives?|objectives?|research questions|what (we|i) want to (learn|know|find out))\s*[:\-–]/,
  // "Understand why…", "Find out whether…" written as the request itself, at the start of a line
  /(^|\n)\s*(-|•|\d+[.)])?\s*(understand|find out|learn|explore|identify|measure|evaluate|assess|compare) (why|how|what|whether|if|which|where|when|who)\b/,
]

const norm = (text: string) => text.toLowerCase().replace(/[’‘]/g, "'")

export const statesWhatToLearn = (text: string): boolean => {
  const t = norm(text)
  return !!t.trim() && PATTERNS.some((p) => p.test(t))
}
