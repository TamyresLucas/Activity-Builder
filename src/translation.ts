import type { ActivityAction } from './state/activityReducer'
import type { Activity, Question, QuestionTranslation, Translation } from './types'

const META_TEXT = ['welcomeTitle', 'welcome', 'goodbyeTitle', 'goodbye'] as const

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
    questions: a.questions.map((q) => viewQuestion(q, t.questions[q.id])),
  }
}

/** What changed between two option lists, so the same change can be made to the written language and to the translation. */
function optionChange(old: string[], next: string[]): { kind: 'edit' } | { kind: 'insert'; at: number } | { kind: 'remove'; at: number } | { kind: 'permute'; order: number[] } {
  const firstDifference = () => {
    const i = old.findIndex((o, j) => o !== next[j])
    return i < 0 ? Math.min(old.length, next.length) : i
  }
  if (next.length === old.length + 1) return { kind: 'insert', at: firstDifference() }
  if (next.length === old.length - 1) return { kind: 'remove', at: firstDifference() }
  if (next.length === old.length) {
    const differing = next.filter((o, i) => o !== old[i]).length
    if (differing > 1) {
      // Several rows changed at once: a reorder if it is the same options in another order, otherwise edits.
      const unused = old.map((_, i) => i)
      const order = next.map((o) => {
        const at = unused.findIndex((i) => old[i] === o)
        return at < 0 ? -1 : unused.splice(at, 1)[0]
      })
      if (!order.includes(-1)) return { kind: 'permute', order }
    }
  }
  return { kind: 'edit' }
}

/**
 * Turns an edit made while viewing a translation into the actions that apply it: edits to respondent-facing text go to the
 * translation, and anything structural (adding, removing or reordering options) is made to the written language too, so the
 * two never drift apart. Everything else passes through unchanged. Without a translation in view the action is returned as is.
 */
export function routeAction(a: Activity, language: string | null, action: ActivityAction): ActivityAction[] {
  const t = active(a, language)
  if (!language || !t) return [action]

  if (action.type === 'UPDATE_META') {
    const mine = Object.keys(action.updates).filter((k) => (META_TEXT as readonly string[]).includes(k))
    if (!mine.length) return [action]
    const rest = Object.fromEntries(Object.entries(action.updates).filter(([k]) => !mine.includes(k)))
    const translation: Translation = { ...t, ...Object.fromEntries(mine.map((k) => [k, (action.updates as Record<string, unknown>)[k]])) }
    return [{ type: 'SET_TRANSLATION', language, translation }, ...(Object.keys(rest).length ? [{ type: 'UPDATE_META', updates: rest } as ActivityAction] : [])]
  }

  if (action.type === 'UPDATE_QUESTION') {
    const question = a.questions.find((q) => q.id === action.id)
    const { text, options, rating, ...own } = action.updates
    if (!question || (text === undefined && options === undefined && rating === undefined)) return [action]
    const view = viewQuestion(question, t.questions[question.id])
    const tq: QuestionTranslation = { ...t.questions[question.id] }
    const source: Partial<Question> = { ...own }
    if (text !== undefined) tq.text = text
    if (rating !== undefined) {
      if (rating.lowLabel !== view.rating.lowLabel) tq.lowLabel = rating.lowLabel
      if (rating.highLabel !== view.rating.highLabel) tq.highLabel = rating.highLabel
      if (rating.max !== view.rating.max) source.rating = { ...question.rating, max: rating.max }
    }
    if (options !== undefined) {
      const change = optionChange(view.options, options)
      const base = view.options
      if (change.kind === 'edit') tq.options = options
      else if (change.kind === 'insert') {
        tq.options = [...options]
        source.options = [...question.options.slice(0, change.at), `Option ${question.options.length + 1}`, ...question.options.slice(change.at)]
      } else if (change.kind === 'remove') {
        tq.options = base.filter((_, i) => i !== change.at)
        source.options = question.options.filter((_, i) => i !== change.at)
      } else {
        tq.options = change.order.map((i) => base[i])
        source.options = change.order.map((i) => question.options[i])
      }
    }
    const translation: Translation = { ...t, questions: { ...t.questions, [question.id]: tq } }
    return [...(Object.keys(source).length ? [{ type: 'UPDATE_QUESTION', id: action.id, updates: source } as ActivityAction] : []), { type: 'SET_TRANSLATION', language, translation }]
  }

  return [action]
}
