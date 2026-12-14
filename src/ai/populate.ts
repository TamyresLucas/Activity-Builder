import { backgroundLine } from '../background'
import { withoutOtherSpecify } from '../quality/rules/errors'
import type { Content } from '@google/genai'
import type { ProposedQuestion } from './intake'
import { askJson } from './askJson'
import { contextFor } from '../intake/templates'
import { defaultScale } from '../intake/system'
import { blankQuestion, newId } from '../data/seed'
import { render } from '../../server/template'
import { MAX_QUESTIONS, METHODS, targetCount } from '../methods'
import { rankResearchTypes, researchTypeInfo, researchTypeLine } from '../researchTypes'
import { tidy } from '../suggestionText'
import { evaluate } from '../quality/evaluate'
import { DEFAULT_FOLLOW_UPS, MAX_CHOICES, MAX_FOLLOW_UPS, MAX_QUESTION_LENGTH, MIN_QUESTION_LENGTH, objectivesOf, studyDetailLines, type Activity, type Question, type QuestionKind, type Stimulus } from '../types'

/** Whether a blank study (no questions) has a research type to fill it from. */
/**
 * A study with no questions gets questions written by the AI, whatever its research method: with Custom (none chosen, or skipped) there is no template, so they are written from the
 * research goal, audience and learning objectives alone (Tamy, 2026-11-12: a study in the usability test opened with no questions). With no model a Custom study stays empty.
 */
export const canPopulate = (a: Pick<Activity, 'questions' | 'researchType'>) => a.questions.length === 0

const SYSTEM = (kinds: QuestionKind[]) => `You write the questions of a new market research study from a template, for a researcher who will open the study and expect nothing to be flagged. You are given the research method (the kind of study, with what such a study usually asks), the data collection mode, the research goal, the audience profile and the learning objectives.

HOW TO BUILD THE LIST
1. Cover every learning objective: each one gets at least one question, and no question serves more than one objective. How many: {{#target_count}}write {{{target_count}}} questions in total. Otherwise, {{/target_count}}when no total is given, write as many as the objectives need: usually 3 to 4 questions per objective, and 14 at most (all open, or with at most 1 closed question). Write fewer when the objectives are covered in fewer: never add a question that asks what another already covers just to reach a number. Never more than 15 open questions or 40 in total. Spread them across the objectives so each gets at least one and the central ones get more; an easy opening question or a closing question may serve no objective ("objective": null).
2. Adapt the template to THIS study: use the audience's words and the study's subject, drop template questions that do not serve the research goal, and add questions for any objective the template does not cover.
3. Order them as an interview flows: easy, concrete context first; then the core questions in the order the objectives build on each other; then what they would change or want next. Never open with a sensitive or demanding question.
4. When an objective gets several questions, each takes a different concrete angle on it (a recent moment, what led to it, how it went, what they compared it with, what they would change). Never add depth by inventing product details, features, screens, steps or events the brief does not give, and never by building on the answer to the previous question: a question never refers to something the respondent named in an earlier answer ("that change", "that tool", "it" for a thing they named before).
5. Give every question its own focus. No two questions ask the same thing in other words, and no two stay on the same topic unless each explores a different aspect of it. Never write quota, screening or demographic questions (age, gender, income, or a question that checks whether the respondent qualifies), even when the researcher mentioned quota targets such as "50% women": respondents are already recruited to the audience. Never write a question that only follows up the one before it (such as "Why is that?" or "Tell me more about that"): the moderator asks follow-ups itself.

HOW TO WRITE EACH QUESTION (ready to use as written, with nothing for a quality check to reword)
- 20 to 200 characters, grammatically correct, 35 words or fewer, plain words at about a grade 8 reading level, no jargon or unexplained abbreviations.
- ONE question only: never two joined by "and" or "or", never a trailing "and why?" (the moderator probes the why), never a question inside a question.
- Neutral: no leading or loaded words ("great", "easy", "frustrating"), no assumption that the respondent used, owned or felt something (ask "What, if anything, ..." when they may not have), no double negatives, no hint of the answer you hope for.
- An open question does not start with a yes/no verb (do, does, did, is, are, was, have, would, can): start with What, How, Which, Tell me or Describe, and never use "which of the following" wording on it.
- No vague frequency words (often, usually, recently, regularly) without a timeframe ("in the last 30 days").
- No skip logic or references to other answers ("if you answered yes", "as you said earlier").
- Concrete over abstract: ask about a specific moment, task or example the respondent can recall, in the audience's own words.
- Observation tasks: when the research method observes people using a product (usability), ask them to do the task while sharing their screen ("screen-recording" when it is offered) and keep to the task the brief names; do not script its steps or name screens and controls the brief does not mention.
- Spell every word correctly for the study's language, with American spelling for English (the project's market is the United States: "center", not "centre"). Do not invent facts, brand names or numbers.

CLOSED QUESTIONS (use them where a count or a comparison is what is needed, not instead of the open questions that carry the depth)
- Choice questions: 3 to 6 options that are distinct, mutually exclusive and cover the obvious answers, in neutral wording, none blank. A multiple-choice question ends with "None of these".
- Rating questions: a 5-point scale unless 3 suits better, and the labels name both ends in the question's own words ("Very dissatisfied" and "Very satisfied" for a satisfaction question; never a generic "Not likely / Very likely" that does not fit).

THE MODERATOR'S CONTEXT ("context"): one or two sentences that give THIS question a narrow goal of its own, tied to the research goal and to the objective it serves: what a complete answer covers, and to probe with a follow-up when it is missing. It adds direction the question itself does not give, so it is never a rewording of the question, and it never points the moderator at a topic that a later question covers. It is never generic ("get more detail"), never a list of fixed follow-up questions, and never says what not to probe.

FOLLOW-UPS: "followUps" is how many follow-up questions the moderator may ask (0 to 5): 2 or 3 for an open question, 0 or 1 for a choice or rating question. When the data collection mode has no moderator (a self-paced activity) it is 0 and every question must stand on its own.

AI INTERVIEW LIMITS (when the data collection mode is an AI Interview): at most 40 questions and no more than 15 open questions, about 30 minutes in all; only the question types listed for "kind" below; 0 to 5 follow-ups per question; no skip logic; no scripted transitions between questions (the moderator handles them).

Before you reply, check every question against these rules and fix any that fails. In particular, read each question against the audience profile: when some respondents may not have had the experience it asks about (used a feature more than once, had a problem, changed brands, wanted something), word it so they can say so ("if anything", "if at all", "if you have"). Then compare every pair of questions: when a respondent could give the same answer to both, or a context points the moderator at what another question asks, replace one with a different angle on its objective. A closed question is optional; write one only when a count or comparison is truly needed. Reply with JSON only: {"questions": [{"text": string, "kind": one of ${kinds.join(', ')}, "options": string[] (only for choice kinds, 3 to 6 distinct options, none blank; a multiple-choice question also ends with "None of these"), "scale": {"max": 3 or 5, "lowLabel": string, "highLabel": string} (only for a rating question: the labels name both ends in the question's own words, for example "Very dissatisfied" and "Very satisfied" for a satisfaction question), "label": a short internal label of 2 to 4 words, "context": what the moderator should listen for and to probe when it is missing, "followUps": 0 to 5, "objective": the number of the learning objective it serves or null, "url": the link respondents open (only for a screen-recording question; omit it otherwise)}]}`

/**
 * Wording that points back at the respondent's earlier answers ("that you haven't mentioned yet", "Thinking about what you've shared", "as you said"). The question-writing prompt forbids it, but the
 * wording review offered it to tell two questions apart (Tamy's test, 2026-11-12), so a rewrite that brings it in is not taken.
 */
export const refersBack = (text: string) =>
  /\b(haven[’']?t|have not|didn[’']?t)\s+(already\s+)?(mentioned|shared|told us|said|covered)\b|\byou[’']?ve\s+(already\s+)?(shared|mentioned|said|told us|described)\b|\bwhat you\s+(already\s+)?(shared|mentioned|said|told us|described)\b|\bas you\s+(said|mentioned)\b|\b(mentioned|shared|said)\s+(earlier|before|already)\b|\b(other than|besides|apart from|beyond)\s+what you\b|\bthinking beyond\b/i.test(text)
/**
 * What the question writer is told about the stimuli the researcher attached in the chat (Tamy, 2026-12-04): their names, and to say on the question that shows each one its number. The
 * line is in the call's message, not in the prompt saved in Braintrust, so it reaches the model whatever the saved text says; a stimulus no question takes is placed by `withStimuli`.
 */
export const stimuliLine = (stimuli: Pick<Stimulus, 'name' | 'kind'>[]) =>
  `Stimuli to show respondents (attached by the researcher; you cannot see them, their names may say what they are): ${stimuli.map((s, i) => `${i + 1}. ${s.name} (${s.kind})`).join(' | ')}. On the question that shows a stimulus, add "stimulus": its number (each stimulus on one question; write a question that asks about it when none does).`

/** What the AI is told about the method when the study has none (Custom): there is no template to adapt. */
const NO_TEMPLATE_LINE = 'Research method: Custom (a general open-ended interview), with no template: write the questions from the research goal, the audience profile and the learning objectives.'

/**
 * The questions of a blank study, from its research type used as a template: the AI adapts the type's usual questions to the research goal, audience profile and learning objectives (and writes the
 * ones the template lacks for an objective). When no model answers, the template's own questions are used as they are, spread across the objectives.
 */
export async function populateFromType(
  activity: Activity,
  { minutes, avoid, stimuli = [] }: { minutes?: number; /** Questions the study already has: only new ones are written (Tamy, 2026-11-17). */ avoid?: string[]; /** Images and videos the researcher attached in the chat (Tamy, 2026-12-04): the AI says which question shows each. */ stimuli?: Stimulus[] } = {},
): Promise<Question[]> {
  // A length the researcher stated sets the number of questions; with none, the prompt sizes the interview to the learning objectives.
  const target = minutes ? targetCount(minutes) : undefined
  const objectives = objectivesOf(activity)
  const type = researchTypeInfo(activity.researchType ?? 'unknown')
  // A description is not written from a template: only the researcher's own text is one.
  const kinds: QuestionKind[] = METHODS[activity.method].kinds
  const link = (i: number) => (objectives.length ? objectives[i % objectives.length].id : undefined)
  const build = (text: string, i: number, over: Partial<Question> = {}): Question => ({
    ...blankQuestion('open-end'),
    id: newId(),
    text,
    aiContext: contextFor(text, over.kind ?? 'open-end', activity.goal),
    objectiveId: link(i),
    inferred: ['label', 'kind', 'followUps', 'aiContext', 'text'],
    ...over,
  })
  const vars = { kinds: kinds.join(', '), ...(target ? { target_count: String(target) } : {}) }
  try {
    const raw = await askJson<{ questions?: { text?: unknown; kind?: unknown; options?: unknown; label?: unknown; context?: unknown; followUps?: unknown; objective?: unknown; url?: unknown; stimulus?: unknown; scale?: { max?: unknown; lowLabel?: unknown; highLabel?: unknown } }[] }>(
      render(SYSTEM(['{{{kinds}}}' as QuestionKind]), vars),
      [
        {
          role: 'user',
          parts: [
            {
              text: [
                researchTypeLine(activity.researchType) || NO_TEMPLATE_LINE,
                `Research goal: ${activity.goal || '(not given)'}`,
                `Audience profile: ${activity.audienceDescription || '(not given)'}`,
                // The study details, as their own lines (Zolin's item 3, 2026-11-16): links, material wording, stimuli, task length, device.
                ...studyDetailLines(activity.studyDetails).map((l) => `Study detail: ${l}`),
                ...backgroundLine(activity),
                `Learning objectives: ${objectives.map((o, i) => `${i + 1}. ${o.text}`).join(' | ') || '(none)'}`,
                `Method: ${activity.method}`,
                ...(stimuli.length ? [stimuliLine(stimuli)] : []),
                ...(avoid?.length ? [`Questions the study already has (write only new questions that cover other parts of the learning objectives, never these again): ${avoid.map((q, i) => `${i + 1}. ${q}`).join(' | ')}`] : []),
              ]
                .filter(Boolean)
                .join('\n'),
            },
          ],
        },
      ] as Content[],
      true, 'writing', { slug: 'questions-from-type', vars },
    )
    /** Each stimulus goes on one question only: the first that names it. */
    const shown = new Set<number>()
    const stimulusOf = (v: unknown): Stimulus | undefined => {
      const n = typeof v === 'number' ? Math.round(v) - 1 : -1
      if (!stimuli[n] || shown.has(n)) return undefined
      shown.add(n)
      return stimuli[n]
    }
    const made = (raw.questions ?? []).flatMap((q, i): Question[] => {
      const text = typeof q.text === 'string' ? tidy(q.text) : ''
      const kind = kinds.includes(q.kind as QuestionKind) ? (q.kind as QuestionKind) : 'open-end'
      if (text.length < MIN_QUESTION_LENGTH || text.length > MAX_QUESTION_LENGTH) return []
      const choice = kind === 'select-one' || kind === 'select-multiple' || kind === 'ranking'
      const options = Array.isArray(q.options) ? [...new Set(withoutOtherSpecify(q.options.filter((o): o is string => typeof o === 'string').map((o) => tidy(o)).filter(Boolean)))].slice(0, MAX_CHOICES) : []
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
          inferred: ['label', 'kind', 'followUps', 'aiContext', 'text'],
          // The link goes in its own field on a screen recording question, not in the text (Zolin's item 4); else the study details' first link.
          ...((st) => (st ? { stimulus: st } : {}))(stimulusOf(q.stimulus)),
          ...(kind === 'screen-recording' ? { url: (typeof q.url === 'string' && /^https?:\/\//.test(q.url.trim()) ? q.url.trim() : undefined) ?? activity.studyDetails?.links?.[0] } : {}),
        },
      ]
    })
    if (made.length) return await polished(made.slice(0, target ?? MAX_QUESTIONS), activity)
  } catch (err) {
    // No model answers: the template as it is.
    console.error(err)
  }
  // Custom has no template of its own: with no model, the template of the method the rules find closest to the goal stands in, else Consumer Empathy (broad and about the person), so the
  // Study Plan always has a question list (Tamy, 2026-11-12).
  const template = type.template?.length ? type.template : researchTypeInfo(rankResearchTypes(`${activity.goal} ${objectives.map((o) => o.text).join(' ')}`, activity.method).find((id) => researchTypeInfo(id).template?.length) ?? 'consumer-empathy').template ?? []
  return template.slice(0, MAX_QUESTIONS).map((tq, i) => {
    const kind = kinds.includes(tq.kind) ? tq.kind : 'open-end'
    const choice = kind === 'select-one' || kind === 'select-multiple'
    const closed = choice || kind === 'rating'
    return build(tq.text, i, {
      kind,
      followUps: closed ? 0 : DEFAULT_FOLLOW_UPS,
      ...(choice ? { options: tq.options?.length ? [...tq.options] : ['', ''] } : {}),
      ...(kind === 'rating' ? { rating: ratingOf(tq.scale ? { max: 5, ...tq.scale } : undefined, tq.text) } : {}),
      aiContext: contextFor(tq.text, kind, activity.goal),
    })
  })
}

/** The findings about the wording of a question that the built-in checks make: what the quality check would offer to reword. */
export const wordingFindings = (activity: Activity, questions: Question[]) =>
  evaluate({ ...activity, questions }).findings.filter((f) => questions.some((q) => q.id === f.target) && (f.fix === 'text' || f.rule === 'ERR-17'))
export const POPULATE_REPAIR = `You fix the wording of interview questions in a market research study. Each question below has notes from a quality check. Rewrite only these questions so that no note applies anymore: ONE question, 35 words or fewer, neutral, grammatically correct, ${MIN_QUESTION_LENGTH} to 200 characters, keeping what the question is about. When a note says the question asks two things, keep the more important one. Reply with JSON only: {"fixes": [{"n": the question's number, "text": the new question}]}.`


/**
 * What the AI wrote is meant to need no rewording. The built-in checks read it once; a question they would still mark gets one more request, told what each note says, and its new text is used only
 * when the checks no longer mark it (the original is kept otherwise).
 */
const REPAIR_ATTEMPTS = 2

async function polished(written: Question[], activity: Activity): Promise<Question[]> {
  // A multiple-choice question with no way out gets "None of these" (mechanical, as the Fix button does it), so no note is left for it.
  const noWayOut = new Set(evaluate({ ...activity, questions: written }).findings.filter((f) => f.rule === 'QLT-L3').map((f) => f.target))
  const questions = written.map((q) => (noWayOut.has(q.id) && q.options.length < MAX_CHOICES ? { ...q, options: [...q.options, 'None of these'] } : q))
  // Up to two repair requests (Tamy, 2026-11-12: a long question still read at grade 12 after one); each is told the notes the checks still make.
  let current = questions
  for (let attempt = 0; attempt < REPAIR_ATTEMPTS; attempt++) {
    const flagged = wordingFindings(activity, current)
    if (!flagged.length) return current
    const ids = [...new Set(flagged.map((f) => f.target))]
    const list = ids.map((id) => {
      const q = current.find((x) => x.id === id)!
      return { n: current.indexOf(q) + 1, text: q.text, notes: flagged.filter((f) => f.target === id).map((f) => `${f.headline}${f.detail ? ` ${f.detail}` : ''}`) }
    })
    let raw: { fixes?: { n?: unknown; text?: unknown }[] }
    try {
      raw = await askJson<{ fixes?: { n?: unknown; text?: unknown }[] }>(
        POPULATE_REPAIR,
        [{ role: 'user', parts: [{ text: JSON.stringify(list) }] }] as Content[], false, 'writing', { slug: 'populate-repair' },
      )
    } catch (err) {
      // No model answers: the questions stay as they are.
      console.error(err)
      return current
    }
    current = current.map((q, i) => {
      const fix = (raw?.fixes ?? []).find((x) => x.n === i + 1)
      const text = typeof fix?.text === 'string' ? tidy(fix.text) : ''
      if (!text || text.length < MIN_QUESTION_LENGTH || text.length > MAX_QUESTION_LENGTH || !ids.includes(q.id)) return q
      const candidate = { ...q, text }
      return wordingFindings(activity, [candidate]).length || (refersBack(text) && !refersBack(q.text)) ? q : candidate
    })
  }
  return current
}

/** What the AI wrote, read by the built-in checks and repaired up to twice (see `polished`): also used for questions added after the study was written. */
export const polishQuestions = polished

/** The scale of a rating question the AI wrote: 3 or 5 points (the ones supported) with both ends named; the ends the question's wording suggests when the AI gave none. */
function ratingOf(scale: { max?: unknown; lowLabel?: unknown; highLabel?: unknown } | undefined, text: string): Question['rating'] {
  const max = scale?.max === 3 ? 3 : 5
  const fallback = defaultScale(text, max)
  const label = (v: unknown, other: string) => (typeof v === 'string' && tidy(v).length >= 3 && tidy(v).length <= 40 ? tidy(v) : other)
  return { max, lowLabel: label(scale?.lowLabel, fallback.lowLabel ?? ''), highLabel: label(scale?.highLabel, fallback.highLabel ?? '') }
}

/** The prompt text, for the prompt registry (src/ai/promptRegistry.ts). */
export { SYSTEM as POPULATE_SYSTEM }

/** A question the AI wrote, as the setup's Study Plan shows it (`ProposedQuestion`): marked as written by the AI, so it carries the Inferred tag there. */
export const proposedFrom = (q: Question, objectiveIds: string[] = []): ProposedQuestion => ({
  text: q.text,
  kind: q.kind,
  ...(q.options.length ? { options: q.options } : {}),
  ...(q.kind === 'rating' && q.rating ? { scale: { max: q.rating.max, lowLabel: q.rating.lowLabel, highLabel: q.rating.highLabel } } : {}),
  ...(q.label ? { label: q.label } : {}),
  ...(q.aiContext ? { context: q.aiContext } : {}),
  followUps: q.followUps,
  ...(q.objectiveId && objectiveIds.includes(q.objectiveId) ? { objective: objectiveIds.indexOf(q.objectiveId) + 1 } : {}),
  byAssistant: true,
  ...(q.url ? { url: q.url } : {}),
})

/**
 * The stimuli the researcher attached in the chat that no question shows yet, each on an open-end question of its own before the first question, so none is lost (Tamy, 2026-12-04; an
 * open-end question since descriptions were removed, Tamy 2026-12-14). Its wording is the AI's (Inferred), for the researcher to review. The question writer places stimuli where it can
 * (`populateFromType`); this is for the rest, and for questions the researcher brought, which it does not write.
 */
export function withStimuli(activity: Activity, stimuli: Stimulus[] = []): Activity {
  const placed = new Set(activity.questions.flatMap((q) => (q.stimulus ? [q.stimulus.name] : [])))
  const left = stimuli.filter((s) => !placed.has(s.name))
  if (!left.length) return activity
  const shown = left.map((stimulus): Question => {
    const kind = stimulus.kind === 'video' ? 'video' : 'image'
    return {
      ...blankQuestion('open-end'),
      id: newId(),
      text: `What's your first impression of this ${kind}?`,
      label: stimulus.name.replace(/\.[^.]+$/, ''),
      aiContext: `Understand what stands out first in the ${kind} and why it appeals or not.`,
      stimulus,
      inferred: ['text', 'label', 'aiContext'],
    }
  })
  return { ...activity, questions: [...shown, ...activity.questions] }
}
