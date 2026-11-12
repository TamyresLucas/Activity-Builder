import type { AttachedFile } from './ai/attachedFile'
import { inferFromDocument, rankResearchTypesWithAI, type ProposedQuestion } from './ai/intake'
import { briefSource, nameFromGoal, readMessage, stripGoalLabel } from './intake/system'
import { rankResearchTypes, type ResearchTypeId } from './researchTypes'
import { fitName } from './types'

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
}

/** The AI calls, injectable for tests. */
export interface ImportAi {
  fromDocument: typeof inferFromDocument
}

const DEFAULT_AI: ImportAi = { fromDocument: inferFromDocument }

/**
 * Analyze, in Create from scratch (Tamy, 2026-11-09): the file is read once to pre-fill the details step. The rules read its questions, listed objectives, goal wording and audience
 * (`readMessage`, as the New study chat does) and `document-read` writes the name, goal, audience and objectives the file does not state. The research method is not picked here: the
 * method step ranks the methods from what the researcher confirmed (`rankMethods`). Nothing is changed until the researcher goes on, and every field stays editable.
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
  return { name: fitName(read.name), goal: read.goal.trim(), objectives: read.objectives.map((o) => o.trim()).filter(Boolean), audience: capitalized(read.audience.trim()), questions: draft.questions, rulesOnly }
}

/** What the objectives step starts with: the objectives the AI drafted, or none when no model answered. */
export interface DraftedObjectives {
  objectives: string[]
  rulesOnly: boolean
}

/**
 * The learning objectives for the objectives step (Tamy, 2026-11-09): once the researcher confirms the research goal and audience profile and clicks Next, `document-read` reads them as
 * Already known with the imported file (or, with no file, the goal and audience themselves, as the New study chat does with `briefSource`) and writes only the objectives. With no model the
 * step starts empty and says so.
 */
export async function draftObjectives(plan: { goal: string; audience: string; file?: AttachedFile; questions?: ProposedQuestion[] }, ai: Pick<ImportAi, 'fromDocument'> = DEFAULT_AI): Promise<DraftedObjectives> {
  const brief = plan.file ?? { name: '', type: 'text/plain', text: briefSource({ ...readMessage('').draft, goal: plan.goal, questions: plan.questions ?? [] }, `Research goal: ${plan.goal}\nAudience: ${plan.audience}`) }
  try {
    const read = await ai.fromDocument(brief, '', { goal: plan.goal, audience: plan.audience })
    return { objectives: read.objectives.map((o) => o.trim()).filter(Boolean), rulesOnly: false }
  } catch {
    return { objectives: [], rulesOnly: true }
  }
}

/** The research methods the method step offers: at most three, most relevant first, with the AI's one-line reason for the first. */
export interface MethodPicks {
  ids: ResearchTypeId[]
  /** Why the first one fits, when the AI said so. */
  reason?: string
  /** The first one is a real recommendation (the AI or the rules ranked it), not only the Custom way out. */
  recommended: boolean
  rulesOnly: boolean
}

/** The most methods the step shows (Tamy, 2026-11-09: "the top 3 research methods for that study, no more than that"). */
export const MAX_METHOD_PICKS = 3

/**
 * The top research methods for the method step (Tamy, 2026-11-09), from everything the researcher confirmed: name, research goal, audience profile, learning objectives and the file's
 * questions. `research-type-ranking` orders the AI interview templates that clearly fit; the rules ranking (`rankResearchTypes`) fills what it leaves, and Custom (a general open-ended
 * interview) completes the list when fewer than three fit. With no model, the rules ranking alone.
 */
export async function rankMethods(plan: { name: string; goal: string; audience: string; objectives: string[]; questions?: ProposedQuestion[] }, ai: { rank: typeof rankResearchTypesWithAI } = { rank: rankResearchTypesWithAI }): Promise<MethodPicks> {
  const objectives = plan.objectives.map((o) => o.trim()).filter(Boolean)
  const brief = [
    `Study name: ${plan.name.trim()}`,
    `Research goal: ${plan.goal.trim()}`,
    `Audience profile: ${plan.audience.trim()}`,
    objectives.length ? `Learning objectives:\n${objectives.map((o, i) => `${i + 1}. ${o}`).join('\n')}` : '',
    plan.questions?.length ? `Questions:\n${plan.questions.map((q, i) => `${i + 1}. ${q.text}`).join('\n')}` : '',
  ].filter(Boolean).join('\n\n')
  let order: ResearchTypeId[] = []
  let reason: string | undefined
  let rulesOnly = false
  try {
    const ranked = await ai.rank(brief, 'ai-interview')
    order = ranked.order
    reason = ranked.reason
  } catch {
    rulesOnly = true
  }
  // The rules read only what the researcher wrote, not the labels ("Study name:" would read as Naming Testing).
  const written = [plan.name, plan.goal, plan.audience, ...objectives, ...(plan.questions ?? []).map((q) => q.text)].join('\n')
  const fits = [...new Set([...order, ...rankResearchTypes(written, 'ai-interview')])].filter((id) => id !== 'unknown').slice(0, MAX_METHOD_PICKS)
  const ids = fits.length < MAX_METHOD_PICKS ? [...fits, 'unknown' as ResearchTypeId] : fits
  return { ids, ...(reason && order[0] && order[0] === ids[0] ? { reason } : {}), recommended: fits.length > 0, rulesOnly }
}
