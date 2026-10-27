import { isDemographic } from '../quality/demographics'
import { embedTexts, cosine, type Embedder } from '../semantic'
import { wordingKey, type WordingReview } from './wording'
import type { Question } from '../types'

/**
 * What the wording review can still say when no AI model can answer: the three judgements that are about meaning and not about patterns, read with a small sentence-embedding model
 * (see `src/semantic.ts`): the question asks the same thing as an earlier one, two answer options mean nearly the same, the question has nothing to do with the research goal or
 * the audience. They are recommendations with no rewording (the AI writes those). The thresholds are conservative: a miss is fine, a false alarm is not.
 */

/**
 * Measured on this model: unrelated questions score 0.0 to 0.2 against each other, questions that share a topic but ask different things 0.4 to 0.65, real paraphrases 0.4 to 0.75
 * (the two ranges overlap, so only the closest ones are safe to call a repeat). Near-synonym options score 0.7 to 0.9 and distinct ones stay under 0.55. A question about something else
 * scores 0.0 or less against the goal, a valid screening question ("What is your age group?") 0.1 or more against the goal or the audience.
 */
/** Two questions closer than this ask the same thing, even in different words. */
export const SAME_QUESTION = 0.7
/** Two answer options closer than this mean nearly the same ("Cost" and "Price"). */
export const SAME_OPTION = 0.7
/** A question whose closeness to both the goal and the audience stays under this is about something else. */
export const OFF_TOPIC = 0.06

const MIN_WORDS_FOR_SCOPE = 4

export async function localWordingReview(
  context: { goal: string; audience: string },
  question: Pick<Question, 'text' | 'options' | 'kind'>,
  earlier: Pick<Question, 'id' | 'text' | 'options' | 'kind'>[],
  embed: Embedder = embedTexts,
): Promise<WordingReview | null> {
  const choice = question.kind !== 'open-end' && question.options.filter((o) => o.trim()).length >= 2
  const options = choice ? question.options.map((o) => o.trim()) : []
  const texts = [question.text, ...earlier.map((q) => q.text), ...options, context.goal, context.audience]
  const vectors = await embed(texts.map((t) => t.trim() || ' '))
  if (!vectors) return null
  const at = (i: number) => vectors[i]
  const review: WordingReview = { options: [] }

  // The same thing asked before.
  let best = { index: -1, score: 0 }
  earlier.forEach((_, i) => {
    const score = cosine(at(0), at(1 + i))
    if (score > best.score) best = { index: i, score }
  })
  if (best.index >= 0 && best.score >= SAME_QUESTION) review.repeatOf = { id: earlier[best.index].id, key: wordingKey(earlier[best.index]), note: 'both ask for essentially the same information.' }

  // Two options that mean nearly the same: the second is noted.
  const base = 1 + earlier.length
  for (let j = 1; j < options.length; j++) {
    if (!options[j]) continue
    const twin = options.slice(0, j).findIndex((o, i) => o && cosine(at(base + i), at(base + j)) >= SAME_OPTION)
    if (twin >= 0) review.options.push({ index: j, option: question.options[j], note: `‘${options[j]}’ means nearly the same as ‘${options[twin]}’: merge them into one, or reword so each is distinct.`, kind: 'confusing' })
  }

  // Nothing to do with what the study is about, or who it is for.
  const goal = at(base + options.length)
  const audience = at(base + options.length + 1)
  const related = [context.goal.trim() ? cosine(at(0), goal) : 1, context.audience.trim() ? cosine(at(0), audience) : 1]
  if (question.text.trim().split(/\s+/).length >= MIN_WORDS_FOR_SCOPE && !isDemographic(question.text) && Math.max(...related) < OFF_TOPIC) review.scope = { note: 'It asks about something unrelated to your research goal and your audience profile.' }

  return review
}
