import type { AttachedFile } from './ai/attachedFile'
import { inferFromDocument, inferResearchType, type ProposedQuestion } from './ai/intake'
import { briefSource, nameFromGoal, readMessage, stripGoalLabel } from './intake/system'
import { rankResearchTypes, type ResearchTypeId } from './researchTypes'
import { fitName } from './types'

/** What an imported file pre-fills in Create from scratch. */
export interface ImportReading {
  name: string
  goal: string
  objectives: string[]
  audience: string
  researchType?: ResearchTypeId
  questions: ProposedQuestion[]
  /** No model answered: only what the rules read is filled in. */
  rulesOnly: boolean
}

/** The AI calls, injectable for tests. */
export interface ImportAi {
  fromDocument: typeof inferFromDocument
  researchType: typeof inferResearchType
}

const DEFAULT_AI: ImportAi = { fromDocument: inferFromDocument, researchType: inferResearchType }

/**
 * Analyze, in Create from scratch (Tamy, 2026-11-09): the file is read once to pre-fill the details step. The rules read its questions, listed objectives, goal wording and audience
 * (`readMessage`, as the New study chat does), `document-read` writes the name, goal, audience and objectives the file does not state, and `research-type-choice` names the research method
 * (the rules rank them when no model answers). Nothing is changed until the researcher goes on, and every field stays editable.
 */
export async function analyzeImport(file: AttachedFile, ai: ImportAi = DEFAULT_AI, otherStudyNames: string[] = []): Promise<ImportReading> {
  const { draft: raw } = readMessage(file.text)
  // A document often labels its goal ("Research goal: …"): the label is not part of the goal (`nameFromGoal` drops it from the name too).
  const goal = stripGoalLabel(raw.goal)
  const draft = { ...raw, goal, name: goal ? nameFromGoal(goal) : raw.name }
  let rulesOnly = false
  let read: { name: string; goal: string; audience: string; objectives: string[] } = { name: draft.name, goal: draft.goal, audience: draft.audience, objectives: draft.objectives ?? [] }
  try {
    const doc = await ai.fromDocument({ name: file.name, type: file.type, text: file.text }, '', { goal: draft.goal, audience: draft.audience, objectives: draft.objectives, otherStudyNames })
    read = { name: doc.name || draft.name, goal: draft.goal || doc.goal, audience: draft.audience || doc.audience, objectives: draft.objectives?.length ? draft.objectives : doc.objectives }
  } catch {
    rulesOnly = true
  }
  const brief = briefSource({ ...draft, goal: read.goal, objectives: read.objectives }, file.text)
  let researchType: ResearchTypeId | undefined
  try {
    const named = (await ai.researchType(brief, 'ai-interview')).type
    researchType = named !== 'unknown' ? named : undefined
  } catch {
    rulesOnly = true
    researchType = rankResearchTypes(brief, 'ai-interview').find((id) => id !== 'unknown')
  }
  return { name: fitName(read.name), goal: read.goal.trim(), objectives: read.objectives.map((o) => o.trim()).filter(Boolean), audience: read.audience.trim(), researchType, questions: draft.questions, rulesOnly }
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
