import { newId, seedActivityFor } from './data/seed'
import { goodbyeMessage, welcomeMessage } from './messages'
import { applyMethodSettings, type ResearchTypeId } from './researchTypes'
import { fitName, type Activity } from './types'

/**
 * A study created from scratch (the "Create from scratch" card on the New study screen, Tamy and Zolin 2026-11-05): an AI interview with the name and research method the researcher gave and
 * nothing else of the sample: no goal, audience, objectives, questions, background or AI notes. Its settings follow the research method, and its welcome and goodbye are the best-practice
 * template for it, which the researcher can rewrite.
 */
export function blankActivity(name: string, researchType: ResearchTypeId, projectName: string): Activity {
  const base = seedActivityFor('ai-interview')
  const created: Activity = {
    ...base,
    id: `activity-${newId()}`,
    name: fitName(name) || 'New research study',
    projectName,
    goal: '',
    audience: [],
    audienceSelection: undefined,
    audienceDescription: '',
    learningObjectives: undefined,
    questions: [],
    consentForm: undefined,
    researchType,
    inferredResearchType: undefined,
    options: applyMethodSettings(base.options, undefined, researchType, 'ai-interview'),
    handling: 'as-written',
    inferred: undefined,
    inferredOptions: undefined,
    aiGoal: undefined,
    improvements: undefined,
    suggestedChanges: undefined,
    backgroundContext: undefined,
    backgroundFiles: undefined,
    attachedFiles: undefined,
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
  return { ...created, welcomeTitle: welcome.title, welcome: welcome.body, goodbyeTitle: goodbye.title, goodbye: goodbye.body }
}
