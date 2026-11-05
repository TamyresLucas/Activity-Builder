import type { Activity, SuggestedChange } from '../types'
import { oneFix, proofreadItems, replaceRange, type Mark } from '../proofread'
import type { Finding, Report } from './types'

/**
 * The notes the Optimize tab of the left bar lists (Tamy, 2026-11-05): every open finding (built-in checks and AI notes) and every suggested improvement still waiting, one row each, Must fix
 * (Blocking) first, then the rest by what they are about in the order the study reads. The canvas is unchanged: these are the same notes the cards show, in one list.
 */
export type OptimizeNote =
  | { kind: 'finding'; id: string; target: string; finding: Finding; title: string; before?: string; after?: string }
  | { kind: 'suggestion'; id: string; target: string; change: SuggestedChange; title: string; before: string; after: string }
  /** A typo or grammar mistake the spell checker underlined (Tamy, 2026-11-05): `key` is the text it is in (see `proofreadItems`), `mark` where. */
  | { kind: 'typo'; id: string; target: string; key: string; mark: Mark; title: string; before: string; after: string }

export interface OptimizeGroup {
  target: string
  label: string
  notes: OptimizeNote[]
}

export interface OptimizeList {
  mustFix: OptimizeNote[]
  groups: OptimizeGroup[]
  /** All the notes, Must fix first, in the order shown. */
  all: OptimizeNote[]
}

/** The study-level targets, in the order they come after the questions (the Summary's cards). */
const AFTER_QUESTIONS = ['goodbye', 'goal', 'audience', 'objectives', 'background', 'interview']
const LABELS: Record<string, string> = {
  consent: 'Consent form',
  welcome: 'Welcome screen',
  goodbye: 'Goodbye message',
  goal: 'Research goal',
  audience: 'Audience profile',
  objectives: 'Learning objectives',
  background: 'Background context',
  interview: 'The interview',
}

/** The targets in the order the study reads: the consent form, the welcome, the questions, the goodbye, then the Summary's cards. */
export function targetOrder(activity: Pick<Activity, 'questions'>): string[] {
  return ['consent', 'welcome', ...activity.questions.map((q) => q.id), ...AFTER_QUESTIONS]
}

/** What a target is called in the list: "Question 3", "Welcome screen". */
export function targetLabel(activity: Pick<Activity, 'questions'>, target: string): string {
  const i = activity.questions.findIndex((q) => q.id === target)
  return i >= 0 ? `Question ${i + 1}` : (LABELS[target] ?? target)
}

/** The text a finding's ready suggestion would replace: the words it quotes, else the whole field it rewrites. */
function beforeOf(activity: Activity, f: Finding): string | undefined {
  if (f.inline?.text && f.inline.replacement) return f.inline.text
  const s = f.suggestion
  if (!s || typeof s.value !== 'string') return undefined
  const q = activity.questions.find((x) => x.id === f.target)
  if (s.field === 'text') return q?.text
  if (s.field === 'option') return s.index !== undefined ? q?.options[s.index] : undefined
  if (s.field === 'context') return q?.aiContext
  if (s.field === 'goal') return activity.goal
  if (s.field === 'audience') return activity.audienceDescription
  if (s.field === 'welcome' || s.field === 'goodbye' || s.field === 'welcomeTitle' || s.field === 'goodbyeTitle') return activity[s.field]
  return undefined
}

const afterOf = (f: Finding): string | undefined => f.inline?.replacement ?? (typeof f.suggestion?.value === 'string' ? f.suggestion.value : undefined)

/** What a suggested improvement is about: `q:<id>:text` and `combine:<a>:<b>` are about a question, the rest about the field they name. */
const targetOfChange = (c: SuggestedChange): string => {
  const [kind, first] = c.key.split(':')
  return kind === 'q' || kind === 'combine' ? first : c.key
}

/** What a proofread text is about: a question's text, Context for AI and options are about the question; a message's title about the message. */
export const targetOfKey = (key: string): string => {
  const [kind, id] = key.split(':')
  if (kind === 'q' || kind === 'c' || kind === 'o') return id
  return key === 'welcomeTitle' ? 'welcome' : key === 'goodbyeTitle' ? 'goodbye' : key
}

/** Where in a question a proofread text is, for the note's title: its options and its Context for AI are named. */
const partOfKey = (key: string): string => {
  const [kind, , index] = key.split(':')
  if (kind === 'o') return ` in option ${Number(index) + 1}`
  if (kind === 'c') return ' in Context for AI'
  if (key.endsWith('Title')) return ' in the header'
  return ''
}

/** The typo notes: one per underlined mistake in the study's texts, with the checker's best correction. `marksFor` is the proofreader's (marks already bundled and without dismissed ones). */
export function typoNotes(activity: Activity, marksFor: (key: string, text: string) => Mark[] | undefined): OptimizeNote[] {
  return proofreadItems(activity).flatMap(({ key, text }) =>
    (marksFor(key, text) ?? []).flatMap((mark): OptimizeNote[] => {
      const before = text.slice(mark.start, mark.end)
      const after = oneFix(before)?.[0] ?? mark.replacements[0]
      if (after === undefined || after === before) return []
      return [{ kind: 'typo', id: `typo:${key}:${mark.start}:${before}`, target: targetOfKey(key), key, mark, title: `${mark.label ?? 'Possible typo'}${partOfKey(key)}: “${before.trim()}”`, before, after }]
    }),
  )
}

/** A text with every one of these typo corrections made (from the end, so the earlier positions still hold). */
export function fixTypos(text: string, notes: { mark: Mark; after: string }[]): string {
  return [...notes].sort((a, b) => b.mark.start - a.mark.start).reduce((t, n) => replaceRange(t, n.mark.start, n.mark.end, n.after), text)
}

export function notesFor(activity: Activity, report: Report, typos: OptimizeNote[] = []): OptimizeList {
  const order = targetOrder(activity)
  const rank = (t: string) => {
    const i = order.indexOf(t)
    return i < 0 ? order.length : i
  }
  const notes: OptimizeNote[] = [
    ...report.findings.map((f): OptimizeNote => {
      const after = afterOf(f)
      const before = after ? beforeOf(activity, f) : undefined
      return { kind: 'finding', id: f.key, target: f.target, finding: f, title: f.summary || f.headline, ...(after ? { after } : {}), ...(before ? { before } : {}) }
    }),
    ...(activity.suggestedChanges ?? []).map((c): OptimizeNote => ({ kind: 'suggestion', id: c.id, target: targetOfChange(c), change: c, title: c.reason || `Improve ${c.label.toLowerCase()}`, before: c.original, after: c.improved })),
    ...typos,
  ]
  // A stable sort keeps the report's own order (errors first, then by impact) within one target.
  const sorted = notes.map((n, i) => ({ n, i })).sort((a, b) => rank(a.n.target) - rank(b.n.target) || a.i - b.i).map((x) => x.n)
  const isMustFix = (n: OptimizeNote) => n.kind === 'finding' && n.finding.severity === 'blocking'
  const mustFix = sorted.filter(isMustFix)
  const groups: OptimizeGroup[] = []
  for (const n of sorted.filter((x) => !isMustFix(x))) {
    const last = groups[groups.length - 1]
    if (last?.target === n.target) last.notes.push(n)
    else groups.push({ target: n.target, label: targetLabel(activity, n.target), notes: [n] })
  }
  return { mustFix, groups, all: [...mustFix, ...groups.flatMap((g) => g.notes)] }
}

/** A note that can be applied as it is: a finding with a fix to run (not one about the interview as a whole, which can only be dismissed), a suggested improvement or a typo correction. */
export const canApply = (n: OptimizeNote): boolean => n.kind !== 'finding' || n.finding.target !== 'interview'
