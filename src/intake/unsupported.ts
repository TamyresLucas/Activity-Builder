import type { Ask } from './system'
import { RATING_SIZES } from '../kindSwitch'

/** A grid ("for each of the following, rate…", a [matrix] label): a study has no grid question. */
export const GRID = /\[(?:matrix|grid)[^\]]*\]|\bgrid\b|\bmatrix\b|\bfor each of the following\b/i

type Read = { text: string; kind: string; scale?: { max: number }; grid?: boolean }

/**
 * Start from an idea: a question the researcher brought that the app can't build as written is asked about before the plan is written (Tamy, 2026-11-20): a grid can be built as several
 * single choice questions or removed; a scale with other than 3 or 5 points can be set to 5, made a single choice, or removed. The first such question is asked about; the assistant does
 * what the researcher picks. (Start from a file decides on its own and says so in the chat: `fitImported`.)
 */
export function unsupportedAsk(questions: Read[]): Ask['clarification'] | null {
  for (const [i, q] of questions.entries()) {
    const n = i + 1
    if (q.grid || GRID.test(q.text)) return { question: `Question ${n} is a grid, which a study can't have. How should I build it?`, choices: [{ label: 'Build as several Select one questions', description: 'One single choice question per row, with the same options.' }, { label: 'Remove from study' }] }
    if (q.kind === 'rating' && q.scale && !RATING_SIZES.includes(q.scale.max))
      return { question: `Question ${n} has ${[8, 11, 18].includes(q.scale.max) ? 'an' : 'a'} ${q.scale.max}-point scale, and a rating here has 3 or 5 points. How should I build it?`, choices: [{ label: 'Use a 5-point scale' }, { label: 'Make it a single choice question', description: `Keeps all ${q.scale.max} answers as options.` }, { label: 'Remove from study' }] }
  }
  return null
}
