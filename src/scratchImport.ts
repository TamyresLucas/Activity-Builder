import type { AttachedFile } from './ai/attachedFile'
import { inferFromDocument, type ProposedQuestion } from './ai/intake'
import { nameFromGoal, readMessage, statedBrief, stripGoalLabel } from './intake/system'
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
  /** The welcome and goodbye messages the file has, word for word. */
  welcome?: string
  goodbye?: string
}


const norm = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim()

/**
 * A grid's rows and columns as the file lays them out: the tab-separated lines right after its question (`docxXmlText` keeps a grid table that way), the first giving the columns (the
 * answers) and each next one a row (what is rated). Undefined when the file doesn't lay it out so (a grid written as prose, a PDF).
 */
export function gridTable(fileText: string, question: string): { rows: string[]; columns: string[] } | undefined {
  const lines = fileText.split('\n')
  const stem = norm(question).slice(0, 60)
  const at = lines.findIndex((l) => stem && norm(l).includes(stem))
  if (at < 0) return undefined
  const table: string[][] = []
  for (const line of lines.slice(at + 1)) {
    if (!line.includes('\t')) {
      if (!line.trim() && !table.length) continue
      break
    }
    table.push(line.split('\t').map((c) => c.trim()))
  }
  const [head, ...body] = table
  const columns = head?.slice(1).filter(Boolean) ?? []
  const rows = body.map((cells) => cells[0]).filter(Boolean)
  return columns.length >= 2 && rows.length >= 2 ? { rows, columns } : undefined
}

/** A grid row's own question: "each of the following" (or "each of these") gives way to the row; otherwise the row follows the question. */
function rowQuestion(stem: string, row: string): string {
  const item = /^\p{Lu}\p{Ll}/u.test(row) ? row.charAt(0).toLowerCase() + row.slice(1) : row
  const each = /\b(?:each of the following|each of these|the following|each)\b(?:\s+(?:items|aspects|statements|things|options))?/i
  if (each.test(stem)) return stem.replace(each, item).replace(/\s+([?.])/, '$1').replace(/\s*:\s*$/, '.')
  return `${stem.replace(/[?.:]\s*$/, '')}: ${row}?`
}

/**
 * The imported questions as the app can build them, with a note for each that changed (the 2026-11-20 huddle and design review: the AI makes the call on import and says in the chat what
 * it did). A scale the app cannot have (4, 7, 10 or 11 points, an NPS) becomes the nearest it can (3 or 5 points). A grid whose rows and columns the file lays out is split into one single
 * choice question per row, with the columns as its answers, and the chat asks whether to keep that (Tamy, 2026-11-23: on Start from a file the AI splits first and asks after; Start from an
 * idea asks first, `unsupportedAsk`); a grid it can't read that way stays one question and is pointed out.
 */
export function fitImported(questions: ProposedQuestion[], fileText = ''): { questions: ProposedQuestion[]; notes: string[] } {
  const notes: string[] = []
  const fitted: ProposedQuestion[] = []
  for (const q of questions) {
    const n = fitted.length + 1
    // A table laid out right under a question is a grid even when its wording doesn't say so ("Please rate each of the following:").
    const table = fileText ? gridTable(fileText, q.text) : undefined
    if (q.grid || GRID.test(q.text) || table) {
      if (table) {
        for (const row of table.rows) {
          const { grid: _grid, scale: _scale, ...rest } = q
          fitted.push({ ...rest, text: rowQuestion(q.text, row), kind: 'select-one', options: table.columns, label: row.slice(0, 40) })
        }
        notes.push(`Question ${n} was a grid, which a study can't have, so I split it into questions ${n} to ${n + table.rows.length - 1}, one per row, as Select one questions. Tell me if you'd rather keep it as one question or remove them.`)
        continue
      }
      notes.push(`Question ${n} looks like a grid, which a study can't have: I set it up as one ${q.kind === 'rating' ? 'rating' : q.kind === 'select-multiple' ? 'Select multiple' : q.kind === 'select-one' ? 'Select one' : 'open-ended'} question. Split it into one question per row if each row needs its own answer.`)
    }
    if (q.kind === 'rating' && q.scale && !RATING_SIZES.includes(q.scale.max)) {
      const max = q.scale.max <= 3 ? 3 : 5
      notes.push(`Question ${n} has ${[8, 11, 18].includes(q.scale.max) ? 'an' : 'a'} ${q.scale.max}-point scale; a rating here has 3 or 5 points, so I set it to ${max}. Check its end labels.`)
      fitted.push({ ...q, scale: { ...q.scale, max } })
      continue
    }
    fitted.push(q)
  }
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
  // A goal under its own heading ("Research goal" on a line, the paragraph under it) is stated too (Lev's guide, 2026-12-08: it was rewritten by the AI and tagged Inferred).
  const headed = statedBrief(file.text).goal
  const goal = headed || stripGoalLabel(raw.goal)
  // Only a labelled goal is the file stating its goal. Unlabelled prose ("We run Harbor Bean, … I want to understand why …") is background around the goal, so the AI writes the goal
  // from it (Tamy, 2026-11-12: the whole paragraph landed in the Research goal field); the rules' reading is kept for when no model answers.
  const stated = !!headed || goal !== raw.goal.trim()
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
  const fitted = fitImported(draft.questions, file.text)
  return { name: fitName(read.name), goal: read.goal.trim(), objectives: read.objectives.map((o) => o.trim()).filter(Boolean), audience: capitalized(read.audience.trim()), questions: fitted.questions, rulesOnly, written, notes: fitted.notes, ...(raw.welcome ? { welcome: raw.welcome } : {}), ...(raw.goodbye ? { goodbye: raw.goodbye } : {}) }
}
