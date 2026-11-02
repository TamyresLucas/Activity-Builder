import { backgroundLine } from '../background'
import type { Content } from '@google/genai'
import type { ActivityAction } from '../state/activityReducer'
import { askJson } from './askJson'
import { readObjectives } from './intake'
import { pauseAfter, waitForReviews } from './cooldown'
import { wordingKey } from './wording'
import { MAX_OBJECTIVE_LENGTH, MIN_OBJECTIVES, MIN_OBJECTIVE_LENGTH, OBJECTIVE_COUNT_RULE, objectivesOf, type Activity, type LearningObjective, type Question } from '../types'
import { blankQuestion, newId } from '../data/seed'
import { contextFor } from '../intake/templates'

/** Learning objectives the AI wrote for a study, and for each question in order the number of the objective it serves (null when it fits none). */
export interface WrittenObjectives {
  objectives: string[]
  links: (number | null)[]
}

const SYSTEM = `You are a senior market research methodologist. You write the learning objectives of a market research study: what the study sets out to learn. They are what the AI assistant that sets the study up checks the questions against (is every topic asked about, do questions overlap).
Reply with JSON only: {"objectives": the learning objectives of the study, ${OBJECTIVE_COUNT_RULE}, in the order the interview covers them, each one sentence of ${MIN_OBJECTIVE_LENGTH} to ${MAX_OBJECTIVE_LENGTH} characters that starts with a verb (Understand, Identify, Compare …) and says what to learn; they are the parts of the one research goal, so a study with a single aim still has two, its main parts; An objective is a topic that one or several questions serve, not a restatement of one question: group related questions under one objective, and expect two to four for most studies. Keep the current ones unchanged unless a message asks for a change, and add one only for a topic the questions cover that no objective does, "links": for each question in order, the number of the objective it serves, or null when it fits none}`

/**
 * Asks the AI to write the learning objectives from the goal, the audience profile and the questions, and to link every question to the one it serves. `messages` is what the researcher
 * asked to resolve, when this is the Fix button. Null when the AI gave nothing usable. Throws when the service can't answer.
 */
export async function writeObjectives(activity: Activity, messages?: string): Promise<WrittenObjectives | null> {
  const current = objectivesOf(activity)
  const parts = [
    `Research goal: ${activity.goal || '(not given)'}`,
    `Audience profile: ${activity.audienceDescription || '(not given)'}`,
    ...backgroundLine(activity),
    `Data collection mode: ${activity.method}`,
    `Current learning objectives: ${current.length ? current.map((o, i) => `${i + 1}. ${o.text}`).join(' | ') : '(none)'}`,
    `Questions in order: ${activity.questions.map((q, i) => `${i + 1}. ${q.text || '(empty)'}${q.objectiveId ? ` [serves objective ${current.findIndex((o) => o.id === q.objectiveId) + 1}]` : ''}`).join(' | ') || '(none yet)'}`,
    ...(messages ? ['', 'Messages to resolve:', messages] : []),
  ]
  const raw = await askJson<Record<string, unknown>>(SYSTEM, [{ role: 'user', parts: [{ text: parts.join('\n') }] }] as Content[], true, 'light', { slug: 'learning-objectives' })
  const { objectives, renumber } = readObjectives(raw.objectives)
  // A study has at least two: a single objective is not usable.
  if (objectives.length < MIN_OBJECTIVES) return null
  return { objectives, links: activity.questions.map((_, i) => renumber(Array.isArray(raw.links) ? raw.links[i] : null)) }
}

/**
 * What to do to a study to give it the objectives the AI wrote: the objectives (kept as Inferred until the researcher confirms or rewrites them, whatever mode the study was made in) and
 * each question linked to the one it serves. An objective whose words are kept keeps its id.
 */
export function objectivesActions(activity: Activity, written: WrittenObjectives): ActivityAction[] {
  const had = objectivesOf(activity)
  const learningObjectives = written.objectives.map((text) => ({ id: had.find((o) => o.text === text)?.id ?? newId(), text }))
  return [
    { type: 'UPDATE_META', updates: { learningObjectives, inferred: [...(activity.inferred ?? []).filter((f) => f !== 'objectives'), 'objectives'] } },
    ...activity.questions.flatMap((q, i): ActivityAction[] => {
      const n = written.links[i]
      const objectiveId = n ? learningObjectives[n - 1]?.id : undefined
      return objectiveId !== q.objectiveId ? [{ type: 'UPDATE_QUESTION', id: q.id, updates: { objectiveId } }] : []
    }),
  ]
}

/**
 * The objectives for the lines the researcher wrote, keeping each one's id (and so the questions linked to it): a line that is kept word for word keeps its objective wherever it moved
 * to, and a line reworded in place (the same position, and the old words gone from the text) keeps the objective at that position. Anything else is a new objective.
 */
export function objectivesFromLines(lines: string[], existing: LearningObjective[], makeId: () => string = newId): LearningObjective[] {
  const taken = new Set<string>()
  const exact = lines.map((line) => {
    const had = existing.find((o) => o.text === line && !taken.has(o.id))
    if (had) taken.add(had.id)
    return had
  })
  return lines.map((line, i) => {
    const same = exact[i]
    // The old words at this position are gone from the text: this line is that objective, reworded.
    const reworded = !same && existing[i] && !taken.has(existing[i].id) && !lines.includes(existing[i].text) ? existing[i] : undefined
    if (reworded) taken.add(reworded.id)
    return { id: (same ?? reworded)?.id ?? makeId(), text: line }
  })
}

/** The question the AI recommended for a learning objective no question covers, ready to add: an open question linked to the objective, with the AI's wording and a Context for AI (Inferred). */
export function recommendedQuestion(activity: Pick<Activity, 'goal'>, text: string, objectiveId: string): Question {
  return { ...blankQuestion('open-end'), id: newId(), text, label: '', aiContext: contextFor(text, 'open-end', activity.goal), objectiveId, inferred: ['kind', 'followUps', 'aiContext', 'text'] }
}

/** Whether a study is missing its objectives: it has questions and fewer than the two a study needs. */
export const needsObjectives = (a: Activity) => a.questions.length > 0 && objectivesOf(a).length < MIN_OBJECTIVES

/** What the questions said when the AI read them: if they changed while it was reading, its links are for other questions. */
const questionsKey = (a: Activity) => a.questions.map(wordingKey).join('|')

interface Backfill {
  /** Every study, as it is now. */
  list: () => Activity[]
  write?: (a: Activity, messages?: string) => Promise<WrittenObjectives | null>
  /** Puts the actions on the study (the open one goes through the editor, the others are updated in place). */
  apply: (id: string, actions: ActivityAction[]) => void
  /** Studies already tried this session, so a failure or an unusable answer is not asked again on every pass. */
  tried: Set<string>
}

/**
 * Gives every study that has fewer than two learning objectives the ones the AI writes, whatever mode it was made in: one study at a time, each read once per session. A busy or limited service stops
 * the pass (and the study is tried again on the next one); a study the researcher edited while the AI was reading is left alone for now.
 */
export async function backfillObjectives({ list, write = writeObjectives, apply, tried }: Backfill): Promise<number> {
  let done = 0
  for (const study of list().filter((a) => needsObjectives(a) && !tried.has(a.id))) {
    tried.add(study.id)
    try {
      await waitForReviews()
      const written = await write(study)
      const now = list().find((a) => a.id === study.id)
      // Gone, given objectives meanwhile, or its questions changed while the AI read them: nothing to put on it.
      if (!written || !now || !needsObjectives(now) || questionsKey(now) !== questionsKey(study)) {
        if (written && now && questionsKey(now) !== questionsKey(study)) tried.delete(study.id)
        continue
      }
      // One objective the researcher wrote is never reworded: the written list must keep it word for word.
      if (!objectivesOf(now).every((o) => written.objectives.includes(o.text))) continue
      apply(study.id, objectivesActions(now, written))
      done += 1
    } catch (err) {
      console.error(err)
      pauseAfter(err)
      tried.delete(study.id)
      // The same service answers for every study: when it is busy or out of requests, the rest wait for the next pass.
      if (err instanceof Error && ['daily_limit', 'rate_limited', 'busy'].includes(err.message)) break
    }
  }
  return done
}

/** The prompt text, for the prompt registry (src/ai/promptRegistry.ts). */
export { SYSTEM as OBJECTIVES_SYSTEM }
