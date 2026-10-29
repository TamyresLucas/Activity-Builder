import type { Content } from '@google/genai'
import { askJson } from './askJson'
import { contextFor } from '../intake/templates'
import { defaultScale } from '../intake/system'
import { blankQuestion, newId } from '../data/seed'
import { METHODS } from '../methods'
import { researchTypeInfo, researchTypeLine } from '../researchTypes'
import { tidy } from '../suggestionText'
import { evaluate } from '../quality/evaluate'
import { DEFAULT_FOLLOW_UPS, MAX_CHOICES, MAX_FOLLOW_UPS, MAX_QUESTION_LENGTH, MIN_QUESTION_LENGTH, objectivesOf, type Activity, type Question, type QuestionKind } from '../types'

const MOST = 8

/** Whether a blank study (no questions) has a research type to fill it from. */
export const canPopulate = (a: Pick<Activity, 'questions' | 'researchType'>) => a.questions.length === 0 && !!a.researchType && a.researchType !== 'unknown'

const SYSTEM = (kinds: QuestionKind[]) => `You write the questions of a new market research study from a template. You are given the kind of study (research method) with what such a study usually asks, the research goal, the audience profile and the learning objectives. Adapt the template to THIS study: use the audience's words and the study's subject, drop template questions that do not serve the research goal, add questions for any learning objective the template does not cover, and make every question serve one learning objective. Write ${MOST} questions at most, in the order of an interview, each ready to use as written, with nothing for the quality check to reword: ${MIN_QUESTION_LENGTH} to 200 characters, grammatically correct, 35 words or fewer at about a grade 8 reading level, neutral (no leading or loaded words), ONE question only (never two joined by "and" or "or", never a trailing "and why?": the moderator probes the why), not opening an open question with a yes/no verb (start with What, How, Which, Tell me or Describe), no vague frequency words (often, usually, recently) without a timeframe, no skip logic ("if you answered yes"), and no "which of the following" wording on an open question. Spell every word correctly for the study's language, with American spelling for English (the project's market is the United States: "center", not "centre"). Do not invent facts, brand names or numbers. Reply with JSON only: {"questions": [{"text": string, "kind": one of ${kinds.join(', ')}, "options": string[] (only for choice kinds, 3 to 6 distinct options, none blank; a multiple-choice question also ends with "None of these"), "scale": {"max": 3 or 5, "lowLabel": string, "highLabel": string} (only for a rating question: the labels name both ends in the question's own words, for example "Very dissatisfied" and "Very satisfied" for a satisfaction question), "label": a short internal label of 2 to 4 words, "context": what the moderator should listen for and to probe when it is missing, "followUps": 0 to ${MAX_FOLLOW_UPS}, "objective": the number of the learning objective it serves or null}]}`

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
    const raw = await askJson<{ questions?: { text?: unknown; kind?: unknown; options?: unknown; label?: unknown; context?: unknown; followUps?: unknown; objective?: unknown; scale?: { max?: unknown; lowLabel?: unknown; highLabel?: unknown } }[] }>(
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
      true, 'writing', { slug: 'questions-from-type', vars: { kinds: kinds.join(', ') } },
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
      // A rating's scale ends come from the AI, or from the question's wording; the default "Not likely / Very likely" would not suit a satisfaction question.
      const rated = kind === 'rating' ? ratingOf(q.scale, text) : undefined
      return [
        {
          ...base,
          id: newId(),
          text,
          kind,
          options: choice ? options : [],
          ...(rated ? { rating: rated } : {}),
          label: typeof q.label === 'string' ? tidy(q.label).slice(0, 60) : '',
          aiContext: typeof q.context === 'string' && tidy(q.context).length >= 20 ? tidy(q.context) : contextFor(text, kind, activity.goal),
          followUps: typeof q.followUps === 'number' ? Math.max(0, Math.min(MAX_FOLLOW_UPS, Math.round(q.followUps))) : base.followUps,
          objectiveId: objectives[n]?.id ?? link(i),
          inferred: ['label', 'kind', 'followUps', 'aiContext'],
        },
      ]
    })
    if (made.length) return await polished(made.slice(0, MOST), activity)
  } catch (err) {
    // No model answers: the template as it is.
    console.error(err)
  }
  return (type.template ?? []).slice(0, MOST).map((text, i) => build(text, i, { followUps: DEFAULT_FOLLOW_UPS }))
}

/** The findings about the wording of a question that the built-in checks make: what the quality check would offer to reword. */
export const wordingFindings = (activity: Activity, questions: Question[]) =>
  evaluate({ ...activity, questions }).findings.filter((f) => questions.some((q) => q.id === f.target) && (f.fix === 'text' || f.rule === 'ERR-17'))
export const POPULATE_REPAIR = `You fix the wording of interview questions in a market research study. Each question below has notes from a quality check. Rewrite only these questions so that no note applies anymore: ONE question, 35 words or fewer, neutral, grammatically correct, ${MIN_QUESTION_LENGTH} to 200 characters, keeping what the question is about. When a note says the question asks two things, keep the more important one. Reply with JSON only: {"fixes": [{"n": the question's number, "text": the new question}]}.`


/**
 * What the AI wrote is meant to need no rewording. The built-in checks read it once; a question they would still mark gets one more request, told what each note says, and its new text is used only
 * when the checks no longer mark it (the original is kept otherwise).
 */
async function polished(written: Question[], activity: Activity): Promise<Question[]> {
  // A multiple-choice question with no way out gets "None of these" (mechanical, as the Fix button does it), so no note is left for it.
  const noWayOut = new Set(evaluate({ ...activity, questions: written }).findings.filter((f) => f.rule === 'QLT-L3').map((f) => f.target))
  const questions = written.map((q) => (noWayOut.has(q.id) && q.options.length < MAX_CHOICES ? { ...q, options: [...q.options, 'None of these'] } : q))
  const flagged = wordingFindings(activity, questions)
  if (!flagged.length) return questions
  const ids = [...new Set(flagged.map((f) => f.target))]
  const list = ids.map((id) => {
    const q = questions.find((x) => x.id === id)!
    return { n: questions.indexOf(q) + 1, text: q.text, notes: flagged.filter((f) => f.target === id).map((f) => `${f.headline}${f.detail ? ` ${f.detail}` : ''}`) }
  })
  try {
    const raw = await askJson<{ fixes?: { n?: unknown; text?: unknown }[] }>(
      POPULATE_REPAIR,
      [{ role: 'user', parts: [{ text: JSON.stringify(list) }] }] as Content[], false, 'writing', { slug: 'populate-repair' },
    )
    const fixed = questions.map((q, i) => {
      const fix = (raw.fixes ?? []).find((x) => x.n === i + 1)
      const text = typeof fix?.text === 'string' ? tidy(fix.text) : ''
      if (!text || text.length < MIN_QUESTION_LENGTH || text.length > MAX_QUESTION_LENGTH || !ids.includes(q.id)) return q
      const candidate = { ...q, text }
      return wordingFindings(activity, [candidate]).length ? q : candidate
    })
    return fixed
  } catch (err) {
    // No model answers: the questions stay as written.
    console.error(err)
    return questions
  }
}

/** The scale of a rating question the AI wrote: 3 or 5 points (the ones supported) with both ends named; the ends the question's wording suggests when the AI gave none. */
function ratingOf(scale: { max?: unknown; lowLabel?: unknown; highLabel?: unknown } | undefined, text: string): Question['rating'] {
  const max = scale?.max === 3 ? 3 : 5
  const fallback = defaultScale(text, max)
  const label = (v: unknown, other: string) => (typeof v === 'string' && tidy(v).length >= 3 && tidy(v).length <= 40 ? tidy(v) : other)
  return { max, lowLabel: label(scale?.lowLabel, fallback.lowLabel ?? ''), highLabel: label(scale?.highLabel, fallback.highLabel ?? '') }
}

/** The prompt text, for the prompt registry (src/ai/promptRegistry.ts). */
export { SYSTEM as POPULATE_SYSTEM }
