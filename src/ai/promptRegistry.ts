import type { QuestionKind } from '../types'
import { varsOf } from '../../server/template'
import type { Tier } from './askJson'
import { BRIEF_SYSTEM } from './brief'
import { FIX_SYSTEM, SHORTEN_SYSTEM } from './fix'
import { IMPROVE_REPAIR, IMPROVE_SYSTEM } from './improve'
import { DOC_READ_TEMPLATE, INTAKE_TEMPLATE, NAME_SYSTEM, OPTIONS_SYSTEM, rankSystemFor, typeSystemFor } from './intake'
import { OBJECTIVES_SYSTEM } from './objectives'
import { POPULATE_REPAIR, POPULATE_SYSTEM } from './populate'
import { reviewSystemFor } from './review'
import { CHAT_TEMPLATE } from './tools'
import { COVERAGE_SYSTEM, MESSAGES_SYSTEM, REPEATS_SYSTEM, WORDING_BATCH_SYSTEM } from './wording'
import { TRANSLATE_TEMPLATE } from '../translate/engine'

/**
 * Every prompt the app sends to a model, with the slug it has in Braintrust. The templates are the ones the code uses (they are rendered by `server/template.ts`), so
 * the text pushed to Braintrust by `scripts/push-prompts.test.ts` is the text the code runs. From then on the prompts are managed in Braintrust: the server reads the
 * saved version by slug and renders it with the values the code gives (`vars`); the text in the code is the fallback when Braintrust cannot be reached or has no such prompt.
 * What stays in the code is the shape of the reply each parser expects (the `shape` value of Fix) and the values themselves.
 */
export interface PromptEntry {
  slug: string
  name: string
  /** Where it is used and what it produces, in a line, for the Braintrust prompt's description. */
  description: string
  /** The class of model it runs on (see server/braintrust.ts). */
  tier: Tier
  /** It asks for a JSON reply (the chat assistant answers in text and tools). */
  json: boolean
  /** Mustache text with {{{value}}} tags for what the code fills in. */
  template: string
}

/** Placeholders for the values the code fills in, so a template can be written from the functions that build the text. */
const tag = (name: string) => `{{{${name}}}}`

export const PROMPTS: PromptEntry[] = [
  { slug: 'chat-assistant', name: 'Chat assistant', description: 'The sidebar chat: system instruction for editing the activity with tools (src/ai/tools.ts).', tier: 'writing', json: false, template: CHAT_TEMPLATE },
  { slug: 'new-activity-intake', name: 'New activity (intake)', description: 'Reads the researcher\'s first message or file in the New activity chat into a proposal (src/ai/intake.ts).', tier: 'light', json: true, template: INTAKE_TEMPLATE },
  { slug: 'research-type-ranking', name: 'Research type ranking', description: 'Orders the research types by relevance and may propose a new one (src/ai/intake.ts).', tier: 'light', json: true, template: rankSystemFor(tag('types')) },
  { slug: 'research-type-choice', name: 'Research type choice', description: 'Chooses the one research type for a brief in Auto mode (src/ai/intake.ts).', tier: 'light', json: true, template: typeSystemFor(tag('types')) },
  { slug: 'study-naming', name: 'Study naming', description: 'Names a study nobody named (src/ai/intake.ts).', tier: 'light', json: true, template: NAME_SYSTEM },
  { slug: 'document-read', name: 'Document read', description: 'Reads an attached document for the name, goal, audience and objectives it does not state (src/ai/intake.ts).', tier: 'light', json: true, template: DOC_READ_TEMPLATE },
  { slug: 'answer-options', name: 'Answer options', description: 'Proposes options for choice questions that list none, in Auto mode (src/ai/intake.ts).', tier: 'light', json: true, template: OPTIONS_SYSTEM },
  { slug: 'brief-review', name: 'Brief review', description: 'Reviews the research goal and audience profile against the checklists (src/ai/brief.ts).', tier: 'light', json: true, template: BRIEF_SYSTEM },
  { slug: 'wording-review', name: 'Wording review (whole study)', description: 'Run quality check: wording notes, scope, Context for AI and one job per question, for every question marked REVIEW (src/ai/wording.ts).', tier: 'writing', json: true, template: WORDING_BATCH_SYSTEM },
  { slug: 'repeated-questions', name: 'Repeated questions', description: 'Finds questions that repeat an earlier one and same-topic questions (src/ai/wording.ts).', tier: 'light', json: true, template: REPEATS_SYSTEM },
  { slug: 'objective-coverage', name: 'Coverage of learning objectives', description: 'Reads the questions against the learning objectives (src/ai/wording.ts).', tier: 'light', json: true, template: COVERAGE_SYSTEM },
  { slug: 'welcome-goodbye-review', name: 'Welcome and goodbye review', description: 'Reviews the welcome and goodbye messages (src/ai/wording.ts).', tier: 'writing', json: true, template: MESSAGES_SYSTEM },
  { slug: 'fix', name: 'Fix', description: 'Rewrites one part of the activity so every listed note is resolved; the code adds the reply shape for that part (src/ai/fix.ts).', tier: 'writing', json: true, template: `${FIX_SYSTEM}\n${tag('shape')}` },
  { slug: 'shorten-interview', name: 'Shorten the interview', description: 'Lowers the probes of the lower-priority questions (src/ai/fix.ts).', tier: 'light', json: true, template: SHORTEN_SYSTEM },
  { slug: 'improve-content', name: 'Improve content', description: 'Improves the goal, objectives, questions and messages before the researcher lands (src/ai/improve.ts).', tier: 'writing', json: true, template: IMPROVE_SYSTEM },
  { slug: 'improve-repair', name: 'Improve content: repair', description: 'Rewrites the questions the built-in checks still mark after the first answer (src/ai/improve.ts).', tier: 'writing', json: true, template: IMPROVE_REPAIR },
  { slug: 'learning-objectives', name: 'Learning objectives', description: 'Writes the learning objectives and links each question to one (src/ai/objectives.ts).', tier: 'light', json: true, template: OBJECTIVES_SYSTEM },
  { slug: 'questions-from-type', name: 'Questions from a research type', description: 'Writes the questions of a blank study from its research type template (src/ai/populate.ts).', tier: 'writing', json: true, template: POPULATE_SYSTEM([tag('kinds')] as unknown as QuestionKind[]) },
  { slug: 'populate-repair', name: 'Questions from a research type: repair', description: 'Rewrites a written question the built-in checks would still mark (src/ai/populate.ts).', tier: 'writing', json: true, template: POPULATE_REPAIR },
  { slug: 'chat-quality-review', name: 'Chat quality review', description: 'The quality check in the chat: weak questions and one recommended question for each uncovered objective (src/ai/review.ts).', tier: 'writing', json: true, template: reviewSystemFor(tag('method'), tag('max_recommendations') as unknown as number, tag('kinds')) },
  { slug: 'translation-fallback', name: 'Translation fallback', description: 'Translates the pieces the free translation service could not (src/translate/engine.ts).', tier: 'light', json: true, template: TRANSLATE_TEMPLATE },
]

export const promptBySlug = (slug: string) => PROMPTS.find((p) => p.slug === slug)

/** The values a template takes, so the push can say what each prompt needs. */
export const promptVars = (entry: PromptEntry) => varsOf(entry.template)
