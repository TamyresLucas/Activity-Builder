import { newId, seedActivityFor } from './data/seed'
import { goodbyeMessage, welcomeMessage } from './messages'
import { applyMethodSettings, type ResearchTypeId } from './researchTypes'
import { addInferredProfile, audienceTextFor } from './projectAudiences'
import { withFile } from './ai/attachedFile'
import { toQuestions } from './ai/intake'
import { filledObjectives, type ScratchPlan } from './scratchPlan'
import { fitName, type Activity } from './types'

/**
 * A study created from scratch (the "Create from scratch" card on the New study screen, Tamy and Zolin 2026-11-05): an AI interview with the name and research method the researcher gave and
 * nothing else of the sample: no questions, background or AI notes. Since 2026-11-09 (Tamy) the steps also take the research goal, learning objectives, audience profile and an imported
 * file, each optional (`brief`); what the researcher wrote is theirs, so nothing is tagged Inferred. Its settings follow the research method, and its welcome and goodbye are the
 * best-practice template for it, which the researcher can rewrite.
 */
export function blankActivity(name: string, researchType: ResearchTypeId, projectName: string, brief?: Partial<Omit<ScratchPlan, 'name' | 'researchType'>>): Activity {
  const base = seedActivityFor('ai-interview')
  const objectives = filledObjectives({ objectives: brief?.objectives ?? [] })
  // A new audience is kept as a profile of the project (as the AI-guided setup does), so the Summary's audience selection shows it.
  const audienceSelection = brief?.audienceSelection ?? (brief?.audience?.trim() ? addInferredProfile(brief.audience).id : undefined)
  const audienceDescription = audienceSelection ? audienceTextFor(audienceSelection) || brief?.audience?.trim() || '' : ''
  const created: Activity = {
    ...base,
    id: `activity-${newId()}`,
    name: fitName(name) || 'New research study',
    projectName,
    goal: brief?.goal?.trim() ?? '',
    audience: [],
    audienceSelection,
    audienceDescription,
    learningObjectives: objectives.length ? objectives.map((text) => ({ id: newId(), text })) : undefined,
    // The questions read from an imported file, as written (no link to an objective: the researcher may have changed the objectives since the file was read).
    questions: brief?.questions?.length ? toQuestions(brief.questions, brief.goal ?? '', 'ai-interview', 'as-written') : [],
    consentForm: undefined,
    researchType,
    inferredResearchType: undefined,
    options: applyMethodSettings(base.options, undefined, researchType, 'ai-interview'),
    handling: 'as-written',
    // An imported file: what the AI wrote because the file did not have it is tagged Inferred, the welcome and goodbye too (they are written from the template), so the researcher sees what to
    // check (Megan's usability test and the design review, 2026-11-18 and 2026-11-20).
    // A welcome or goodbye the file has is the researcher's, kept as written and not tagged (Lev's guide, 2026-12-08).
    inferred: brief?.file ? [...(brief.inferred ?? []), ...(brief.welcome?.trim() ? [] : (['welcome'] as const)), ...(brief.goodbye?.trim() ? [] : (['goodbye'] as const))] : undefined,
    importedFrom: brief?.file?.name,
    inferredOptions: undefined,
    aiGoal: undefined,
    improvements: undefined,
    suggestedChanges: undefined,
    backgroundContext: undefined,
    backgroundFiles: undefined,
    attachedFiles: brief?.file ? withFile(undefined, brief.file) : undefined,
    creationChat: undefined,
    messageReview: undefined,
    briefReview: undefined,
    coverageReview: undefined,
    redirectUrl: '',
    collectInterest: false,
    updatedAt: new Date().toISOString(),
    status: 'draft',
  }
  const welcome = welcomeMessage(created)
  const goodbye = goodbyeMessage(created)
  return { ...created, welcomeTitle: welcome.title, welcome: brief?.welcome?.trim() || welcome.body, goodbyeTitle: goodbye.title, goodbye: brief?.goodbye?.trim() || goodbye.body }
}
