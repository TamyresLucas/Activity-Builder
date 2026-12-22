/**
 * How each prompt works, as a registry: which pattern(s) it follows, where it is called from, the Claude doc tab that shows its flow, and a fingerprint of the template the
 * code holds. The full flow (Opens when, Input, Decision, Closes with, If no model answers, Researcher control) lives in the Claude doc "Activity Builder: AI prompts, rules and
 * skills" (https://claude.ai/artifact/BGzH5ycHZorHpNCyp9GuiW), on each prompt's tab and in the AI flows tab (user, 2026-10-30: a change to a prompt, or to how it is called, updates
 * that flow in the same piece of work). `promptFlows.test.ts` fails when a prompt in `PROMPTS` has no entry here, when an entry names a file that no longer calls it, or when the
 * template in the code changed since the flow was last reviewed: update the flow in the doc, then the `template` fingerprint below (the test prints the new one).
 */
export type FlowPattern =
  | 'routing'
  | 'prompt-chaining'
  | 'parallelization'
  | 'evaluator-optimizer'
  | 'tool-loop'
  | 'guardrail'
  | 'human-in-the-loop'
  | 'fallback-chain'

export interface PromptFlow {
  slug: string
  /** The tab of the Claude doc that shows the flow. */
  docTab: string
  /** The file that sends the prompt (its slug appears there). */
  calledFrom: string
  patterns: FlowPattern[]
  /** First 10 characters of the SHA-1 of the template in the code when the flow was last reviewed. */
  template: string
}

export const PROMPT_FLOWS: PromptFlow[] = [
  { slug: 'chat-assistant', docTab: 'Chat assistant', calledFrom: 'src/ai/useGeminiChat.ts', patterns: ['tool-loop', 'guardrail', 'fallback-chain'], template: 'eb63d53a1d' },
  { slug: 'new-activity-intake', docTab: 'New activity (intake)', calledFrom: 'src/ai/intake.ts', patterns: ['guardrail', 'prompt-chaining', 'human-in-the-loop', 'fallback-chain'], template: '351ee67da0' },
  { slug: 'intake-clarify', docTab: 'New activity (intake)', calledFrom: 'src/ai/intake.ts', patterns: ['guardrail', 'prompt-chaining', 'human-in-the-loop', 'fallback-chain'], template: 'da5e0d4d88' },
  { slug: 'intake-agent', docTab: 'Study plan assistant (intake)', calledFrom: 'src/ai/intakeAgent.ts', patterns: ['tool-loop', 'guardrail', 'human-in-the-loop', 'fallback-chain'], template: 'a3c7d8a57c' },
  { slug: 'intake-conversation', docTab: 'New activity (intake)', calledFrom: 'src/ai/intake.ts', patterns: ['routing', 'human-in-the-loop', 'fallback-chain'], template: '100b7a62e6' },
  { slug: 'research-type-ranking', docTab: 'Research type ranking', calledFrom: 'src/ai/intake.ts', patterns: ['routing', 'human-in-the-loop', 'fallback-chain'], template: 'd7a712deb2' },
  { slug: 'research-type-choice', docTab: 'Research type choice', calledFrom: 'src/ai/intake.ts', patterns: ['routing', 'guardrail', 'fallback-chain'], template: '42397e35bc' },
  { slug: 'study-naming', docTab: 'Study naming', calledFrom: 'src/ai/intake.ts', patterns: ['prompt-chaining', 'guardrail', 'fallback-chain'], template: 'fd797c8632' },
  { slug: 'document-read', docTab: 'Document read', calledFrom: 'src/ai/intake.ts', patterns: ['prompt-chaining', 'guardrail', 'fallback-chain'], template: 'd5174843a8' },
  { slug: 'answer-options', docTab: 'Answer options', calledFrom: 'src/ai/intake.ts', patterns: ['guardrail', 'fallback-chain'], template: '8015ea39ee' },
  { slug: 'brief-review', docTab: 'Brief review', calledFrom: 'src/ai/brief.ts', patterns: ['evaluator-optimizer', 'guardrail', 'human-in-the-loop', 'fallback-chain'], template: '9e9eea1414' },
  { slug: 'wording-review', docTab: 'Wording review (whole study)', calledFrom: 'src/ai/wording.ts', patterns: ['prompt-chaining', 'guardrail', 'fallback-chain', 'human-in-the-loop'], template: 'e9a1eab0e8' },
  { slug: 'repeated-questions', docTab: 'Repeated questions', calledFrom: 'src/ai/wording.ts', patterns: ['prompt-chaining', 'fallback-chain', 'human-in-the-loop'], template: '7f60ae32bf' },
  { slug: 'objective-coverage', docTab: 'Coverage of learning objectives', calledFrom: 'src/ai/wording.ts', patterns: ['routing', 'guardrail', 'fallback-chain', 'human-in-the-loop'], template: 'd9fdaf5bee' },
  { slug: 'welcome-goodbye-review', docTab: 'Welcome and goodbye review', calledFrom: 'src/ai/wording.ts', patterns: ['evaluator-optimizer', 'guardrail', 'fallback-chain', 'human-in-the-loop'], template: 'b02dc79dd1' },
  { slug: 'fix', docTab: 'Fix', calledFrom: 'src/ai/fix.ts', patterns: ['guardrail', 'fallback-chain', 'human-in-the-loop'], template: '98eaedc44d' },
  { slug: 'shorten-interview', docTab: 'Shorten the interview', calledFrom: 'src/ai/fix.ts', patterns: ['guardrail', 'prompt-chaining', 'fallback-chain', 'human-in-the-loop'], template: '3537f30187' },
  { slug: 'improve-content', docTab: 'Improve content', calledFrom: 'src/ai/improve.ts', patterns: ['prompt-chaining', 'evaluator-optimizer', 'guardrail', 'human-in-the-loop', 'fallback-chain'], template: '3ab523256d' },
  { slug: 'improve-repair', docTab: 'Improve content', calledFrom: 'src/ai/improve.ts', patterns: ['evaluator-optimizer', 'guardrail'], template: 'b269eadd57' },
  { slug: 'learning-objectives', docTab: 'Learning objectives', calledFrom: 'src/ai/objectives.ts', patterns: ['guardrail', 'fallback-chain', 'human-in-the-loop'], template: '1dfd127c80' },
  { slug: 'questions-from-type', docTab: 'Questions from a research type', calledFrom: 'src/ai/populate.ts', patterns: ['prompt-chaining', 'evaluator-optimizer', 'guardrail', 'fallback-chain'], template: 'e83762f793' },
  { slug: 'populate-repair', docTab: 'Questions from a research type', calledFrom: 'src/ai/populate.ts', patterns: ['evaluator-optimizer', 'guardrail'], template: '10b7b0fe95' },
  { slug: 'chat-quality-review', docTab: 'Chat quality review', calledFrom: 'src/ai/review.ts', patterns: ['parallelization', 'guardrail', 'human-in-the-loop', 'fallback-chain'], template: '798dcedfe6' },
  { slug: 'review-step-revise', docTab: 'Review step: revise', calledFrom: 'src/ai/reviseStep.ts', patterns: ['guardrail', 'human-in-the-loop', 'fallback-chain'], template: '8327c9427a' },
  { slug: 'background-context-write', docTab: 'Background context: write', calledFrom: 'src/ai/writeBackground.ts', patterns: ['human-in-the-loop', 'fallback-chain'], template: 'f1320e86f2' },
  { slug: 'background-review', docTab: 'Background context: review', calledFrom: 'src/ai/backgroundReview.ts', patterns: ['guardrail', 'human-in-the-loop', 'fallback-chain'], template: 'a857952259' },
  { slug: 'platform-facts', docTab: 'Platform facts', calledFrom: 'src/ai/platformFacts.ts', patterns: ['tool-loop', 'guardrail', 'fallback-chain'], template: '1443334ba0' },
  { slug: 'translation-fallback', docTab: 'Translation fallback', calledFrom: 'src/translate/engine.ts', patterns: ['fallback-chain', 'guardrail', 'human-in-the-loop'], template: 'c8cd6113f5' },
  { slug: 'video-lead-in', docTab: 'Video lead-in', calledFrom: 'src/ai/videoLeadIn.ts', patterns: ['guardrail', 'fallback-chain', 'human-in-the-loop'], template: '33b24487e1' },
]
