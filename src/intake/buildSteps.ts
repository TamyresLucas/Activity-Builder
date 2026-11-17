/**
 * The steps the building screen lists while a study is set up, one done at a time (Tamy, 2026-11-17: a checklist instead of a paragraph, with steps that match what was decided in the
 * New study chat). The AI moderator is spoken of as someone being briefed, like a person you hire (Tamy, 2026-11-17). Each step is a stage the build really goes through: the app reports the stage it starts (`BuildStage`), and every step before it shows as done.
 */
export type BuildStage = 'remove' | 'add' | 'questions' | 'check' | 'messages' | 'open' | 'read' | 'find'

export type BuildPath =
  /** The researcher brought no questions: the AI drafts them from the plan. */
  | { kind: 'draft' }
  /** Their questions, with the review's changes (Build with improvements). */
  | { kind: 'improve'; added: number; removed: number }
  /** Their questions, kept as written. */
  | { kind: 'as-written' }
  /** Start from a file. */
  | { kind: 'file' }

export interface BuildStep {
  stage: BuildStage
  label: string
}

const n = (count: number, one: string, many: string) => (count === 1 ? one : `${count} ${many}`)

export function buildSteps(path: BuildPath): BuildStep[] {
  const messages: BuildStep = { stage: 'messages', label: 'Writing the welcome and goodbye messages' }
  const open: BuildStep = { stage: 'open', label: 'Loading the builder' }
  switch (path.kind) {
    case 'draft':
      return [{ stage: 'questions', label: 'Drafting your questions from your plan' }, { stage: 'check', label: 'Briefing your AI moderator on each question' }, messages, open]
    case 'improve':
      return [
        ...(path.removed ? [{ stage: 'remove' as const, label: `Removing ${n(path.removed, 'the question', 'questions')} that ${path.removed === 1 ? 'isn’t' : 'aren’t'} about your topics` }] : []),
        ...(path.added ? [{ stage: 'add' as const, label: `Adding ${n(path.added, 'a question', 'questions')} for the topics none of yours covered` }] : []),
        { stage: 'questions', label: 'Improving the wording of your questions' },
        messages,
        open,
      ]
    case 'as-written':
      return [{ stage: 'questions', label: 'Generating your questions as you wrote them' }, { stage: 'check', label: 'Briefing your AI moderator on each question' }, messages, open]
    case 'file':
      return [{ stage: 'read', label: 'Reading your file' }, { stage: 'find', label: 'Finding its questions, goal and audience' }, open]
  }
}

/** Which step is under way: the one for the stage the build reported, or the first when it has not reported one yet. Steps before it are done. */
export function currentStep(steps: BuildStep[], stage: BuildStage | null): number {
  const at = stage ? steps.findIndex((s) => s.stage === stage) : -1
  return at < 0 ? 0 : at
}
