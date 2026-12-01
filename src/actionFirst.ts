/** Verbs a note's action starts with ("Reword it so…", "Rephrase the ranges…", "Remove this question."). */
const ACTION = /^(Add|Allow|Ask|Avoid|Change|Clarify|Combine|Convert|Cut|Delete|Describe|Drop|Ensure|Explain|Focus|Give|Group|Include|Keep|Link|Lower|Make|Merge|Move|Name|Reduce|Rephrase|Replace|Remove|Reword|Rewrite|Say|Set|Shorten|Specify|Split|State|Tell|Turn|Use|Write)\b/

/**
 * A review note with its recommended action first, then why (Tamy, 2026-12-01: "the recommended action should be displayed first, then the relevance", for every note): the sentences that
 * say what to do move ahead of the ones that explain it, each keeping its order. A note with no such sentence, or that already starts with one, is unchanged.
 */
export function actionFirst(note: string): string {
  const sentences = note.trim().split(/(?<=[.!?])\s+(?=[A-Z“‘"'])/)
  if (sentences.length < 2 || ACTION.test(sentences[0])) return note.trim()
  const actions = sentences.filter((s) => ACTION.test(s))
  if (!actions.length) return note.trim()
  return [...actions, ...sentences.filter((s) => !ACTION.test(s))].join(' ')
}
