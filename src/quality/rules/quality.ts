import { RECOMMENDED_MAX_MINUTES, RECOMMENDED_MAX_OPEN_ENDED, hasFollowUps, estimateMinutes } from '../../methods'
import { coverageKey, messagesKey, wordingKey } from '../../ai/wording'
import { repeatedQuestionIds } from './errors'
import { missingWelcomeInstructions, missingWelcomeItems } from '../welcome'
import { welcomeWithBasics } from '../../messages'
import { isDemographic } from '../demographics'
import { PRACTICE_TITLES, briefKey, localBriefNotes } from '../brief'
import { splitFor } from '../../objectiveSplit'
import { MIN_OBJECTIVES, MIN_QUESTION_LENGTH, RECOMMENDED_QUESTION_LENGTH, objectivesOf } from '../../types'
import { METHODS } from '../../methods'
import { researchTypeInfo } from '../../researchTypes'
import { finding, quote, words, type Rule } from './helpers'
import { SPOKEN_WORDS } from './local'

/** Quality issues: it works, but it hurts data quality or length. Impact sets how many points an open issue deducts. */

export const MAX_OPEN_ENDED = RECOMMENDED_MAX_OPEN_ENDED
export const MAX_QUESTION_WORDS = SPOKEN_WORDS

/** QLT-4: the interview likely runs long (worst case: every question probed fully): high impact over the recommended 30 minutes. */
const tooLong: Rule = ({ activity }) => {
  const minutes = estimateMinutes(activity)
  if (minutes <= RECOMMENDED_MAX_MINUTES) return []
  return [finding({ rule: 'QLT-4', category: 'quality', impact: 'high', target: 'interview', headline: `Keep interviews to ${RECOMMENDED_MAX_MINUTES} minutes or less to hold quality; this one is estimated at ${minutes}.`, detail: 'Cut or merge questions, or lower probe depth on lower-priority ones.', fix: 'structure', about: 'long' })]
}

/**
 * QLT-RT: a question whose type the study's research type excludes (the table's "Excluded Question Types": screen recording for the types without a computer
 * task). The type may be a wrong guess, so this only warns (medium); the researcher's questions are never changed.
 */
const kindNotSuited: Rule = ({ activity }) => {
  if (activity.method !== 'ai-interview' || !activity.researchType) return []
  const type = researchTypeInfo(activity.researchType)
  return activity.questions
    .filter((q) => type.excludes.includes(q.kind))
    .map((q) =>
      finding({
        rule: 'QLT-RT',
        category: 'quality',
        impact: 'medium',
        target: q.id,
        headline: type.id === 'unknown' ? `A ${METHODS['ai-interview'].labels[q.kind] ?? q.kind} question doesn’t suit a study whose type isn’t known yet.` : `A ${METHODS['ai-interview'].labels[q.kind] ?? q.kind} question doesn’t suit ${type.label}.`,
        detail: 'Change its type, or change the research method in the Summary.',
        fix: 'kind',
        about: `${type.id}:${q.kind}`,
      }),
    )
}

/** QLT-DEV: a screen recording question while Settings doesn't let respondents use a computer: nobody could answer it (high). */
const needsComputer: Rule = ({ activity }) =>
  !METHODS[activity.method].options.devices || !activity.options || activity.options.computer
    ? []
    : activity.questions
        .filter((q) => q.kind === 'screen-recording')
        .map((q) => finding({ rule: 'QLT-DEV', category: 'quality', impact: 'high', target: q.id, headline: 'This question records the respondent’s screen, but Settings doesn’t allow computers.', detail: 'Allow Computer in Settings, or change the question type.', fix: 'kind', about: 'no-computer' }))

const YES_NO = /^\s*(?:do|did|does|has|have|had|is|are|was|were|would|can|could|will|should)\b/i

/** QLT-7: yes/no phrasing on a probed open-ended question (medium). */
const yesNo: Rule = ({ activity }) =>
  activity.questions.flatMap((q) => {
    if (!hasFollowUps(activity.method, q.kind) || q.followUps === 0 || !YES_NO.test(q.text)) return []
    // The words that open the question are marked on the text, with the note in the card on them (a rewording recommendation lives on the words, not in the list).
    const opener = q.text.trimStart().split(/\s+/).slice(0, 4).join(' ')
    return [finding({ rule: 'QLT-7', category: 'quality', impact: 'medium', target: q.id, headline: `Avoid starting open questions with a yes/no verb, as in ${quote(words(q.text).slice(0, 4).join(' '))}.`, inline: q.text.includes(opener) ? { text: opener } : undefined, fix: 'text', about: q.text })]
  })

/** QLT-11: more than 15 open-ended questions; shown on open-ended question 16 and beyond (medium). */
const manyOpenEnded: Rule = ({ activity }) => {
  let n = 0
  return activity.questions.flatMap((q) => {
    if (q.kind !== 'open-end') return []
    n += 1
    if (n <= MAX_OPEN_ENDED) return []
    return [finding({ rule: 'QLT-11', category: 'quality', impact: 'medium', target: q.id, headline: `Keep open-ended questions to ${MAX_OPEN_ENDED} or fewer; this is number ${n}.`, detail: 'Convert some to closed-ended, merge similar ones, or lower probe depth.', fix: 'structure', about: String(n) })]
  })
}

/** QLT-14: long for a spoken question; where an AI moderator reads the questions aloud (low). */
const longSpoken: Rule = ({ activity, config }) => {
  if (!config.aiModerator) return []
  return activity.questions.flatMap((q) => {
    const n = words(q.text).length
    if (n <= MAX_QUESTION_WORDS) return []
    return [finding({ rule: 'QLT-14', category: 'quality', impact: 'low', target: q.id, headline: `Keep spoken questions to ${MAX_QUESTION_WORDS} words or fewer; this one has ${n}, which is long to hear read aloud.`, detail: 'Shorten it.', inline: { text: q.text }, fix: 'text', about: q.text })]
  })
}

/** QLT-LONG: a long question where an AI moderator doesn't read it aloud (self-paced, live interview): over 200 characters tires respondents (low). */
const longRead: Rule = ({ activity, config }) => {
  if (config.aiModerator) return []
  return activity.questions.flatMap((q) =>
    q.text.length <= RECOMMENDED_QUESTION_LENGTH
      ? []
      : [finding({ rule: 'QLT-LONG', category: 'quality', impact: 'low', target: q.id, headline: `Avoid anything longer than ${RECOMMENDED_QUESTION_LENGTH} characters: long questions cause cognitive fatigue, so respondents speed through or abandon the survey.`, inline: { text: q.text }, fix: 'text', about: q.text })],
  )
}

/** A rewrite of a whole text with no exact words to point at: the whole text is the words, and the rewrite replaces it. */
/** The most characters a note (its first sentence and what follows) has in the list under a card; a longer one is shown on the words of the text it is about, in a card there. */
export const MAX_LIST_NOTE = 140

const wholeText = (text: string, replacement: string) => ({ text, replacement, primary: true })

/** The AI review's note on a question (until the AI-judged checks replace it): a medium quality issue with the AI's suggested wording. */
/**
 * A note the text has already taken: its suggested wording is the text now, or the words it quotes are gone with nothing else to offer (Tamy's test, 2026-11-12: a drafted question showed the note
 * that its own wording had answered). It no longer stands.
 */
const noteTaken = (q: { text: string; qualitySuggestion?: string; qualityQuote?: string }) =>
  (!!q.qualitySuggestion && q.qualitySuggestion.trim() === q.text.trim()) || (!!q.qualityQuote && !q.text.includes(q.qualityQuote) && !q.qualitySuggestion)

const aiNote: Rule = ({ activity }) =>
  activity.questions.flatMap((q) =>
    q.qualityNote && !noteTaken(q)
      ? [finding({ rule: 'QLT-AI', summary: q.qualityTitle ?? (q.qualityKind === 'engagement' ? 'Make the question more engaging.' : undefined), category: 'quality', impact: q.qualityKind === 'engagement' ? 'low' : 'medium', target: q.id, headline: q.qualityNote, inline: q.qualityQuote && q.qualityReplacement !== undefined && q.text.includes(q.qualityQuote) ? { text: q.qualityQuote, replacement: q.qualityReplacement, primary: true } : q.qualitySuggestion && q.text.trim() ? wholeText(q.text, q.qualitySuggestion) : undefined, suggestion: q.qualitySuggestion ? { field: 'text', value: q.qualitySuggestion, label: 'Use the suggested wording' } : undefined, fix: 'text', about: q.qualityNote })]
      : [],
  )

/** QLT-AI: a note from the activity-level quality check on a question (medium), with its rewording as the suggestion. */
const reviewNote: Rule = ({ activity }) =>
  activity.questions.flatMap((q) =>
    q.reviewNote
      ? [finding({ rule: 'QLT-AI', summary: q.reviewTitle, category: 'quality', impact: 'medium', target: q.id, headline: q.reviewNote, inline: q.reviewQuote && q.reviewReplacement !== undefined && q.text.includes(q.reviewQuote) ? { text: q.reviewQuote, replacement: q.reviewReplacement } : q.reviewSuggestion && q.text.trim() ? wholeText(q.text, q.reviewSuggestion) : undefined, suggestion: q.reviewSuggestion ? { field: 'text', value: q.reviewSuggestion, label: 'Use the suggested wording' } : undefined, fix: 'text', about: `review:${q.reviewNote}` })]
      : [],
  )

/** QLT-CTX: the AI found the Context for AI too generic to guide probing, a script, or silent about what a good answer holds (medium). Length is not judged. */
const aiContextNote: Rule = ({ activity }) =>
  activity.questions.flatMap((q) =>
    q.contextNote
      ? [finding({ rule: 'QLT-CTX', category: 'quality', impact: 'medium', target: q.id, headline: q.contextNote, suggestion: q.contextSuggestion ? { field: 'context', value: q.contextSuggestion, label: 'Use the suggested Context for AI' } : undefined, fix: 'context', about: `${q.aiContext}:${q.contextNote}` })]
      : [],
  )

/**
 * QLT-MERGE: the AI found the question asks the same thing as an earlier one even though the words and options differ. The recommendation is to combine them ("Combine Questions N and M.",
 * on both questions); Apply has the AI write the combined question in the earlier one's place and removes the later one. It stands while neither question has been reworded (low impact).
 */
const overlappingQuestion: Rule = ({ activity }) =>
  activity.questions.flatMap((q, j) => {
    const ai = q.repeatOf
    const at = ai ? activity.questions.findIndex((x) => x.id === ai.id) : -1
    // The deterministic repeated-question error already covers a question that repeats an earlier one by its words or options.
    if (!ai || at < 0 || at >= j || wordingKey(activity.questions[at]) !== ai.key) return []
    if (repeatedQuestionIds(activity).has(q.id)) return []
    // On both questions: applying it on either combines them.
    const spec = { rule: 'QLT-MERGE', category: 'quality' as const, impact: 'low' as const, summary: `Combine Questions ${at + 1} and ${j + 1}.`, headline: reasonOf(ai.note).replace(/^./, (c) => c.toUpperCase()) || ai.note, detail: [ai.combined ? `Combined: ${ai.combined}` : '', `Combining merges Question ${j + 1} into Question ${at + 1}.`].filter(Boolean).join(' '), fix: 'text' as const, about: `${at}:${ai.note}` }
    return [finding({ ...spec, target: q.id, related: ai.id }), finding({ ...spec, target: ai.id, related: q.id })]
  })

/**
 * QLT-FOCUS: the AI found the question has no single focus (one job per question), so its answers blur. The note says what it mixes; the detail offers the focus it could have in one line.
 * Stands until the question text is edited (medium).
 */
/** The question rewritten with one focus, when the AI gave one that reads as a question (an older review gave the focus as a line, which is not offered as wording). */
const focusRewrite = (q: { text: string; focusSuggestion?: string }) => {
  const s = q.focusSuggestion?.trim()
  return s && s.length >= MIN_QUESTION_LENGTH && /[?:]$|\?/.test(s) && s !== q.text.trim() ? s : undefined
}

const noSingleFocus: Rule = ({ activity }) =>
  activity.questions.flatMap((q) =>
    q.focusNote ? [finding({ rule: 'QLT-FOCUS', category: 'quality', impact: 'medium', target: q.id, headline: q.focusNote, suggestion: focusRewrite(q) ? { field: 'text', value: focusRewrite(q)!, label: 'Use the suggested wording' } : undefined, inline: q.text.trim() ? { text: q.text, replacement: focusRewrite(q) } : undefined, fix: 'text', about: q.focusNote })] : [],
  )

/**
 * QLT-TOPIC: the AI found the question builds on a topic an earlier one may already have drawn out (not a repeat), so respondents may give the same answer again. The suggestion is the question
 * reworded to invite new detail beyond what they have already shared. Stands while neither question has been reworded (low).
 */
const sameTopic: Rule = ({ activity }) =>
  activity.questions.flatMap((q, j) => {
    const t = q.topicOverlap
    const at = t ? activity.questions.findIndex((x) => x.id === t.id) : -1
    if (!t || at < 0 || at >= j || wordingKey(activity.questions[at]) !== t.key) return []
    // A question already reported as a repeat gets that finding, not this one.
    if (q.repeatOf || repeatedQuestionIds(activity).has(q.id)) return []
    return [finding({ rule: 'QLT-TOPIC', category: 'quality', impact: 'low', target: q.id, headline: `Ask for new detail beyond Question ${at + 1}: ${t.note}`, related: t.id, suggestion: t.suggestion ? { field: 'text', value: t.suggestion, label: 'Invite new detail' } : undefined, inline: q.text.trim() ? { text: q.text, replacement: t.suggestion } : undefined, fix: 'text', about: `${at}:${t.note}` })]
  })

/** QLT-OBJ: the study has questions but fewer than two learning objectives (none, or one). A suggestion only: it never blocks (medium). */
const noObjectives: Rule = ({ activity }) =>
  objectivesOf(activity).length >= MIN_OBJECTIVES || !activity.questions.length
    ? []
    : [finding({ rule: 'QLT-OBJ', category: 'quality', impact: 'medium', target: 'objectives', headline: objectivesOf(activity).length ? 'Add at least one more learning objective: a study needs at least two.' : 'Say what the study should learn: add at least two learning objectives.', detail: 'The quality check reads your questions against them, to see whether every topic has a question and whether questions overlap, and each question can be linked to the one it serves.', fix: 'objectives', about: String(objectivesOf(activity).length) })]

/**
 * QLT-OBJGAP: a learning objective no question covers, so the study never asks about that topic. When the AI has read the questions against the objectives (Run quality check) and
 * nothing has changed since, its reading decides, by meaning and whatever the questions are linked to; its note says what is missing and a question that would cover it. Without
 * that (no model answered, or the study changed), it is the objectives no question is linked to, once some questions are linked (low).
 */
const objectiveWithoutQuestion: Rule = ({ activity }) => {
  const objectives = objectivesOf(activity)
  const review = activity.coverageReview
  if (review && review.key === coverageKey(activity))
    return review.gaps.flatMap((g) => {
      const o = objectives.find((x) => x.id === g.objectiveId)
      // One item for each topic with no question; with a question to add it is shown as a recommendation to create it (see `addQuestion`), otherwise as a note.
      return o ? [finding({ rule: 'QLT-OBJGAP', category: 'quality', impact: 'medium', target: 'objectives', headline: g.note, detail: `Learning objective: ${o.text}`, addQuestion: g.question ? { text: g.question } : undefined, related: o.id, fix: 'objectives', about: `${o.id}:${g.note}` })] : []
    })
  // Without a reading, the AI is asked (see `useCoverageReview`) and its recommended question is what shows; this plain note is only for when no model could answer.
  if (activity.coverageFailedKey !== coverageKey(activity) || !activity.questions.some((q) => q.objectiveId)) return []
  return objectives.flatMap((o) => (activity.questions.some((q) => q.objectiveId === o.id) ? [] : [finding({ rule: 'QLT-OBJGAP', category: 'quality', impact: 'low', target: 'objectives', headline: `No question is linked to “${o.text.replace(/[.]+$/, '')}”: add one that asks about it, link an existing one, or remove the objective.`, fix: 'objectives', about: o.id })]))
}

/**
 * The reason in a combine note, for the card: the AI's opening ("Combine Question 6 and Question 7 as …") and its closing remark that one question is enough ("…, and a single question can capture
 * …") are left out, since the card leads with the numbers and the button says it. What is left says only what the two have in common.
 */
export const reasonOf = (note: string) =>
  note
    .replace(/^\s*(?:combine|merge)\s+questions?\s+\d+(?:\s*(?:,|and|&)\s*(?:questions?\s+)?\d+)*\s*(?:as|because|since|:|-|–|—)?\s*/i, '')
    .replace(/[,;]?\s*(?:and|so|since|because)?\s*(?:a|one)\s+(?:single\s+)?(?:combined\s+)?question\s+(?:is|would be|can|could|will|should|may|might)\b[^.]*\.?\s*$/i, '.')
    .trim()

/**
 * QLT-OBJCOMBINE: the AI found an objective with more questions than it needs: two that one question could replace. Shown on the objectives, with the combined wording; Apply merges the two (or makes them
 * distinct) the way it does for overlapping questions. Only while the AI's reading stands, and not for two questions already reported as overlapping (low).
 */
const questionsToCombine: Rule = ({ activity }) => {
  const review = activity.coverageReview
  if (!review || review.key !== coverageKey(activity)) return []
  return (review.combine ?? []).flatMap((c) => {
    const o = objectivesOf(activity).find((x) => x.id === c.objectiveId)
    const [a, b] = c.questionIds.map((id) => activity.questions.findIndex((q) => q.id === id))
    if (!o || a < 0 || b < 0) return []
    // The overlapping-question finding already says it on the question card.
    if (activity.questions[a].repeatOf?.id === c.questionIds[1] || activity.questions[b].repeatOf?.id === c.questionIds[0]) return []
    // It leads with the numbers of the questions to combine; the AI's own opening ("Combine Question 6 and Question 7 as …") is not said twice.
    const reason = reasonOf(c.note)
    const headline = reason ? `${reason.charAt(0).toUpperCase()}${reason.slice(1)}` : c.note
    return [finding({ rule: 'QLT-OBJCOMBINE', category: 'quality', impact: 'low', target: 'objectives', summary: `Combine Questions ${a + 1} and ${b + 1}.`, headline, detail: [c.question ? `Combined: ${c.question}` : '', `Learning objective: ${o.text}`].filter(Boolean).join(' '), related: c.objectiveId, fix: 'text', about: `${c.objectiveId}:${c.questionIds.join(':')}` })]
  })
}

/**
 * QLT-OBJSPLIT: several learning objectives typed on one line, which reads as one very long objective. The note recommends splitting it into separate objectives, with the parts shown; Apply
 * makes them separate lines. The AI's reading decides while it stands; before it (and without a model) the obvious cases are found by rules (medium).
 */
/**
 * QLT-OBJWORD: a learning objective, as the researcher wrote or edited it, that does not follow research design practice (vague, bundles a method or a decision, leading, too broad, not about the
 * audience). The AI's reading says what to improve and gives the objective rewritten; Apply puts it in place and keeps the questions linked to it. Only while the AI's reading stands (low).
 */
const objectiveWording: Rule = ({ activity }) => {
  const review = activity.coverageReview
  if (!review || review.key !== coverageKey(activity)) return []
  return (review.wording ?? []).flatMap((w) => {
    const o = objectivesOf(activity).find((x) => x.id === w.objectiveId)
    // A bundled objective is split first (its own note); reword what is left.
    if (!o || splitFor(activity, o, true)) return []
    return [finding({ rule: 'QLT-OBJWORD', category: 'quality', impact: 'low', target: 'objectives', headline: w.note, detail: `Learning objective: ${o.text}`, suggestion: { field: 'objective', value: w.suggestion, index: objectivesOf(activity).indexOf(o), label: 'Use the suggested objective' }, related: o.id, fix: 'objectives', about: `${o.id}:${o.text}:${w.note}` })]
  })
}

const objectiveToSplit: Rule = ({ activity }) => {
  const review = activity.coverageReview
  const aiStands = !!review && review.key === coverageKey(activity)
  return objectivesOf(activity).flatMap((o) => {
    const s = splitFor(activity, o, aiStands)
    if (!s) return []
    return [finding({ rule: 'QLT-OBJSPLIT', category: 'quality', impact: 'medium', target: 'objectives', headline: s.note ?? 'This line holds several learning objectives, so it reads as one very long objective.', detail: `Split into: ${s.parts.map((p, i) => `${i + 1}. ${p}`).join(' ')}`, related: o.id, fix: 'objectives', about: `${o.id}:${o.text}` })]
  })
}

/**
 * QLT-5: the AI found the question is outside what the study sets out to learn (medium): when it read the study against the learning objectives and found the question serves none of them
 * (a question the researcher linked to an objective is not reported), or, from the wording review, that it addresses neither the goal nor the audience profile. The recommendation is to remove it:
 * "Not linked to a learning objective." with one short reason, Dismiss to keep it, Link to objective and Remove. Questions that fit get no message.
 */
const outOfScope: Rule = ({ activity }) => {
  const review = activity.coverageReview?.key === coverageKey(activity) ? activity.coverageReview : undefined
  return activity.questions.flatMap((q) => {
    // A blank question has its own error ("Question is blank"); it is not also called out of scope.
    if (!q.text.trim() || isDemographic(q.text)) return []
    const reading = !q.objectiveId ? review?.assignments?.find((a) => a.questionId === q.id && a.objectiveId === null)?.note : undefined
    const note = reading ?? q.scopeNote
    // Says why it is flagged (it serves no learning objective) and what the two ways out are; the card offers Link to objective beside Remove (feedback, 2026-11-05: what linking does was unclear).
    return note ? [finding({ rule: 'QLT-5', summary: 'Not linked to a learning objective.', category: 'quality', impact: 'medium', target: q.id, headline: `${note.replace(/[.\s]*$/, '.')} ${/\bremove\b/i.test(note) ? 'You can also link it to the objective it serves.' : 'Link it to the objective it serves, or remove it.'}`, fix: 'text', about: note })] : []
  })
}

/** The AI's notes on confusing or badly written answer options: a medium quality issue each, with its rewording as the suggestion. */
const aiOptionNotes: Rule = ({ activity }) =>
  activity.questions.flatMap((q) =>
    (q.optionNotes ?? [])
      // A note only stands while the option still reads as it did when the AI looked at it.
      .filter((n) => q.options[n.index] === n.option && n.option.trim())
      .map((n) =>
        finding({
          rule: 'QLT-AI',
          summary: n.title ?? (n.kind === 'engagement' ? 'Make the option more engaging.' : 'Make the option clearer.'),
          option: n.index,
          category: 'quality',
          impact: n.kind === 'engagement' ? 'low' : 'medium',
          target: q.id,
          headline: `Option ${n.index + 1}: ${n.note}`,
          inline: n.quote && n.replacement !== undefined && q.options[n.index].includes(n.quote) ? { text: n.quote, replacement: n.replacement, primary: true } : n.suggestion ? wholeText(q.options[n.index], n.suggestion) : undefined,
          suggestion: n.suggestion ? { field: 'option', index: n.index, value: n.suggestion, label: 'Use the suggested wording' } : undefined,
          fix: 'options',
          about: `${n.index}:${n.option}:${n.note}`,
        }),
      ),
  )

/**
 * QLT-WEL: the welcome message leaves out basics respondents expect before they start (market research codes and survey-introduction guides):
 * what it is about, how long it takes, privacy and use of answers, that taking part is voluntary, and for interviews that an AI moderates and that
 * it is recorded. The AI's rewrite of the paragraph that includes them is offered as the suggestion when it has written one (medium when three or more are missing).
 */
const welcomeBasics: Rule = ({ activity }) => {
  const missing = missingWelcomeItems(activity)
  if (!missing.length) return []
  const review = activity.messageReview
  const rewrite = review && review.key === messagesKey(activity) ? review.welcome?.suggestion : undefined
  const summary = 'Add the basics respondents expect before they start.'
  const headline = `Tell them ${missing.length < 2 ? missing[0].label : `${missing.slice(0, -1).map((m) => m.label).join(', ')} and ${missing[missing.length - 1].label}`}.`
  // A note this long does not fit a card in the list (it wraps to many lines and its buttons would move): it goes on the paragraph, in the card on its words, with the version that includes the basics as its Apply.
  const text = activity.welcome ?? ''
  const included = welcomeWithBasics(activity, missing, rewrite)
  const inline = `${summary} ${headline}`.length > MAX_LIST_NOTE && text.trim() ? { text, replacement: included, primary: true, message: `${summary} ${headline}` } : undefined
  return [
    finding({
      rule: 'QLT-WEL',
      category: 'quality',
      impact: missing.length >= 3 ? 'medium' : 'low',
      target: 'welcome',
      part: 'body',
      summary,
      headline,
      inline,
      suggestion: rewrite ? { field: 'welcome', value: rewrite, label: 'Use the version that includes them' } : undefined,
      fix: 'welcome',
      about: missing.map((m) => m.id).join(','),
    }),
  ]
}

/**
 * ERR-20: the welcome leaves out an instruction respondents must follow to take part safely and be heard: a quiet, private place, not while driving, their microphone (and camera),
 * a stable connection (design review, 2026-12-18). Blocking: the study cannot be published without them. Apply adds the missing ones as bullets under "Before you start:".
 */
const welcomeInstructions: Rule = ({ activity }) => {
  const missing = missingWelcomeInstructions(activity)
  if (!missing.length) return []
  const value = welcomeWithBasics(activity, missing)
  const video = activity.options?.recordVideo
  const short = missing.map((m) => (m.id === 'devices' && !video ? 'microphone' : (m.short ?? m.label)))
  return [
    finding({
      rule: 'ERR-20',
      category: 'error',
      target: 'welcome',
      part: 'body',
      headline: `Add to the welcome: ${short.join(', ')}.`,
      suggestion: value ? { field: 'welcome', value, label: 'Add the instructions' } : undefined,
      fix: 'welcome',
      about: missing.map((m) => m.id).join(','),
    }),
  ]
}

/** The AI's recommendations for the welcome and goodbye headers and paragraphs: wording that suits the research goal and audience (low impact). They stand while the text and goal are as the AI saw them. */
const aiMessageNotes: Rule = ({ activity }) => {
  const review = activity.messageReview
  if (!review || review.key !== messagesKey(activity)) return []
  const fields = [
    { field: 'welcomeTitle', target: 'welcome', part: 'title', fix: 'welcome' },
    { field: 'welcome', target: 'welcome', part: 'body', fix: 'welcome' },
    { field: 'goodbyeTitle', target: 'goodbye', part: 'title', fix: 'goodbye' },
    { field: 'goodbye', target: 'goodbye', part: 'body', fix: 'goodbye' },
  ] as const
  const basicsMissing = missingWelcomeItems(activity).length > 0
  return fields.flatMap(({ field, target, part, fix }) => {
    const rec = review[field]
    // When basics are missing, the welcome paragraph's rewrite is offered with that message instead.
    if (!rec || (field === 'welcome' && basicsMissing)) return []
    return [
      finding({
        rule: 'QLT-AI',
        summary: rec.title ?? (part === 'title' ? 'Make the header more engaging.' : 'Make the message more engaging.'),
        category: 'quality',
        impact: 'low',
        target,
        part,
        headline: rec.note,
        // A rewrite of the paragraph is shown on the paragraph itself; a header's stays a card.
        inline: part === 'body' && rec.suggestion && (activity[field] ?? '').trim() ? wholeText(activity[field] ?? '', rec.suggestion) : undefined,
        suggestion: rec.suggestion ? { field, value: rec.suggestion, label: 'Use the suggested wording' } : undefined,
        fix,
        about: `${field}:${rec.note}`,
      }),
    ]
  })
}

/**
 * QLT-BRIEF: the research goal or the audience profile falls short of the built-in best practices (`src/quality/brief.ts`), shown as a note on its card (medium).
 * The AI's note from the last check stands while the goal, audience and method are as it read them; until there is one, the practices a pattern can check (a goal set to confirm a belief,
 * an audience that is everybody, no place or criterion …) are noted without the AI.
 */
const briefNotes: Rule = ({ activity }) => {
  const local = localBriefNotes(activity)
  const ai = activity.briefReview && activity.briefReview.key === briefKey(activity) ? activity.briefReview : undefined
  return (['goal', 'audience'] as const).flatMap((target) => {
    // An audience profile chosen from the project's is the project's to word: it is not reviewed here.
    if (target === 'audience' && activity.audienceSelection) return []
    const text = target === 'goal' ? activity.goal : activity.audienceDescription
    // The AI's review decides while it stands for this text (including when it found nothing); the patterns stand in until there is one.
    const note = text?.trim() ? (ai ? ai[target] : local[target]) : undefined
    if (!note) return []
    return [
      finding({
        rule: 'QLT-BRIEF',
        summary: PRACTICE_TITLES[note.practice] ?? (target === 'goal' ? 'Improve the research goal.' : 'Improve the audience profile.'),
        category: 'quality',
        impact: 'medium',
        target,
        headline: note.note,
        // A rewrite of the research goal is shown on the goal itself; the audience profile's stays a card.
        inline: target === 'goal' && note.suggestion && text?.trim() ? wholeText(text, note.suggestion) : undefined,
        suggestion: note.suggestion ? { field: target, value: note.suggestion, label: 'Use the suggested wording' } : undefined,
        fix: target,
        about: `${note.practice}:${note.note}`,
      }),
    ]
  })
}

/** QLT-AUD: no audience profile is chosen (medium). The AI weighs every question against it, so without one it can't tell whether a question suits the people taking part. */
const audienceMissing: Rule = ({ activity }) =>
  (activity.audienceDescription ?? '').trim() || activity.audienceSelection
    ? []
    : [finding({ rule: 'QLT-AUD', category: 'quality', impact: 'medium', target: 'audience', headline: 'Choose who this study is for: all the audience profiles of the project, or one. The AI uses it to check that your questions suit them.', fix: 'audience', about: '' })]

export const qualityRules: Rule[] = [tooLong, kindNotSuited, needsComputer, yesNo, manyOpenEnded, longSpoken, longRead, aiNote, reviewNote, aiOptionNotes, aiContextNote, overlappingQuestion, sameTopic, noSingleFocus, noObjectives, objectiveWithoutQuestion, questionsToCombine, objectiveToSplit, objectiveWording, outOfScope, welcomeBasics, welcomeInstructions, aiMessageNotes, audienceMissing, briefNotes]

