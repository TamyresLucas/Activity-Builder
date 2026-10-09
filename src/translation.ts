import type { ActivityAction } from './state/activityReducer'
import { sourceKey } from './ai/translate'
import type { Activity, Question, QuestionTranslation, Translation } from './types'

const withEdited = (t: Translation, keys: string[]): Translation => (keys.length ? { ...t, edited: [...new Set([...(t.edited ?? []), ...keys])] } : t)

const META_TEXT = ['welcomeTitle', 'welcome', 'goodbyeTitle', 'goodbye', 'consentForm'] as const

/** The translation being viewed, if `language` is another language than the one the activity is written in and a translation exists. */
const active = (a: Activity, language: string | null) => (language && language !== a.options.language ? a.translations?.[language] : undefined)

const viewQuestion = (q: Question, t?: QuestionTranslation): Question =>
  t
    ? {
        ...q,
        text: t.text ?? q.text,
        // Options are only swapped when they still line up with the question's own.
        options: t.options && t.options.length === q.options.length ? t.options : q.options,
        rating: { ...q.rating, lowLabel: t.lowLabel ?? q.rating.lowLabel, highLabel: t.highLabel ?? q.rating.highLabel },
      }
    : q

/**
 * The activity as a respondent would read it in `language`: the respondent-facing text from the translation, everything else
 * (questions, their order, types, settings) from the activity itself.
 */
export function translatedView(a: Activity, language: string | null): Activity {
  const t = active(a, language)
  if (!t) return a
  return {
    ...a,
    welcomeTitle: t.welcomeTitle ?? a.welcomeTitle,
    welcome: t.welcome ?? a.welcome,
    goodbyeTitle: t.goodbyeTitle ?? a.goodbyeTitle,
    goodbye: t.goodbye ?? a.goodbye,
    // Each language has its own consent form: the written language's is not shown (and the other way round).
    consentForm: t.consentForm,
    questions: a.questions.map((q) => viewQuestion(q, t.questions[q.id])),
  }
}

/**
 * Turns an edit made while viewing a translation into the actions that apply it: edits to respondent-facing text (and the
 * language's own consent form) go to the translation. The structure is locked in a translation, so changes to which options a
 * question has, or in what order, are dropped. Everything else passes through unchanged. Without a translation in view the
 * action is returned as is.
 */
export function routeAction(a: Activity, language: string | null, action: ActivityAction): ActivityAction[] {
  const t = active(a, language)
  if (!language || !t) return [action]

  if (action.type === 'UPDATE_META') {
    const mine = Object.keys(action.updates).filter((k) => (META_TEXT as readonly string[]).includes(k))
    if (!mine.length) return [action]
    const rest = Object.fromEntries(Object.entries(action.updates).filter(([k]) => !mine.includes(k)))
    const translation: Translation = withEdited({ ...t, ...Object.fromEntries(mine.map((k) => [k, (action.updates as Record<string, unknown>)[k]])) }, mine.filter((k) => k !== 'consentForm'))
    return [{ type: 'SET_TRANSLATION', language, translation }, ...(Object.keys(rest).length ? [{ type: 'UPDATE_META', updates: rest } as ActivityAction] : [])]
  }

  if (action.type === 'UPDATE_QUESTION') {
    const question = a.questions.find((q) => q.id === action.id)
    const { text, options, rating, ...own } = action.updates
    if (!question || (text === undefined && options === undefined && rating === undefined)) return [action]
    const view = viewQuestion(question, t.questions[question.id])
    const tq: QuestionTranslation = { ...t.questions[question.id] }
    const source: Partial<Question> = { ...own }
    const edits: string[] = []
    if (text !== undefined) {
      tq.text = text
      edits.push(sourceKey.text(question.id))
    }
    if (rating !== undefined) {
      if (rating.lowLabel !== view.rating.lowLabel) {
        tq.lowLabel = rating.lowLabel
        edits.push(sourceKey.low(question.id))
      }
      if (rating.highLabel !== view.rating.highLabel) {
        tq.highLabel = rating.highLabel
        edits.push(sourceKey.high(question.id))
      }
      if (rating.max !== view.rating.max) source.rating = { ...question.rating, max: rating.max }
    }
    if (options !== undefined) {
      // Only the text of one option at a time can change here; adding, removing or reordering options is not possible in a translation.
      if (options.length !== view.options.length || options.filter((o, i) => o !== view.options[i]).length > 1) return []
      tq.options = options
    }
    const translation: Translation = withEdited({ ...t, questions: { ...t.questions, [question.id]: tq } }, edits)
    return [...(Object.keys(source).length ? [{ type: 'UPDATE_QUESTION', id: action.id, updates: source } as ActivityAction] : []), { type: 'SET_TRANSLATION', language, translation }]
  }

  return [action]
}
