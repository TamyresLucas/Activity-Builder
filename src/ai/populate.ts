import type { Content } from '@google/genai'
import { askJson } from './askJson'
import { contextFor } from '../intake/templates'
import { blankQuestion, newId } from '../data/seed'
import { METHODS } from '../methods'
import { researchTypeInfo, researchTypeLine } from '../researchTypes'
import { tidy } from '../suggestionText'
import { DEFAULT_FOLLOW_UPS, MAX_CHOICES, MAX_FOLLOW_UPS, MAX_QUESTION_LENGTH, MIN_QUESTION_LENGTH, objectivesOf, type Activity, type Question, type QuestionKind } from '../types'

const MOST = 8

/** Whether a blank study (no questions) has a research type to fill it from. */
export const canPopulate = (a: Pick<Activity, 'questions' | 'researchType'>) => a.questions.length === 0 && !!a.researchType && a.researchType !== 'unknown'

const SYSTEM = (kinds: QuestionKind[]) => `You write the questions of a new market research study from a template. You are given the kind of study (research type) with what such a study usually asks, the research goal, the audience profile and the learning objectives. Adapt the template to THIS study: use the audience's words and the study's subject, drop template questions that do not serve the research goal, add questions for any learning objective the template does not cover, and make every question serve one learning objective. Write ${MOST} questions at most, in the order of an interview, each neutral, one thing at a time, ${MIN_QUESTION_LENGTH} to 200 characters, grammatically correct. Do not invent facts, brand names or numbers. Reply with JSON only: {"questions": [{"text": string, "kind": one of ${kinds.join(', ')}, "options": string[] (only for choice kinds, 3 to 6 distinct options, none blank), "label": a short internal label of 2 to 4 words, "context": what the moderator should listen for and to probe when it is missing, "followUps": 0 to ${MAX_FOLLOW_UPS}, "objective": the number of the learning objective it serves or null}]}`

/**
 * The questions of a blank study, from its research type used as a template: the AI adapts the type's usual questions to the research goal, audience profile and learning objectives (and writes the
 * ones the template lacks for an objective). When no model answers, the template's own questions are used as they are, spread across the objectives.
 */
export async function populateFromType(activity: Activity): Promise<Question[]> {
  const objectives = objectivesOf(activity)
  const type = researchTypeInfo(activity.researchType ?? 'unknown')
  const kinds = METHODS[activity.method].kinds
  const link = (i: number) => (objectives.length ? objectives[i % objectives.length].id : undefined)
  const build = (text: string, i: number, over: Partial<Question> = {}): Question => ({
    ...blankQuestion('open-end'),
    id: newId(),
    text,
    aiContext: contextFor(text, over.kind ?? 'open-end', activity.goal),
    objectiveId: link(i),
    inferred: ['label', 'kind', 'followUps', 'aiContext'],
    ...over,
  })
  try {
    const raw = await askJson<{ questions?: { text?: unknown; kind?: unknown; options?: unknown; label?: unknown; context?: unknown; followUps?: unknown; objective?: unknown }[] }>(
      SYSTEM(kinds),
      [
        {
          role: 'user',
          parts: [
            {
              text: [
                researchTypeLine(activity.researchType),
                `Research goal: ${activity.goal || '(not given)'}`,
                `Audience profile: ${activity.audienceDescription || '(not given)'}`,
                `Learning objectives: ${objectives.map((o, i) => `${i + 1}. ${o.text}`).join(' | ') || '(none)'}`,
                `Method: ${activity.method}`,
              ]
                .filter(Boolean)
                .join('\n'),
            },
          ],
        },
      ] as Content[],
      true,
    )
    const made = (raw.questions ?? []).flatMap((q, i): Question[] => {
      const text = typeof q.text === 'string' ? tidy(q.text) : ''
      const kind = kinds.includes(q.kind as QuestionKind) ? (q.kind as QuestionKind) : 'open-end'
      if (text.length < MIN_QUESTION_LENGTH || text.length > MAX_QUESTION_LENGTH) return []
      const choice = kind === 'select-one' || kind === 'select-multiple' || kind === 'ranking'
      const options = Array.isArray(q.options) ? [...new Set(q.options.filter((o): o is string => typeof o === 'string').map((o) => tidy(o)).filter(Boolean))].slice(0, MAX_CHOICES) : []
      if (choice && options.length < 2) return []
      const n = typeof q.objective === 'number' ? Math.round(q.objective) - 1 : -1
      const base = blankQuestion(kind)
      return [
        {
          ...base,
          id: newId(),
          text,
          kind,
          options: choice ? options : [],
          label: typeof q.label === 'string' ? tidy(q.label).slice(0, 60) : '',
          aiContext: typeof q.context === 'string' && tidy(q.context).length >= 20 ? tidy(q.context) : contextFor(text, kind, activity.goal),
          followUps: typeof q.followUps === 'number' ? Math.max(0, Math.min(MAX_FOLLOW_UPS, Math.round(q.followUps))) : base.followUps,
          objectiveId: objectives[n]?.id ?? link(i),
          inferred: ['label', 'kind', 'followUps', 'aiContext'],
        },
      ]
    })
    if (made.length) return made.slice(0, MOST)
  } catch (err) {
    // No model answers: the template as it is.
    console.error(err)
  }
  return (type.template ?? []).slice(0, MOST).map((text, i) => build(text, i, { followUps: DEFAULT_FOLLOW_UPS }))
}
