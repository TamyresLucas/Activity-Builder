import type { AttachedFile } from './ai/attachedFile'
import { inferFromDocument, type ProposedQuestion } from './ai/intake'
import { nameFromGoal, readMessage, stripGoalLabel } from './intake/system'
import { fitName, type BriefField } from './types'
import { RATING_SIZES } from './kindSwitch'
import { GRID } from './intake/unsupported'

/** A field that starts a sentence-like box: "regular customers who…" (read from a "Who:" line) shows as "Regular customers who…". */
const capitalized = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

/** What an imported file pre-fills in Create from scratch. */
export interface ImportReading {
  name: string
  goal: string
  objectives: string[]
  audience: string
  questions: ProposedQuestion[]
  /** No model answered: only what the rules read is filled in. */
  rulesOnly: boolean
  /** The brief fields the AI wrote because the file did not state them. */
  written: BriefField[]
  /** What could not be built exactly as the file has it, one sentence each, for the chat's recap. */
  notes: string[]
}


/**
 * The imported questions as the app can build them, with a note for each that changed (the 2026-11-20 huddle and design review: the AI makes the call on import and says in the chat what
 * it did). A scale the app cannot have (4, 7, 10 or 11 points, an NPS) becomes the nearest it can (3 or 5 points); a grid stays one question and is pointed out.
 */
export function fitImported(questions: ProposedQuestion[]): { questions: ProposedQuestion[]; notes: string[] } {
  const notes: string[] = []
  const fitted = questions.map((q, i) => {
    const n = i + 1
    if (q.grid || GRID.test(q.text)) notes.push(`Question ${n} looks like a grid, which a study can't have: I set it up as one ${q.kind === 'rating' ? 'rating' : q.kind === 'select-multiple' ? 'multiple choice' : q.kind === 'select-one' ? 'single choice' : 'open-ended'} question. Split it into one question per row if each row needs its own answer.`)
    if (q.kind === 'rating' && q.scale && !RATING_SIZES.includes(q.scale.max)) {
      const max = q.scale.max <= 3 ? 3 : 5
      notes.push(`Question ${n} has ${[8, 11, 18].includes(q.scale.max) ? 'an' : 'a'} ${q.scale.max}-point scale; a rating here has 3 or 5 points, so I set it to ${max}. Check its end labels.`)
      return { ...q, scale: { ...q.scale, max } }
    }
    return q
  })
  return { questions: fitted, notes }
}

/** The AI calls, injectable for tests. */
export interface ImportAi {
  fromDocument: typeof inferFromDocument
}

const DEFAULT_AI: ImportAi = { fromDocument: inferFromDocument }

/**
 * The reading of an imported file in Create from scratch (Tamy, 2026-11-09; run when the researcher clicks Create study since 2026-11-12): the rules read its questions, listed objectives, goal
 * wording and audience (`readMessage`, as the New study chat does) and `document-read` writes the name, goal, audience and objectives the file does not state. The name, goal and audience
 * fill the fields the researcher left empty; the objectives and questions go straight into the study when they click Build study. No research method is picked.
 */
export async function analyzeImport(file: AttachedFile, ai: ImportAi = DEFAULT_AI, otherStudyNames: string[] = []): Promise<ImportReading> {
  const { draft: raw } = readMessage(file.text)
  // A document often labels its goal ("Research goal: …"): the label is not part of the goal (`nameFromGoal` drops it from the name too).
  const goal = stripGoalLabel(raw.goal)
  // Only a labelled goal is the file stating its goal. Unlabelled prose ("We run Harbor Bean, … I want to understand why …") is background around the goal, so the AI writes the goal
  // from it (Tamy, 2026-11-12: the whole paragraph landed in the Research goal field); the rules' reading is kept for when no model answers.
  const stated = goal !== raw.goal.trim()
  const draft = { ...raw, goal, name: goal ? nameFromGoal(goal) : raw.name }
  let rulesOnly = false
  let read: { name: string; goal: string; audience: string; objectives: string[] } = { name: draft.name, goal: draft.goal, audience: draft.audience, objectives: draft.objectives ?? [] }
  try {
    const doc = await ai.fromDocument({ name: file.name, type: file.type, text: file.text }, '', { goal: stated ? draft.goal : '', audience: draft.audience, objectives: draft.objectives, otherStudyNames })
    read = { name: doc.name || draft.name, goal: stated ? draft.goal : doc.goal || draft.goal, audience: draft.audience || doc.audience, objectives: draft.objectives?.length ? draft.objectives : doc.objectives }
  } catch {
    rulesOnly = true
  }
  // What the file did not state and the AI wrote: tagged Inferred in the study (the researcher's own words are not).
  const written: BriefField[] = rulesOnly ? [] : [...(!stated && read.goal.trim() ? (['goal'] as const) : []), ...(!draft.audience.trim() && read.audience.trim() ? (['audience'] as const) : []), ...(!draft.objectives?.length && read.objectives.length ? (['objectives'] as const) : [])]
  const fitted = fitImported(draft.questions)
  return { name: fitName(read.name), goal: read.goal.trim(), objectives: read.objectives.map((o) => o.trim()).filter(Boolean), audience: capitalized(read.audience.trim()), questions: fitted.questions, rulesOnly, written, notes: fitted.notes }
}
