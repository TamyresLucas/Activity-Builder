import type { Question, QuestionKind } from './types'

/** The scale sizes a rating question can have (as in its settings and the intake tools). */
export const RATING_SIZES = [3, 5]
const CHOICE: QuestionKind[] = ['select-one', 'select-multiple', 'ranking']

/**
 * What a question keeps when its type changes between the closed-ended types (Megan's usability test, 2026-11-18, and the 2026-11-20 huddle: switching a rating to a single choice left
 * two blank options, so the answers had to be typed again). A choice type keeps its options; one coming from a rating takes the scale as options (its low label, the middle points, its high
 * label). A rating coming from a choice question takes its first and last option as the ends, and the number of options as the size when it is one a rating can have.
 */
export function answersFor(question: Question, kind: QuestionKind): Pick<Question, 'options' | 'rating'> {
  const written = question.options.filter((o) => o.trim())
  if (CHOICE.includes(kind)) {
    if (written.length >= 2) return { options: question.options, rating: question.rating }
    if (question.kind === 'rating') {
      const { max, lowLabel, highLabel } = question.rating
      const middle = Array.from({ length: Math.max(0, max - 2) }, (_, i) => String(i + 2))
      return { options: [lowLabel || '1', ...middle, highLabel || String(max)], rating: question.rating }
    }
    return { options: question.options.length >= 2 ? question.options : ['', ''], rating: question.rating }
  }
  if (kind === 'rating' && CHOICE.includes(question.kind) && written.length >= 2) {
    const max = RATING_SIZES.includes(written.length) ? written.length : question.rating.max
    return { options: question.options, rating: { max, lowLabel: written[0], highLabel: written[written.length - 1] } }
  }
  return { options: question.options, rating: question.rating }
}
