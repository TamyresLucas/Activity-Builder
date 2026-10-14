import { RESEARCH_METHOD_LABELS, type Activity, type Question } from '../../types'
import { METHODS, type MethodConfig } from '../../methods'
import type { Category, Finding, FixTarget, Impact, Suggestion } from '../types'

/** What every rule gets: the written-language activity (never a translated view) and its method's configuration. */
export interface Ctx {
  activity: Activity
  config: MethodConfig
  methodLabel: string
}

export type Rule = (ctx: Ctx) => Finding[]

export const makeCtx = (activity: Activity): Ctx => ({ activity, config: METHODS[activity.method], methodLabel: RESEARCH_METHOD_LABELS[activity.method] })

/** A small, stable string hash (djb2): enough to tell whether the text a finding is about has changed. */
export function hash(text: string): string {
  let h = 5381
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0
  return (h >>> 0).toString(36)
}

export const words = (text: string) => text.trim().split(/\s+/).filter(Boolean)

/** Wraps text in typographic quotes so a message names the exact words at fault. */
export const quote = (text: string, max = 60) => {
  const t = text.replace(/\s+/g, ' ').trim()
  return `‘${t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t}’`
}

/** Lists numbers the way a sentence does: "1", "1 and 3", "1, 3 and 5". */
export const list = (items: (string | number)[]) => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`)

interface Spec {
  rule: string
  category: Category
  impact?: Impact
  target: string
  headline: string
  detail?: string
  suggestion?: Suggestion
  fix: FixTarget
  part?: 'title' | 'body'
  /** The text the finding is about: its hash goes in the key, so editing that text ends a dismissal. */
  about: string
}

export function finding({ about, impact, ...spec }: Spec): Finding {
  return { ...spec, impact: impact ?? 'none', key: `${spec.rule}|${spec.target}|${hash(about)}` }
}

/** The numbered position of a question among all of them, for messages. */
export const numberOf = (questions: Question[], q: Question) => questions.indexOf(q) + 1

export const isChoice = (q: Question) => q.kind === 'select-one' || q.kind === 'select-multiple' || q.kind === 'ranking'
