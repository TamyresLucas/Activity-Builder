import { objectivesOf, type Activity, type SuggestedChange } from '../types'
import type { ChatBlock } from '../ai/useGeminiChat'
import { oneFix, proofreadItems, replaceRange, type Mark } from '../proofread'
import type { Finding, Report } from './types'

/**
 * The notes the Optimize tab of the left bar lists (Tamy, 2026-11-05): every open finding (built-in checks and AI notes) and every suggested improvement still waiting, one row each, in the
 * order the study reads, after the study-level notes (not by severity). They are the notes the cards hold, in one list; a rewording is shown only from here, never on hover over the words.
 */
export type OptimizeNote =
  | {
      kind: 'finding'
      id: string
      target: string
      finding: Finding
      /** Set when a card has more than one error (Must fix): they are one note that summarizes them all (Tamy, 2026-11-06); `finding` is the first. Fixing it fixes every one. */
      group?: Finding[]
      title: string
      before?: string
      after?: string
      /** Set when typos in the words this rewording replaces were folded into `after` (Tamy, 2026-11-05): where in which text, so Apply writes `after` there itself. */
      text?: { key: string; start: number; end: number }
    }
  | { kind: 'suggestion'; id: string; target: string; change: SuggestedChange; title: string; before: string; after: string }
  /**
   * A question the AI recommends adding (a learning objective no question covers; Tamy, 2026-11-05): `index` is where it would go, shown above the question now at that place (`scrollTo` is the
   * canvas card to jump to, `anchor` the card the explanation opens under: the one just before the new question). It comes from a note on the learning objectives or from the chat's recommendations.
   */
  | {
      kind: 'newQuestion'
      id: string
      /** `new:<id>`: its own target, so it sorts and filters by itself. */
      target: string
      index: number
      /** The recommended question. */
      text: string
      /** The row's words: the question itself. */
      title: string
      /** Why it is recommended. */
      headline: string
      detail?: string
      objectiveId?: string
      scrollTo: string
      anchor: string
      finding?: Finding
      rec?: ChatRecommendation
    }
  /** A typo or grammar mistake the spell checker underlined (Tamy, 2026-11-05): `key` is the text it is in (see `proofreadItems`), `mark` where. */
  | { kind: 'typo'; id: string; target: string; key: string; mark: Mark; title: string; before: string; after: string }

/** A question the chat recommended and the researcher has not added yet, with the message it is in. */
export interface ChatRecommendation {
  messageId: string
  item: Extract<ChatBlock, { type: 'recommendations' }>['items'][number]
}
export type NewQuestionNote = Extract<OptimizeNote, { kind: 'newQuestion' }>

export interface OptimizeGroup {
  target: string
  label: string
  notes: OptimizeNote[]
}

export interface OptimizeList {
  /** The notes grouped by what they are about, in study order (the order of `all`; the left bar shows the flat list). */
  groups: OptimizeGroup[]
  /** All the notes in the order shown: the order the study reads, not by severity (Tamy, 2026-11-05). */
  all: OptimizeNote[]
}

/** The study-level targets (the interview as a whole and the Summary's cards), listed before the interview's content (Tamy, 2026-11-05: they were after the goodbye). */
const STUDY_LEVEL = ['interview', 'goal', 'audience', 'objectives', 'background']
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

/** The targets in order: the study-level notes first (the interview, the research goal, the audience profile, the learning objectives, the background), then the study as it reads: the consent form, the welcome, the questions, the goodbye. */
export function targetOrder(activity: Pick<Activity, 'questions'>): string[] {
  return [...STUDY_LEVEL, 'consent', 'welcome', ...activity.questions.map((q) => q.id), 'goodbye']
}

/** What a target is called in the list: "Question 3", "Welcome screen". */
export function targetLabel(activity: Pick<Activity, 'questions'>, target: string): string {
  if (target.startsWith('new:')) return 'New question'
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

/** What a suggested improvement is about: `q:<id>:…`, `combine:<a>:<b>` and `split:<id>` are about a question, the rest about the field they name. */
const targetOfChange = (c: SuggestedChange): string => {
  const [kind, first] = c.key.split(':')
  return kind === 'q' || kind === 'combine' || kind === 'split' ? first : c.key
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
  if (kind === 'c') return ' in Guidance for AI moderator'
  if (key.endsWith('Title')) return ' in the header'
  return ''
}

/** The typo notes: one per underlined mistake in the study's texts, with the checker's best correction. `marksFor` is the proofreader's (marks already bundled and without dismissed ones). */
export function typoNotes(activity: Activity, marksFor: (key: string, text: string) => Mark[] | undefined): TypoNote[] {
  return proofreadItems(activity).flatMap(({ key, text }) =>
    (marksFor(key, text) ?? []).flatMap((mark): TypoNote[] => {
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

type TypoNote = Extract<OptimizeNote, { kind: 'typo' }>
type FindingNote = Extract<OptimizeNote, { kind: 'finding' }>

/**
 * A typo inside the words an AI rewording replaces is corrected in the rewording itself, so the card shows the text with its typos already fixed and the typo has no row of its own (Tamy,
 * 2026-11-05). A rewording that runs its own fix when applied (it splits a question) is left alone, and so is one that overlaps another folded one. A typo whose word the rewording
 * rewrote away needs no correction in it, but it is covered all the same. Returns the findings with `text` set where something was folded in, and the typos left over.
 */
export function foldTypos(activity: Activity, findings: FindingNote[], typos: TypoNote[]): { findings: FindingNote[]; typos: TypoNote[] } {
  if (!typos.length) return { findings, typos }
  const items = proofreadItems(activity)
  const used = new Map<string, [number, number][]>()
  const folded = new Set<string>()
  const out = findings.map((n): FindingNote => {
    if (n.after === undefined || !n.before || n.finding.inline?.fixOnApply) return n
    for (const { key, text } of items) {
      if (targetOfKey(key) !== n.target) continue
      const start = text.indexOf(n.before)
      if (start < 0) continue
      const end = start + n.before.length
      if ((used.get(key) ?? []).some(([s, e]) => start < e && s < end)) return n
      const inside = typos.filter((t) => t.key === key && t.mark.start >= start && t.mark.end <= end && !folded.has(t.id))
      if (!inside.length) return n
      let after = n.after
      for (const t of inside) {
        const at = after.indexOf(t.before)
        if (at >= 0) after = after.slice(0, at) + t.after + after.slice(at + t.before.length)
        folded.add(t.id)
      }
      used.set(key, [...(used.get(key) ?? []), [start, end]])
      return { ...n, after, text: { key, start, end } }
    }
    return n
  })
  return { findings: out, typos: typos.filter((t) => !folded.has(t.id)) }
}

/** A text with these edits made, later ones first so the earlier positions hold; an edit that overlaps one already made is skipped. */
export function applyEdits(text: string, edits: { start: number; end: number; text: string }[]): string {
  let limit = Infinity
  return [...edits]
    .sort((a, b) => b.start - a.start)
    .reduce((acc, e) => {
      if (e.end > limit) return acc
      limit = e.start
      return replaceRange(acc, e.start, e.end, e.text)
    }, text)
}

/**
 * Where the AI's recommended question for a learning objective goes: right after the last question linked to an earlier objective, else right before the first one linked to a later objective,
 * else at the end of the questions (before the goodbye). The recommendation itself names no place, so this is the order of the objectives.
 */
export function newQuestionIndex(activity: Pick<Activity, 'questions' | 'learningObjectives'>, objectiveId?: string): number {
  const objectives = objectivesOf(activity)
  const k = objectives.findIndex((o) => o.id === objectiveId)
  if (k < 0) return activity.questions.length
  const linked = (ids: Set<string>) => activity.questions.flatMap((q, i) => (q.objectiveId && ids.has(q.objectiveId) ? [i] : []))
  const before = linked(new Set(objectives.slice(0, k).map((o) => o.id)))
  if (before.length) return Math.max(...before) + 1
  const after = linked(new Set(objectives.slice(k + 1).map((o) => o.id)))
  return after.length ? Math.min(...after) : activity.questions.length
}

function newQuestionNote(activity: Activity, n: { id: string; text: string; headline: string; detail?: string; objectiveId?: string; finding?: Finding; rec?: ChatRecommendation }): NewQuestionNote {
  const index = newQuestionIndex(activity, n.objectiveId)
  const questions = activity.questions
  return { kind: 'newQuestion', ...n, target: `new:${n.id}`, index, title: n.text, scrollTo: questions[index]?.id ?? 'goodbye', anchor: index > 0 ? `question-${questions[index - 1].id}` : 'welcome' }
}

/** A card with more than one error (Must fix) gets one note that summarizes them, in the place of its first (Tamy, 2026-11-06); every other kind of note stays one each. */
function groupErrors(notes: FindingNote[]): FindingNote[] {
  const errors = (n: FindingNote) => n.finding.severity === 'blocking' && !n.text
  const byTarget = new Map<string, FindingNote[]>()
  for (const n of notes) if (errors(n)) byTarget.set(n.target, [...(byTarget.get(n.target) ?? []), n])
  return notes.flatMap((n): FindingNote[] => {
    const all = byTarget.get(n.target)
    if (!errors(n) || !all || all.length < 2) return [n]
    if (all[0] !== n) return []
    const group = all.map((x) => x.finding)
    return [{ kind: 'finding', id: `errors:${n.target}`, target: n.target, finding: n.finding, group, title: `${group.length} errors` }]
  })
}

export function notesFor(activity: Activity, report: Report, typoList: OptimizeNote[] = [], recommendations: ChatRecommendation[] = []): OptimizeList {
  const typoIn = typoList.filter((n): n is TypoNote => n.kind === 'typo')
  const findingNotes = report.findings.filter((f) => !f.addQuestion).map((f): FindingNote => {
    const after = afterOf(f)
    const before = after ? beforeOf(activity, f) : undefined
    return { kind: 'finding', id: f.key, target: f.target, finding: f, title: f.summary || f.headline, ...(after ? { after } : {}), ...(before ? { before } : {}) }
  })
  const folded = foldTypos(activity, groupErrors(findingNotes), typoIn)
  const typos = folded.typos
  const order = targetOrder(activity)
  const rank = (t: string) => {
    const i = order.indexOf(t)
    return i < 0 ? order.length : i
  }
  const notes: OptimizeNote[] = [
    ...folded.findings,
    // The question the AI recommends for an objective no question covers: from the note on the objectives, else from the chat's recommendations that are still waiting.
    ...report.findings.filter((f) => f.addQuestion).map((f): OptimizeNote => newQuestionNote(activity, { id: f.key, text: f.addQuestion!.text, headline: f.headline, detail: f.detail, objectiveId: f.related, finding: f })),
    ...recommendations
      .filter(({ item }) => !item.added && !(item.objectiveId && (activity.questions.some((q) => q.objectiveId === item.objectiveId) || report.findings.some((f) => f.addQuestion && f.related === item.objectiveId))))
      .map(({ messageId, item }): OptimizeNote => newQuestionNote(activity, { id: `rec:${messageId}:${item.id}`, text: item.text, headline: item.note ?? 'The AI recommends adding this question.', objectiveId: item.objectiveId, rec: { messageId, item } })),
    ...(activity.suggestedChanges ?? []).map((c): OptimizeNote => ({ kind: 'suggestion', id: c.id, target: targetOfChange(c), change: c, title: c.reason || `Improve ${c.label.toLowerCase()}`, before: c.original, after: c.improved })),
    ...typos,
  ]
  // A new question sorts just above the question it would go before (or above the goodbye message, at the end); a stable sort keeps the report's own order within one target.
  const noteRank = (n: OptimizeNote) => (n.kind === 'newQuestion' ? rank(activity.questions[n.index]?.id ?? 'goodbye') - 0.5 : rank(n.target))
  const sorted = notes.map((n, i) => ({ n, i })).sort((a, b) => noteRank(a.n) - noteRank(b.n) || a.i - b.i).map((x) => x.n)
  const groups: OptimizeGroup[] = []
  for (const n of sorted) {
    const last = groups[groups.length - 1]
    if (last?.target === n.target) last.notes.push(n)
    else groups.push({ target: n.target, label: targetLabel(activity, n.target), notes: [n] })
  }
  return { groups, all: sorted }
}

/** The kinds of note, in the order the type filter lists them (Tamy, 2026-11-06: Optimize filters by type of note, not by question or card). */
export const NOTE_TYPES = ['Must fix', 'Recommendation', 'Advisory', 'Suggested improvement', 'New question', 'Possible typo'] as const
export type NoteType = (typeof NOTE_TYPES)[number]

/** What kind of note a row is: the word on the strip of its card. */
export const noteTypeOf = (n: OptimizeNote): NoteType =>
  n.kind === 'suggestion' ? 'Suggested improvement' : n.kind === 'typo' ? 'Possible typo' : n.kind === 'newQuestion' ? 'New question' : n.finding.severity === 'blocking' ? 'Must fix' : n.finding.severity === 'warning' ? 'Recommendation' : 'Advisory'

/** A note that can be applied as it is: a finding with a fix to run (not one about the interview as a whole, which can only be dismissed), a suggested improvement or a typo correction. */
/** Whether the card has a main button: every note but those about the interview as a whole, except the completion time, whose button shortens the interview (Tamy, 2026-11-05). */
export const canApply = (n: OptimizeNote): boolean => n.kind !== 'finding' || n.finding.target !== 'interview' || n.finding.rule === 'QLT-4'
