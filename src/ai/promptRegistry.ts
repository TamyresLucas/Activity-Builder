import type { QuestionKind } from '../types'
import { varsOf } from '../../server/template'
import type { Tier } from './askJson'
import { BRIEF_SYSTEM } from './brief'
import { FIX_SYSTEM, SHORTEN_SYSTEM } from './fix'
import { IMPROVE_REPAIR, IMPROVE_SYSTEM } from './improve'
import { INTAKE_AGENT_TEMPLATE } from './intakeAgent'
import { CONVERSE_SYSTEM, DOC_READ_TEMPLATE, INTAKE_TEMPLATE, NAME_SYSTEM, clarifySystemFor, OPTIONS_SYSTEM, rankSystemFor, typeSystemFor } from './intake'
import { OBJECTIVES_SYSTEM } from './objectives'
import { POPULATE_REPAIR, POPULATE_SYSTEM } from './populate'
import { reviewSystemFor } from './review'
import { CHAT_TEMPLATE } from './tools'
import { COVERAGE_SYSTEM, MESSAGES_SYSTEM, REPEATS_SYSTEM, WORDING_BATCH_SYSTEM } from './wording'
import { TRANSLATE_TEMPLATE } from '../translate/engine'
import { PLATFORM_FACTS_TEMPLATE } from './platformFacts'
import { REVISE_STEP_TEMPLATE } from './reviseStep'
import { BACKGROUND_WRITE_TEMPLATE } from './writeBackground'
import { BACKGROUND_REVIEW_TEMPLATE } from './backgroundReview'
import { VIDEO_LEAD_IN_SYSTEM } from './videoLeadIn'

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
  /** Reply fields the parser reads that the code's template does not spell out (the saved text added them): the checks warn when a Braintrust edit stops mentioning them. */
  alsoReads?: string[]
}

/** Placeholders for the values the code fills in, so a template can be written from the functions that build the text. */
const tag = (name: string) => `{{{${name}}}}`

export const PROMPTS: PromptEntry[] = [
  { slug: 'chat-assistant', name: 'Chat assistant', description: 'The sidebar chat: system instruction for editing the study with tools (src/ai/tools.ts).', tier: 'writing', json: false, template: CHAT_TEMPLATE },
  { slug: 'new-activity-intake', name: 'New study (intake)', description: 'Reads the researcher\'s first message or file in the New study chat into a proposal (src/ai/intake.ts).', tier: 'light', json: true, template: INTAKE_TEMPLATE, alsoReads: ['inferred'] },
  { slug: 'intake-clarify', name: 'Clarifying questions (intake)', description: 'Decides whether a vague first message is enough to draft the research goal, audience profile and learning objectives, or asks the one question to ask next (src/ai/intake.ts).', tier: 'light', json: true, template: clarifySystemFor(tag('asked')) },
  { slug: 'intake-agent', name: 'Study plan assistant (intake)', description: 'The New study chat: an assistant with tools that fills the study plan (goal, audience, objectives, questions) in any order while it talks with the researcher (src/ai/intakeAgent.ts).', tier: 'writing', json: false, template: INTAKE_AGENT_TEMPLATE },
  { slug: 'intake-conversation', name: 'Conversation (intake)', description: 'Reads whether a message in the New study chat answers the step it is on or talks to the assistant (a question, ideas, brainstorming), and replies when it talks (src/ai/intake.ts).', tier: 'writing', json: true, template: CONVERSE_SYSTEM },
  { slug: 'research-type-ranking', name: 'Research method ranking', description: 'Orders the research methods by relevance and may propose a new one (src/ai/intake.ts).', tier: 'light', json: true, template: rankSystemFor(tag('types')) },
  { slug: 'research-type-choice', name: 'Research method choice', description: 'Chooses the one research method for a brief in Auto mode (src/ai/intake.ts).', tier: 'light', json: true, template: typeSystemFor(tag('types')) },
  { slug: 'study-naming', name: 'Study naming', description: 'Names a study nobody named (src/ai/intake.ts).', tier: 'light', json: true, template: NAME_SYSTEM },
  { slug: 'document-read', name: 'Document read', description: 'Reads an attached document for the name, goal, audience and objectives it does not state (src/ai/intake.ts).', tier: 'light', json: true, template: DOC_READ_TEMPLATE, alsoReads: ['inferred'] },
  { slug: 'answer-options', name: 'Answer options', description: 'Proposes options for choice questions that list none, in Auto mode (src/ai/intake.ts).', tier: 'light', json: true, template: OPTIONS_SYSTEM },
  { slug: 'brief-review', name: 'Brief review', description: 'Reviews the research goal and audience profile against the checklists (src/ai/brief.ts).', tier: 'light', json: true, template: BRIEF_SYSTEM },
  { slug: 'wording-review', name: 'Wording review (whole study)', description: 'Run quality check: wording notes, scope, Context for AI and one job per question, for every question marked REVIEW (src/ai/wording.ts).', tier: 'writing', json: true, template: WORDING_BATCH_SYSTEM },
  { slug: 'repeated-questions', name: 'Repeated questions', description: 'Finds questions that repeat an earlier one and same-topic questions (src/ai/wording.ts).', tier: 'writing', json: true, template: REPEATS_SYSTEM },
  { slug: 'objective-coverage', name: 'Coverage of learning objectives', description: 'Reads the questions against the learning objectives (src/ai/wording.ts).', tier: 'writing', json: true, template: COVERAGE_SYSTEM },
  { slug: 'welcome-goodbye-review', name: 'Welcome and goodbye review', description: 'Reviews the welcome and goodbye messages (src/ai/wording.ts).', tier: 'writing', json: true, template: MESSAGES_SYSTEM },
  { slug: 'fix', name: 'Fix', description: 'Rewrites one part of the study so every listed note is resolved; the code adds the reply shape for that part (src/ai/fix.ts).', tier: 'writing', json: true, template: `${FIX_SYSTEM}\n${tag('shape')}` },
  { slug: 'shorten-interview', name: 'Shorten the interview', description: 'Lowers the probes of the lower-priority questions (src/ai/fix.ts).', tier: 'light', json: true, template: SHORTEN_SYSTEM },
  { slug: 'improve-content', name: 'Improve content', description: 'Improves the goal, objectives, questions and messages before the researcher lands (src/ai/improve.ts).', tier: 'writing', json: true, template: IMPROVE_SYSTEM },
  { slug: 'improve-repair', name: 'Improve content: repair', description: 'Rewrites the questions the built-in checks still mark after the first answer (src/ai/improve.ts).', tier: 'writing', json: true, template: IMPROVE_REPAIR },
  { slug: 'learning-objectives', name: 'Learning objectives', description: 'Writes the learning objectives and links each question to one (src/ai/objectives.ts).', tier: 'light', json: true, template: OBJECTIVES_SYSTEM },
  { slug: 'questions-from-type', name: 'Questions from a research method', description: 'Writes the questions of a blank study from its research method template (src/ai/populate.ts).', tier: 'writing', json: true, template: POPULATE_SYSTEM([tag('kinds')] as unknown as QuestionKind[]) },
  { slug: 'populate-repair', name: 'Questions from a research method: repair', description: 'Rewrites a written question the built-in checks would still mark (src/ai/populate.ts).', tier: 'writing', json: true, template: POPULATE_REPAIR },
  { slug: 'chat-quality-review', name: 'Chat quality review', description: 'The quality check in the chat: weak questions and one recommended question for each uncovered objective (src/ai/review.ts).', tier: 'writing', json: true, template: reviewSystemFor(tag('method'), tag('max_recommendations') as unknown as number, tag('kinds')) },
  { slug: 'review-step-revise', name: 'Review step: revise', description: 'Rewrites the review step the researcher replied to, so its recommendation follows their reply (src/ai/reviseStep.ts).', tier: 'writing', json: true, template: REVISE_STEP_TEMPLATE },
  { slug: 'background-context-write', name: 'Background context: write', description: 'Writes the background context the AI moderator reads for an AI interview whose researcher wrote none: the decision, what to probe, terms, tone, guardrails (src/ai/writeBackground.ts).', tier: 'writing', json: true, template: BACKGROUND_WRITE_TEMPLATE },
  { slug: 'background-review', name: 'Background context: review', description: 'Review study checks the background context the researcher wrote against the moderator-brief practices and the study as it is now, with the whole text rewritten (src/ai/backgroundReview.ts).', tier: 'writing', json: true, template: BACKGROUND_REVIEW_TEMPLATE },
  { slug: 'platform-facts', name: 'Platform facts', description: 'Answers a platform question for the two chats, called as their tool check_platform (src/ai/platformFacts.ts).', tier: 'light', json: true, template: PLATFORM_FACTS_TEMPLATE },
  { slug: 'translation-fallback', name: 'Translation fallback', description: 'Translates the pieces the free translation service could not (src/translate/engine.ts).', tier: 'light', json: true, template: TRANSLATE_TEMPLATE },
  { slug: 'video-lead-in', name: 'Video lead-in', description: 'Writes what the AI moderator says before a YouTube video stimulus plays, from its title and the question (src/ai/videoLeadIn.ts).', tier: 'light', json: true, template: VIDEO_LEAD_IN_SYSTEM },
]

export const promptBySlug = (slug: string) => PROMPTS.find((p) => p.slug === slug)

/** The values a template takes, so the push can say what each prompt needs. */
export const promptVars = (entry: PromptEntry) => varsOf(entry.template)

/**
 * The model and reasoning effort saved with each prompt when it is pushed to Braintrust (2026-10-29, from `scripts/eval-models.test.ts`). While the app is tested with a small
 * group the checks that judge wording run on the better model (Terra: no false alarms in the planted-problem test, where Luna raised some) and what writes the questions
 * respondents read on Sol; the rest runs on Luna, which passed every extraction task. Cost is handled later, as the number of testers grows: change a prompt's model in
 * Braintrust, or here and push again. The chat assistant is untested (it uses tools); Terra is a guess.
 */
export const MODEL_SETTINGS: Record<string, { model: string; effort: 'none' | 'low' | 'medium' | 'high' }> = {
  'chat-assistant': { model: 'gpt-6.1-terra', effort: 'low' },
  'new-activity-intake': { model: 'gpt-6-luna', effort: 'low' },
  'intake-clarify': { model: 'gpt-6-luna', effort: 'low' },
  'intake-conversation': { model: 'gpt-6.1-terra', effort: 'low' },
  'intake-agent': { model: 'gpt-6.1-terra', effort: 'low' },
  'research-type-ranking': { model: 'gpt-6-luna', effort: 'none' },
  'research-type-choice': { model: 'gpt-6-luna', effort: 'none' },
  'study-naming': { model: 'gpt-6-luna', effort: 'none' },
  'document-read': { model: 'gpt-6-luna', effort: 'none' },
  'answer-options': { model: 'gpt-6-luna', effort: 'none' },
  'brief-review': { model: 'gpt-6.1-terra', effort: 'low' },
  'wording-review': { model: 'gpt-6.1-terra', effort: 'low' },
  'repeated-questions': { model: 'gpt-6.1-terra', effort: 'low' },
  'objective-coverage': { model: 'gpt-6.1-terra', effort: 'low' },
  'welcome-goodbye-review': { model: 'gpt-6.1-terra', effort: 'low' },
  fix: { model: 'gpt-6-sol', effort: 'low' },
  'shorten-interview': { model: 'gpt-6-luna', effort: 'none' },
  'improve-content': { model: 'gpt-6-sol', effort: 'low' },
  'improve-repair': { model: 'gpt-6-sol', effort: 'low' },
  'learning-objectives': { model: 'gpt-6-luna', effort: 'none' },
  'questions-from-type': { model: 'gpt-6-sol', effort: 'low' },
  'populate-repair': { model: 'gpt-6-sol', effort: 'low' },
  'chat-quality-review': { model: 'gpt-6.1-terra', effort: 'low' },
  'translation-fallback': { model: 'gpt-6-luna', effort: 'none' },
  'platform-facts': { model: 'gpt-6-luna', effort: 'none' },
  'review-step-revise': { model: 'gpt-6-sol', effort: 'low' },
  'background-context-write': { model: 'gpt-6-sol', effort: 'low' },
  'background-review': { model: 'gpt-6-sol', effort: 'low' },
  'video-lead-in': { model: 'gpt-6-luna', effort: 'none' },
}
