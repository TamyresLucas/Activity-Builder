import type { Question } from './types'

/** An answer that stays last when the options are shuffled ("None of these", "Other", "Don't know"). */
const STAYS_LAST = /^(none\b|other\b|don.?t know|not sure|prefer not)/i
/** A choice question with Randomize choices, its options shuffled as one respondent would see them; the catch-all answers stay last. */
export function shuffledFor(question: Question, random: () => number = Math.random): Question {
  if (!question.randomizeChoices || (question.kind !== 'select-one' && question.kind !== 'select-multiple')) return question
  const moving = question.options.filter((o) => !STAYS_LAST.test(o.trim()))
  for (let i = moving.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[moving[i], moving[j]] = [moving[j], moving[i]]
  }
  return { ...question, options: [...moving, ...question.options.filter((o) => STAYS_LAST.test(o.trim()))] }
}
