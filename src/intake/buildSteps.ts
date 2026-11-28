import { MIN_INTERVIEW_MINUTES } from './improvements'

/**
 * The steps the building screen lists while a study is set up, one done at a time (Tamy, 2026-11-17: a checklist instead of a paragraph, with steps that match what was decided in the
 * New study chat). The AI moderator is spoken of as someone being briefed, like a person you hire (Tamy, 2026-11-17). Each step is a stage the build really goes through: the app reports the stage it starts (`BuildStage`), and every step before it shows as done.
 */
export type BuildStage = 'replace' | 'remove' | 'add' | 'extra' | 'questions' | 'check' | 'messages' | 'open' | 'read' | 'find'

/**
 * What Build with improvements does to the researcher's questions, named on the building screen (Tamy, 2026-11-25: "replacing questions 1, 2 and 3 with new ones"). Question numbers are
 * as the researcher wrote them; `added` and `removed` are the totals, kept for callers that only know those.
 */
export interface ImprovePlan {
  added: number
  removed: number
  /** Questions replaced in place by one the review wrote. */
  replaced?: number[]
  /** Questions removed because they serve none of the topics. */
  dropped?: number[]
  /** Questions added for topics none of theirs covered. */
  forTopics?: number
  /** Questions added so the interview runs at least the shortest length. */
  forLength?: number
  /** Questions removed to fit the length the researcher stated (Tamy, 2026-11-28), and that length. */
  cut?: { numbers: number[]; minutes: number }
}

export type BuildPath =
  /** The researcher brought no questions: the AI drafts them from the plan. */
  | { kind: 'draft' }
  /** Their questions, with the review's changes (Build with improvements). */
  | ({ kind: 'improve' } & ImprovePlan)
  /** Their questions, kept as written. */
  | { kind: 'as-written' }
  /** Start from a file. */
  | { kind: 'file' }

export interface BuildStep {
  stage: BuildStage
  label: string
}

const n = (count: number, one: string, many: string) => (count === 1 ? one : `${count} ${many}`)
/** "question 2", "questions 1 and 2", "questions 1, 2 and 3". */
const questionNumbers = (numbers: number[]) => {
  const sorted = [...numbers].sort((a, b) => a - b)
  if (sorted.length === 1) return `question ${sorted[0]}`
  return `questions ${sorted.slice(0, -1).join(', ')} and ${sorted.at(-1)}`
}

function improveSteps(path: ImprovePlan): BuildStep[] {
  // With the numbers known, each change is named by question number; without them, by count (as before 2026-11-25).
  if (path.replaced || path.dropped || path.cut || path.forTopics !== undefined || path.forLength !== undefined) {
    const replaced = path.replaced ?? []
    const dropped = path.dropped ?? []
    const forTopics = path.forTopics ?? 0
    const forLength = path.forLength ?? 0
    return [
      ...(replaced.length ? [{ stage: 'replace' as const, label: `Replacing ${questionNumbers(replaced)} with ${replaced.length === 1 ? 'a new one' : 'new ones'}` }] : []),
      ...(dropped.length ? [{ stage: 'remove' as const, label: `Removing ${questionNumbers(dropped)}, which ${dropped.length === 1 ? 'isn’t' : 'aren’t'} about your topics` }] : []),
      ...(path.cut?.numbers.length ? [{ stage: 'remove' as const, label: `Removing ${questionNumbers(path.cut.numbers)} so the interview fits ${path.cut.minutes} minutes` }] : []),
      ...(forTopics ? [{ stage: 'add' as const, label: `Adding ${n(forTopics, 'a question', 'questions')} for the topics none of yours covered` }] : []),
      ...(forLength ? [{ stage: 'extra' as const, label: `Adding ${n(forLength, 'a question', 'questions')} so the interview runs at least ${MIN_INTERVIEW_MINUTES} minutes` }] : []),
    ]
  }
  return [
    ...(path.removed ? [{ stage: 'remove' as const, label: `Removing ${n(path.removed, 'the question', 'questions')} that ${path.removed === 1 ? 'isn’t' : 'aren’t'} about your topics` }] : []),
    ...(path.added ? [{ stage: 'add' as const, label: `Adding ${n(path.added, 'a question', 'questions')} for the topics none of yours covered` }] : []),
  ]
}

/** What each step makes, in plain words (Tamy, 2026-11-28). Only real stages are listed: question types are chosen while the questions are written, so they have no step of their own. */
export function buildSteps(path: BuildPath): BuildStep[] {
  const messages: BuildStep = { stage: 'messages', label: 'Writing your welcome and closing messages' }
  const open: BuildStep = { stage: 'open', label: 'Working out the final details' }
  switch (path.kind) {
    case 'draft':
      return [{ stage: 'questions', label: 'Writing your questions' }, { stage: 'check', label: 'Adding follow-up guidance for each question' }, messages, open]
    case 'improve':
      return [
        ...improveSteps(path),
        { stage: 'questions', label: 'Improving the wording of your questions' },
        messages,
        open,
      ]
    case 'as-written':
      return [{ stage: 'questions', label: 'Setting up your questions as you wrote them' }, { stage: 'check', label: 'Adding follow-up guidance for each question' }, messages, open]
    case 'file':
      return [{ stage: 'read', label: 'Reading your file' }, { stage: 'find', label: 'Finding its questions, goal and audience' }, open]
  }
}

/** Which step is under way: the one for the stage the build reported, or the first when it has not reported one yet. Steps before it are done. */
export function currentStep(steps: BuildStep[], stage: BuildStage | null): number {
  const at = stage ? steps.findIndex((s) => s.stage === stage) : -1
  return at < 0 ? 0 : at
}
