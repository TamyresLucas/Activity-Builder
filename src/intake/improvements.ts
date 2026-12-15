import { statesAsWritten } from './asWritten'
import { probeNote } from '../suggestions'
import type { SuggestedChange } from '../types'
import { FEATURES } from '../features'

/** What the researcher decided about the suggested improvements before the study is built. */
export type ImprovementChoice = { kind: 'asWritten' } | { kind: 'all' } | { kind: 'some'; numbers: number[] }

export const BUILD_AS_WRITTEN = 'Build as written'
export const BUILD_WITH_IMPROVEMENTS = 'Build with these improvements'

const WORD_NUMBERS: Record<string, number> = { first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6 }

/**
 * Reads the researcher's answer to "as written, or with these improvements": the two options, or their own words ("all", "only 1 and 3", "all except 2", "keep them as I wrote them"). Null when it is none of
 * those, or names an improvement that is not in the list (`count` improvements).
 */
export function parseImprovementReply(text: string, count: number): ImprovementChoice | null {
  const t = text.trim().toLowerCase()
  if (!t) return null
  if (t === BUILD_AS_WRITTEN.toLowerCase()) return { kind: 'asWritten' }
  if (t === BUILD_WITH_IMPROVEMENTS.toLowerCase()) return { kind: 'all' }
  const numbers = [...t.matchAll(/\b(\d+)\b/g)].map((m) => Number(m[1])).concat([...t.matchAll(/\b(first|second|third|fourth|fifth|sixth)\b/g)].map((m) => WORD_NUMBERS[m[1]]))
  if (numbers.some((n) => n < 1 || n > count)) return null
  const unique = [...new Set(numbers)].sort((a, b) => a - b)
  if (unique.length) {
    // "all except 2", "everything but 1 and 3", "skip 2": every improvement but the ones named.
    if (/\b(except|but not|but|skip|without|not)\b/.test(t)) {
      const rest = Array.from({ length: count }, (_, i) => i + 1).filter((n) => !unique.includes(n))
      return rest.length ? { kind: 'some', numbers: rest } : { kind: 'asWritten' }
    }
    return { kind: 'some', numbers: unique }
  }
  if (statesAsWritten(t) || /\b(none|nothing|no thanks|no thank you|keep (them|it|mine|my)|leave (them|it|mine)|skip (them|it|all)|don'?t (apply|use|make))\b/.test(t)) return { kind: 'asWritten' }
  if (/\b(all|everything|apply all|yes|yep|sure|improve|improvements|incorporate|go ahead|sounds good|ok|okay|do it)\b/.test(t)) return { kind: 'all' }
  return null
}

/** The sentence before the suggested improvements, and the question after them (the chat shows the changes between them as cards). */
export const suggestionsIntro = (n: number) => `I reviewed what you wrote and have ${n === 1 ? 'a suggestion' : `${n} suggestions`}:`
export const suggestionsOutro = (n: number) => `Shall I build your study as written, or with ${n === 1 ? 'this improvement' : 'these improvements'}? You can also tell me which ones, for example “only 1 and 3”.`

/** The suggested improvements as the AI says them, numbered, with the question that follows: nothing is built until the researcher answers. The text of the message (copied, and read by the AI as the conversation). */
export function suggestionsText(changes: SuggestedChange[]): string {
  const lines = changes.map((c, i) => `${i + 1}. ${c.label}${c.size === 'minor' ? ' (small fix)' : ''}\n   Now: ${c.original.replace(/\n/g, ' / ')}\n   Suggested: ${c.improved.replace(/\n/g, ' / ')}${probeNote(c)}\n   ${c.reason}`)
  return `${suggestionsIntro(changes.length)}\n\n${lines.join('\n\n')}\n\n${suggestionsOutro(changes.length)}`
}

/** The ids of the improvements a choice keeps (all when it is `all`; none when as written). */
export function chosenIds(choice: ImprovementChoice, changes: SuggestedChange[]): string[] | undefined {
  if (choice.kind === 'all') return undefined
  if (choice.kind === 'asWritten') return []
  return choice.numbers.map((n) => changes[n - 1]?.id).filter((id): id is string => !!id)
}

/** The most findings named before the choice; the rest are counted. */
const PREVIEW_MAX = 5

/** The question once the chat has listed what it would change. */
export const MODE_QUESTION_AFTER_CHANGES = 'Do you want me to make these improvements, or build it as written?'

/** A quoted piece of the new wording, cut to stay readable at a glance. */
const quote = (text: string, max = 140) => {
  const t = text.replace(/\s+/g, ' ').trim()
  return `“${t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t}”`
}

const IRREGULAR: Record<string, string> = { Is: 'be', Has: 'have', Does: 'do', Goes: 'go', Uses: 'use', Focuses: 'focus', Clarifies: 'clarify', Specifies: 'specify', Applies: 'apply', Simplifies: 'simplify' }
const toBase = (word: string) => IRREGULAR[word.charAt(0).toUpperCase() + word.slice(1)] ?? (/(?:ch|sh|ss|x|z)es$/.test(word) ? word.slice(0, -2) : /[^s]s$/.test(word) ? word.slice(0, -1) : word)

/**
 * A reason as improve-content writes it (what got better: "Sets a timeframe. Makes the options distinct.") as an instruction ("set a timeframe and make the options distinct"): each sentence's
 * first word, a verb in the third person, and a verb joined to it by "and", in the base form.
 */
export function asInstruction(reason: string): string {
  return reason
    .split(/(?<=\.)\s+/)
    .map((sentence) => sentence.trim().replace(/\.$/, ''))
    .filter(Boolean)
    .map((sentence) =>
      sentence
        .replace(/^([A-Z][a-z]+)\b/, (word) => toBase(word).toLowerCase())
        .replace(/\band (works|makes|asks|removes|adds|keeps|allows|avoids|uses|gives|lets|fits|sets|separates|replaces|clarifies)\b/g, (_, verb: string) => `and ${toBase(verb)}`)
        // "… and does not assume" in the same form: "and don't assume".
        .replace(/\band (?:does not|doesn['’]t)\b/g, 'and don’t'),
    )
    .join(' and ')
}

/** One question in the list of changes: a heading that says what the changes do, and each change as a step that starts with a verb. */
export interface PreviewItem {
  /** "Question 2: Set a timeframe and make response options distinct." */
  title: string
  /** "Reword to “…”", "Change answer options to: …", "Split into “…” and “…”". */
  steps: string[]
}

/** A sentence that ends in a quote that already ends in a question mark or other stop takes no period after it (“…?”, not “…?”.). */
const stop = (quoted: string) => (/[?!.…]\s*$/.test(quoted.trim()) ? '' : '.')

/** The change itself as a step that starts with a verb, with the new wording: what the researcher would see in the plan. */
function step(c: SuggestedChange): string[] {
  const options = (text: string) => text.split('\n').filter(Boolean).join(' / ')
  if (c.key.startsWith('split:')) return [`Split into ${c.improved.split('\n').filter(Boolean).map((t) => quote(t, 90)).join(' and ')}${stop(c.improved)}`]
  if (c.key.startsWith('combine:')) return [`Combine them into ${quote(c.improved)}${stop(c.improved)}`]
  if (c.key.endsWith(':options')) return [c.original.trim() ? `Change answer options to: ${options(c.improved)}.` : `Add answer options: ${options(c.improved)}.`]
  if (c.key.endsWith(':guidance')) return [`Change the guidance for the AI interviewer to ${quote(c.improved)}${stop(c.improved)}`]
  if (c.key.endsWith(':focus')) return [`Reword to ${quote(c.improved)}${stop(c.improved)}`, 'Let the moderator ask the rest as follow-ups.']
  return [`Reword to ${quote(c.improved)}${stop(c.improved)}`]
}

/**
 * What the chat proposes to change, just before it asks "Make these improvements, or build it as written?" (Tamy, 2026-11-13: say whether it found improvements, so the choice is informed;
 * precise, easy to scan; each question as a heading that says what the changes do, as an instruction, and the changes as steps that start with a verb). At most PREVIEW_MAX questions.
 */
export function previewItems(changes: SuggestedChange[], max = PREVIEW_MAX): { items: PreviewItem[]; more: number } {
  const byItem = new Map<string, { steps: string[]; why: string[] }>()
  for (const c of changes) {
    const item = c.label.match(/^Questions? \d+(?: and \d+)?/)?.[0] ?? c.label
    const block = byItem.get(item) ?? { steps: [], why: [] }
    for (const s of step(c)) if (!block.steps.includes(s)) block.steps.push(s)
    const why = asInstruction(c.reason)
    if (why && !block.why.includes(why)) block.why.push(why)
    byItem.set(item, block)
  }
  const all = [...byItem].map(([item, b]) => {
    const why = b.why.join(' and ')
    return { title: why ? `${item}: ${why.charAt(0).toUpperCase()}${why.slice(1)}.` : `${item}:`, steps: b.steps }
  })
  return { items: all.slice(0, max), more: Math.max(0, all.length - max) }
}

/**
 * How the researcher's questions fit what they told the chat (Tamy, 2026-11-17): the review checks them against the plan, not only against how AI interviews work. `missing` are topics no
 * question covers, with a question to add; `offTopic` are questions (by number, with their wording) that serve none of the topics: the review recommends removing them, suggests
 * nothing else for them, and Build with improvements removes them (Tamy, 2026-11-17). Found by the coverage check (`reviewCoverage`).
 */
export interface PlanFit {
  missing: { topic: string; question?: string }[]
  offTopic: {
    number: number
    text: string
    /** Why it is outside the topics, from the coverage check. */ note?: string
    /** The question to put in its place: written from the plan when every question misses it (Tamy, 2026-11-17), or a question to add paired with it (`pairReplacements`). */ replaceWith?: string
    /** The topic the replacement covers, so it keeps its link when built. */ replaceTopic?: string
    /** What the replacement gives the plan, shown under it. */ replaceWhy?: string
  }[]
  /**
   * New questions from the study plan, added so the interview still runs at least MIN_INTERVIEW_MINUTES after the removals (Tamy, 2026-11-17), each with the topic it serves and how many
   * questions that topic had before it: the thinnest topics get them first, and that is their main reason.
   */
  extra?: { question: string; topic?: string; already?: number }[]
  /**
   * The researcher stated a length (in a message or their file) that their questions run well over (Tamy, 2026-11-28): the questions to remove so it fits, chosen by rules from the
   * coverage check's topic links (a question whose topic has the most questions goes first, the later one of a tie, and a topic's last question only when nothing else is left), shown as
   * a section of the review instead of a separate "Keep all or cut?" question. Improve my questions on removes them; off keeps every question.
   */
  cut?: { minutes: number; estimate: number; after: number; questions: { number: number; text: string }[]; covered?: number; topics?: number }
}

/** Word stems (first 5 letters of words of 4+ letters) for matching a question to a topic. */
const stems = (t: string) => new Set((t.toLowerCase().match(/[a-z]{4,}/g) ?? []).filter((w) => !STOP.has(w)).map((w) => w.slice(0, 5)))
const STOP = new Set(['what', 'have', 'your', 'with', 'about', 'this', 'that', 'they', 'their', 'them', 'does', 'would', 'should', 'how', 'when', 'which', 'from', 'into', 'users', 'understand', 'explore', 'identify', 'experiences', 'experience', 'think', 'like'])

/**
 * The questions to remove so the interview fits the stated length (Tamy, 2026-11-28), by rules: each question's topic is the one the coverage check linked, or else the topic whose words it
 * shares most. A question goes from the topic with the most questions left, the later one of a tie, so every topic keeps a question for as long as the length allows; only then does a topic
 * lose its last one (the later topic first). `minutes` says how long a set of questions runs. Null when nothing needs to go.
 */
export function chooseCut<Q extends { id: string; text: string }>(
  questions: Q[],
  removable: (q: Q) => boolean,
  topics: { id: string; text: string }[],
  linked: (q: Q) => string | undefined,
  minutes: (qs: Q[]) => number,
  stated: number,
): { removed: Q[]; kept: Q[]; covered: number } | null {
  if (minutes(questions) <= Math.ceil(stated * 1.25)) return null
  const topicStems = topics.map((t) => ({ id: t.id, stems: stems(t.text) }))
  const topicOf = new Map(
    questions.map((q) => {
      const link = linked(q)
      if (link) return [q.id, link] as const
      const own = stems(q.text)
      let best: string | undefined
      let score = 0
      for (const t of topicStems) {
        const shared = [...own].filter((w) => t.stems.has(w)).length
        if (shared > score) [best, score] = [t.id, shared]
      }
      return [q.id, best] as const
    }),
  )
  const kept = [...questions]
  const removed: Q[] = []
  const order = (id?: string) => (id ? topics.findIndex((t) => t.id === id) : topics.length)
  while (minutes(kept) > stated && kept.length > 1) {
    const count = (id?: string) => (id ? kept.filter((q) => topicOf.get(q.id) === id).length : 0)
    const candidates = kept.filter(removable)
    if (!candidates.length) break
    // Unlinked questions count as their own crowd of one, after any topic with more than one question.
    const rank = (q: Q) => {
      const id = topicOf.get(q.id)
      return [id ? count(id) : 1.5, order(id), kept.indexOf(q)] as const
    }
    const best = candidates.reduce((a, b) => {
      const [ra, rb] = [rank(a), rank(b)]
      for (let i = 0; i < 3; i++) if (rb[i] !== ra[i]) return rb[i] > ra[i] ? b : a
      return a
    })
    removed.push(best)
    kept.splice(kept.indexOf(best), 1)
  }
  if (!removed.length) return null
  const covered = topics.filter((t) => kept.some((q) => topicOf.get(q.id) === t.id)).length
  return { removed, kept, covered }
}

/** The heading over the questions to remove for the stated length: "Remove 8 questions to fit a 5-minute interview". */
export const cutHeading = (cut: NonNullable<PlanFit['cut']>) =>
  `Remove ${cut.questions.length === 1 ? 'a question' : `${cut.questions.length} questions`} to fit a ${cut.minutes}-minute interview`

/** Why, then one line per question removed, in the chat's plain words. */
export function cutLines(cut: NonNullable<PlanFit['cut']>, total: number): { why: string; lines: string[] } {
  const all = total === 1 ? 'your question takes' : `your ${total} questions take`
  return {
    why: `You asked for a ${cut.minutes}-minute interview, and ${all} about ${cut.estimate} minutes with the AI moderator’s follow-ups. Without these, it runs about ${cut.after} minutes${
      cut.topics === undefined || cut.covered === undefined ? '.' : cut.covered >= cut.topics ? ' and still covers every topic.' : ` and covers ${cut.covered} of your ${cut.topics} topics: ${cut.minutes} minutes isn’t enough for all of them.`
    }`,
    lines: cut.questions.map((q) => `Question ${q.number}: “${q.text.trim()}”`),
  }
}
/**
 * The heading over the questions to add, summing up what is under it (Tamy, 2026-11-17: not a fixed "How they fit what you told me"): how many questions, for uncovered topics and to
 * reach the shortest interview.
 */
export function fitHeading(fit: PlanFit | undefined): string {
  const forTopics = fit?.missing.length ?? 0
  const forLength = fit?.extra?.length ?? 0
  const n = forTopics + forLength
  const add = `Add ${n === 1 ? 'a question' : `${n} questions`}`
  if (forTopics && forLength) return `${add} to address uncovered topics and reach a ${MIN_INTERVIEW_MINUTES}-minute interview`
  if (forTopics) return `${add} to address ${forTopics === 1 ? 'an uncovered topic' : 'uncovered topics'}`
  return `${add} to reach a ${MIN_INTERVIEW_MINUTES}-minute interview`
}

/** The interview's shortest length: removing questions that are off the topics never takes it under this (Tamy, 2026-11-17). */
export const MIN_INTERVIEW_MINUTES = 10

/** One line per topic none of the questions covers, then the questions added to keep the interview long enough, in the chat's plain words ("topics", never "learning objectives"). */
export function fitLines(fit: PlanFit | undefined): string[] {
  if (!fit) return []
  const topic = (t: string) => `“${t.trim().replace(/[.]+$/, '')}”`
  return [
    ...fit.missing.map((m) => `None of your questions covers ${topic(m.topic)} yet. ${m.question ? `I’d add “${m.question.trim()}”` : 'I’d add a question about it.'}`),
    ...(fit.extra ?? []).map((e) => `I’d also add “${e.question.trim()}”${/[?!.]$/.test(e.question.trim()) ? '' : '.'} ${extraWhy(e)}`),
  ]
}

/** Why an extra question is worth adding: what it gives the topic it serves. The 10 minutes is said once, in the heading (Tamy, 2026-11-17: repeating it on every line was bulk). */
function extraWhy(e: { topic?: string; already?: number }): string {
  if (!e.topic) return 'It covers another part of what you want to learn.'
  const topic = `“${e.topic.trim().replace(/[.]+$/, '')}”`
  if (!e.already) return `It’s the first question on ${topic}.`
  if (e.already === 1) return `It gives ${topic} a second question, so the moderator has another way in.`
  return `It adds another angle on ${topic}.`
}

/**
 * Why a question is outside the topics, always as "None of the topics is about <subject>." (Tamy, 2026-11-17: one wording for every removal). The subject is read from the coverage
 * check's note, which words it many ways ("None of the topics concerns X", "It asks about X, which…", "X is not covered…"); a note that names none gets a general subject.
 */
export const outsideWhy = (note?: string, question?: string) => {
  const t = (note ?? '').trim().replace(/[.!]+$/, '')
  // A demographic question is judged against the audience profile and the topics (Tamy, 2026-11-17): it is flagged only when it fits neither.
  const profile = t.match(/\baudience profile (?:does not|doesn['’]t) mention\s+(.+?)(?:,|;|\s+and\b|$)/i)?.[1]?.trim()
  if (profile) return `Your audience profile doesn’t mention ${profile}, and it’s unlikely to change answers on your topics.`
  const patterns = [
    /\b(?:none of the|no) (?:learning )?(?:topics?|objectives?)\s+(?:is|are)?\s*(?:about|concerns?|covers?|addresses|address|relates? to|mentions?|deals? with|includes?)\s+(.+)$/i,
    /\b(?:it )?(?:asks|is) about\s+(.+?)(?:,|;|\s+which\b|\s+that\b|$)/i,
    /^(.+?)\s+(?:is|are) not (?:covered|addressed|part of)\b/i,
    /\b(?:about|on)\s+(.+?)(?:,|;|\s+which\b|$)/i,
  ]
  for (const p of patterns) {
    const subject = t.match(p)?.[1]?.trim().replace(/^(?:the question|this question|it)\s+/i, '')
    if (subject && subject.split(/\s+/).length <= 8 && !/\b(topic|objective|information provided)\b/i.test(subject)) return `None of the topics is about ${subject.charAt(0).toLowerCase()}${subject.slice(1)}.`
  }
  // A note that names no subject: the question itself says what it is about (Tamy, 2026-11-17: be specific).
  return question?.trim() ? `None of the topics is about what it asks: “${question.trim()}”` : 'None of the topics is about what this question asks.'
}

/**
 * A question removed while others are added is one replacement, not a removal plus an addition (Tamy, 2026-11-23): each question outside the topics takes the next question to add (one for
 * an uncovered topic first, then one to reach the shortest interview), shown with the reason as its heading and swapped in its place by Build with improvements. What is left over stays a removal
 * or an addition.
 */
export function pairReplacements(fit: PlanFit): PlanFit {
  const topic = (t: string) => `“${t.trim().replace(/[.]+$/, '')}”`
  const pool = [
    ...fit.missing.filter((m) => m.question?.trim()).map((m) => ({ from: 'missing' as const, item: m, question: m.question!.trim(), topic: m.topic, why: `It covers ${topic(m.topic)}, which none of your questions covers yet.` })),
    ...(fit.extra ?? []).map((e) => ({ from: 'extra' as const, item: e, question: e.question.trim(), topic: e.topic, why: extraWhy(e) })),
  ]
  const used = new Set<object>()
  const offTopic = fit.offTopic.map((q) => {
    if (q.replaceWith) return q
    const next = pool.find((p) => !used.has(p.item))
    if (!next) return q
    used.add(next.item)
    return { ...q, replaceWith: next.question, ...(next.topic ? { replaceTopic: next.topic } : {}), replaceWhy: next.why }
  })
  const extra = (fit.extra ?? []).filter((e) => !used.has(e))
  return { ...fit, offTopic, missing: fit.missing.filter((m) => !used.has(m)), ...(fit.extra ? (extra.length ? { extra } : { extra: undefined }) : {}) }
}

/**
 * The review's items, one per question in question order (Tamy, 2026-11-17): the changes for an AI interview, and a question outside the topics as its own item, "Remove question", with
 * the reason (it gets no other change).
 */
export function reviewItems(changes: SuggestedChange[], fit: PlanFit | undefined): { items: PreviewItem[]; more: number; changed: number } {
  // "Question 2: Remove question" (Tamy, 2026-11-17), the reason as its bullet. Every question outside the topics is removed; new questions keep the interview long enough (`extra`).
  const off = (fit?.offTopic ?? []).map((q) =>
    q.replaceWith
      ? // "Replace Question N:" and the reason it goes is the heading, and the replacement its bullet (Tamy, 2026-11-23).
        { title: `Replace Question ${q.number}: ${outsideWhy(q.note, q.text)}`, steps: [`Replace it with “${q.replaceWith.trim()}”${q.replaceWhy ? ` ${q.replaceWhy}` : ''}`] }
      : { title: `Question ${q.number}: Remove question`, steps: [outsideWhy(q.note, q.text)] },
  )
  const number = (title: string) => Number(title.match(/^(?:Replace )?Questions? (\d+)/)?.[1] ?? Infinity)
  const all = previewItems(changes, Infinity).items
  // A kept question that also has changes is one item: its changes, then why it is outside the topics and kept.
  all.push(...off)
  all.sort((a, b) => number(a.title) - number(b.title))
  const items = all.map(({ title, steps }) => ({ title, steps }))
  // Every item is listed (Tamy, 2026-11-17: "And 2 more." hid questions the build would remove).
  return { items, more: 0, changed: items.length }
}

/**
 * The line before the list: what was checked (what the researcher told the chat and how AI interviews work) and how many of their questions get a change, always a number with its noun
 * (Tamy, 2026-11-17). `suggested` counts the questions with a change; `total`, the researcher's questions; `fits`, the findings about how they fit the plan.
 */
export function previewIntro(suggested: number, total: number, fits = 0, covered = false): string {
  const yours = total === 1 ? 'your question' : `your ${total} questions`
  const checked = `I checked ${yours} against what you told me and against how AI interviews work.`
  if (suggested > 0) return `${checked} I’d suggest changes to ${total <= suggested ? (total === 1 ? 'it' : 'all of them') : `${suggested} of them`}.`
  if (fits > 0) return `${checked} The wording works for an AI interview; here’s how ${total === 1 ? 'it fits' : 'they fit'} what you told me.`
  // Nothing to change still says why (Tamy, 2026-12-08: a review with no recommendations read as no review): what the check found, and, when the coverage was checked, that it covers the topics.
  const why = total === 1 ? 'it asks one thing, in clear and neutral wording' : 'each one asks one thing, in clear and neutral wording'
  return `${checked} I’m not suggesting any changes: ${why}${covered ? `, and ${total === 1 ? 'it covers' : 'together they cover'} the topics you want to learn about` : ''}. ${total === 1 ? 'It’s ready as it is' : 'They’re ready as they are'}.`
}
/** What the chat says when it found nothing to change (no count known). */
export const PREVIEW_NONE = 'I checked your questions against what you told me and against how AI interviews work. I’m not suggesting any changes: each one asks one thing, in clear and neutral wording. They’re ready as they are.'

/** The line after the review: what each button does; both build the study (Tamy, 2026-11-17). */
export const previewClose = (anything: boolean) =>
  // Without the Study Plan panel, Improve my questions is a button beside Build study, not a switch (first release; Tamy, 2026-12-15).
  !FEATURES.studyPlanPanel
    ? anything
      ? 'Click Improve my questions to make these changes, or Build study to keep your wording.'
      : 'Click Build study to keep them exactly as written, or Improve my questions so I can fill in anything missing.'
    : anything
      ? 'Keep Improve my questions on to make these changes, or turn it off to keep your wording. Then click Build study.'
      : 'Turn off Improve my questions to keep them exactly as written, or leave it on so I can fill in anything missing. Then click Build study.'

/** The list as plain text (copied, and read by the assistant as the conversation), or as markdown with bold headings for the saved conversation. Empty when no model answered. */
export function improvementsPreview(changes: SuggestedChange[] | null, total = 0, fit?: PlanFit, markdown = false): string {
  const head = (t: string) => (markdown ? `**${t}**` : t)
  if (!changes) return ''
  const fits = fitLines(fit)
  const { items, more, changed } = reviewItems(changes, fit)
  const suggested = changed
  const cut = fit?.cut ? cutLines(fit.cut, total) : null
  return [
    previewIntro(suggested, Math.max(total, suggested), fits.length + (cut ? 1 : 0), !!fit),
    ...(fit?.cut && cut ? [[head(cutHeading(fit.cut)), cut.why, ...cut.lines.map((l) => `- ${l}`)].join('\n')] : []),
    ...(fits.length ? [[head(fitHeading(fit)), ...fits.map((f) => `- ${f}`)].join('\n')] : []),
    ...items.map((it) => [head(it.title), ...it.steps.map((s) => `- ${s}`)].join('\n')),
    ...(more ? [`And ${more} more.`] : []),
    previewClose(suggested + fits.length + (cut ? 1 : 0) > 0),
  ].join('\n\n')
}
