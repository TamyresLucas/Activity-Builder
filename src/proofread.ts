import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { PLACEHOLDER } from './quality/rules/content'
import { spellCheckTexts } from './spell'
import type { Activity } from './types'

/** A word or phrase the spell and grammar checker flagged: where it is in the text, what is wrong and what to write instead. */
export interface Mark {
  start: number
  end: number
  message: string
  replacements: string[]
  /** What kind of problem this is, for the card's heading; the typo checker's marks have none ("Possible typo"). */
  label?: string
}

const ENDPOINT = 'https://api.languagetool.org/v2/check'
/** LanguageTool's free service allows 20 requests a minute: one every 3 seconds, with a little room. */
const GAP_MS = 3200
const RATE_LIMITED_PAUSE_MS = 60000
/**
 * A text is checked this soon after it changes. Question texts change only when saved (Enter or clicking out), so the check follows the save right away (Megan's test, 2026-11-18;
 * it was 1.2s); the short wait only gathers changes made together, and fields saved on every keystroke are still spaced by `GAP_MS` for LanguageTool.
 */
const SETTLE_MS = 150
/**
 * What counts as a mistake worth underlining: typos, missing commas, grammar mistakes (agreement, tense, "more better") and confused words (their / there).
 * Spelling and grammar are left to this checker, not to the AI's recommendations. Capitalisation and style advice are left out (sentence case has its own check).
 */
const CATEGORIES = new Set(['TYPOS', 'PUNCTUATION', 'GRAMMAR', 'CONFUSED_WORDS'])
/** Single rules kept from categories that are otherwise left out: "a apple" → "an apple". */
const EXTRA_RULES = new Set(['EN_A_VS_AN'])
const GRAMMAR_CATEGORIES = new Set(['GRAMMAR', 'CONFUSED_WORDS'])
/** A punctuation match counts when its best correction only adds a mark to the word ("However" → "However,"). */
const addsPunctuation = (word: string, replacement?: string) => !!replacement && replacement.length === word.length + 1 && replacement.startsWith(word) && /[,;:]$/.test(replacement)

/** Words in [brackets] or {braces} are placeholders the researcher fills in later, and anything with a digit is not a word to spell-check. */
const isIgnorable = (text: string, start: number, end: number) => {
  const word = text.slice(start, end)
  if (/\d/.test(word)) return true
  const before = text.lastIndexOf('[', start)
  const after = text.indexOf(']', start)
  if (before >= 0 && after >= end && !text.slice(before, start).includes(']')) return true
  const open = text.lastIndexOf('{', start)
  const close = text.indexOf('}', start)
  return open >= 0 && close >= end && !text.slice(open, start).includes('}')
}

interface Match {
  offset: number
  length: number
  message: string
  replacements?: { value: string }[]
  rule?: { id?: string; category?: { id?: string } }
}

/** One piece of text to check: where it lives in the activity (see `proofreadItems`) and what it says now. */
export interface ProofreadItem {
  key: string
  text: string
}

const SEPARATOR = '\n\n'
/** The free service accepts up to 20,000 characters per request; a little under, so a request is never refused for size. */
const MAX_REQUEST_CHARS = 18000

/**
 * Asks LanguageTool (rule based, not AI) for the typos in several texts with one request: they go over as one text, separated by blank lines, and each
 * mistake is handed back to the text it is in. Throws 'rate_limited' or 'unreachable' when the service can't answer.
 */
export async function checkTexts(items: ProofreadItem[], language: string): Promise<Record<string, Mark[]>> {
  const result: Record<string, Mark[]> = {}
  const todo = items.filter((i) => i.text.trim())
  for (const i of items) result[i.key] = []
  // Requests of at most MAX_REQUEST_CHARS.
  const batches: ProofreadItem[][] = []
  let size = 0
  for (const item of todo) {
    if (!batches.length || size + item.text.length + SEPARATOR.length > MAX_REQUEST_CHARS) {
      batches.push([])
      size = 0
    }
    batches[batches.length - 1].push(item)
    size += item.text.length + SEPARATOR.length
  }
  for (const batch of batches) {
    const offsets: number[] = []
    let text = ''
    for (const item of batch) {
      offsets.push(text.length)
      text += item.text + SEPARATOR
    }
    let response: Response
    try {
      response = await fetch(ENDPOINT, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ text, language }) })
    } catch {
      throw new Error('unreachable')
    }
    if (response.status === 429) throw new Error('rate_limited')
    if (!response.ok) throw new Error('unreachable')
    const body = (await response.json()) as { matches?: Match[] }
    for (const m of body.matches ?? []) {
      if (!m.rule?.category?.id || !(CATEGORIES.has(m.rule.category.id) || EXTRA_RULES.has(m.rule.id ?? ''))) continue
      const at = offsets.findLastIndex((o) => o <= m.offset)
      const item = batch[at]
      if (!item) continue
      const start = m.offset - offsets[at]
      const end = start + m.length
      // A mistake that runs into the blank line after its text, or into the next text, is not a word of this one.
      if (end > item.text.length || isIgnorable(item.text, start, end)) continue
      const word = item.text.slice(start, end)
      if (m.rule.category.id === 'PUNCTUATION') {
        if (!addsPunctuation(word, m.replacements?.[0]?.value)) continue
        result[item.key].push({ start, end, message: m.message, label: 'Punctuation', replacements: [m.replacements![0].value] })
        continue
      }
      // A lowercase typo is never meant as a name: suggestions like "Mordred" for "ordred" are noise.
      const keepsCase = (value: string) => !/^[a-z]/.test(word) || !/^[A-Z]/.test(value)
      const grammar = GRAMMAR_CATEGORIES.has(m.rule.category.id) || EXTRA_RULES.has(m.rule.id ?? '')
      result[item.key].push({ start, end, message: m.message, ...(grammar ? { label: 'Grammar' } : {}), replacements: (m.replacements ?? []).map((r) => r.value).filter(keepsCase).slice(0, 3) })
    }
  }
  return result
}

/** Every piece of text in the activity the checker reads, each under the key the screens use to ask for its marks. */
export function proofreadItems(activity: Activity): ProofreadItem[] {
  const items: ProofreadItem[] = [
    { key: 'goal', text: activity.goal },
    { key: 'welcomeTitle', text: activity.welcomeTitle ?? '' },
    { key: 'welcome', text: activity.welcome ?? '' },
    { key: 'goodbyeTitle', text: activity.goodbyeTitle ?? '' },
    { key: 'goodbye', text: activity.goodbye ?? '' },
  ]
  for (const q of activity.questions) {
    items.push({ key: `q:${q.id}`, text: q.text }, { key: `c:${q.id}`, text: q.aiContext })
    if (q.kind === 'select-one' || q.kind === 'select-multiple' || q.kind === 'ranking') q.options.forEach((o, i) => items.push({ key: `o:${q.id}:${i}`, text: o }))
  }
  return items.filter((i) => i.text.trim())
}

const capitalise = (word: string) => `${word.charAt(0).toUpperCase()}${word.slice(1)}`

/**
 * The names the study uses: capitalised words (a capital, then at least one lowercase letter) written the same way in two or more of its texts, or in its name.
 * A brand or product name ("Northwind") is not in the dictionary, so the typo checker marks it everywhere; a real typo is rarely repeated letter for letter
 * across texts with a capital (found in a Brand Perception test, 2026-11-10: 13 "Possible typo" notes for the bank's name).
 */
export function studyNames(activity: Activity): Set<string> {
  const words = (text: string) => new Set(text.match(/\p{Lu}[\p{L}'’-]*\p{Ll}[\p{L}'’-]*/gu) ?? [])
  const seen = new Map<string, number>()
  for (const { text } of proofreadItems(activity)) for (const w of words(text)) seen.set(w, (seen.get(w) ?? 0) + 1)
  const names = new Set([...seen].filter(([, n]) => n >= 2).map(([w]) => w))
  for (const w of words(activity.name ?? '')) names.add(w)
  return names
}

/** Leaves out the typo marks (not grammar or punctuation, which carry a label) on a word the study uses as a name. */
export const withoutNames = (text: string, marks: Mark[], names: Set<string>): Mark[] => marks.filter((m) => m.label || !names.has(text.slice(m.start, m.end)))

/** The text with a range replaced. Removing a range (an empty replacement) also closes the gap it leaves: no double spaces, no space before punctuation. */
export function replaceRange(text: string, start: number, end: number, replacement: string): string {
  const next = `${text.slice(0, start)}${replacement}${text.slice(end)}`
  return replacement === '' ? next.replace(/ {2,}/g, ' ').replace(/\s+([?!.,;:])/g, '$1').trim() : next
}

/**
 * Wording slips that plain patterns find with no service: placeholder text such as [brand], repeated punctuation, extra spaces, a missing question mark
 * (`question` texts only), and text that isn't in sentence case
 * (a lowercase first letter, ALL CAPS runs, Title Case). Quick and exact, so the result is there as soon as the text is. Marks may overlap (see `bundleMarks`).
 */
/** Introductory words and phrases that take a comma, at the start of a sentence and not followed by one already. */
const INTRODUCTORY = new RegExp(
  `(^|[.!?]\\s+)((?:${['however', 'therefore', 'moreover', 'furthermore', 'meanwhile', 'otherwise', 'additionally', 'for example', 'for instance', 'in addition', 'in other words', 'as a result', 'of course', 'on the other hand', 'in general', 'in particular'].join('|')}))(?=\\s+[A-Za-z])`,
  'gi',
)

/** Words a sentence cannot end on: articles, possessives, prepositions and conjunctions. */
const DANGLING = new Set(['a', 'an', 'the', 'your', 'our', 'my', 'their', 'his', 'her', 'its', 'this', 'of', 'to', 'with', 'for', 'about', 'in', 'on', 'at', 'by', 'from', 'and', 'or', 'but', 'as', 'than'])

const INTERROGATIVE = /^\s*(?:what|which|who|whom|whose|when|where|why|how|do|does|did|is|are|was|were|can|could|would|will|should|have|has|had)\b/i

export function localMarks(text: string, options: { question?: boolean } = {}): Mark[] {
  const out: Mark[] = []
  const add = (start: number, end: number, label: string, message: string, replacement?: string) => out.push({ start, end, label, message, replacements: replacement === undefined ? [] : [replacement] })

  for (const m of text.matchAll(new RegExp(PLACEHOLDER.source, 'gi'))) add(m.index, m.index + m[0].length, 'Placeholder text', `Replace ${m[0]} with the real text before launch: respondents would see it as written.`, '')

  for (const m of text.matchAll(/[!?]{2,}|\.{4,}|,{2,}|;{2,}|:{2,}/g)) {
    const run = m[0]
    add(m.index, m.index + run.length, 'Repeated punctuation', 'Use a single end mark.', run.startsWith('.') ? '...' : run.includes('?') ? '?' : run.charAt(0))
  }

  // ALL CAPS runs: sentence case, with the capital kept where a sentence starts.
  for (const m of text.matchAll(/\b[A-Z]{2,}(?:\s+[A-Z]{2,})+\b/g)) {
    // A run of short acronyms ("AI GPS") is not shouting: at least one word has to be long.
    if (!m[0].split(/\s+/).some((w) => w.length >= 4)) continue
    const lower = m[0].toLowerCase()
    const startsSentence = m.index === 0 || /[.!?]\s*$/.test(text.slice(0, m.index))
    add(m.index, m.index + m[0].length, 'Sentence case', 'Write it in sentence case: capitalise only the first word and proper names.', startsSentence ? capitalise(lower) : lower)
  }

  // Title Case: most longer words after the first start with a capital.
  const later = [...text.matchAll(/[A-Za-z][A-Za-z'’-]*/g)].slice(1).filter((w) => w[0].length >= 4)
  const capitalised = later.filter((w) => /^[A-Z][a-z'’-]+$/.test(w[0]))
  // Loose enough that a title still counts after one or two words are fixed, strict enough that a run of names ("Netflix Disney Hulu") does not.
  if (capitalised.length >= 4 && capitalised.length / later.length >= 0.7) {
    // Once the title is detected, every capitalised word after the first goes (short words such as "Is" and "A" too), except the pronoun "I".
    for (const w of [...text.matchAll(/[A-Za-z][A-Za-z'’-]*/g)].slice(1).filter((x) => /^[A-Z][a-z'’-]*$/.test(x[0]) && x[0] !== 'I')) add(w.index, w.index + w[0].length, 'Sentence case', 'Write it in sentence case: capitalise only the first word and proper names.', w[0].toLowerCase())
  }

  // A sentence that ends on a word that cannot end one ("…your experience with."), typically what is left after a placeholder was removed.
  for (const m of text.matchAll(/([A-Za-z][A-Za-z'’-]*)(?=(?:\.(?!\.)|!)(?:\s|$)|\s*$)/g)) {
    if (!DANGLING.has(m[1].toLowerCase())) continue
    const before = text.slice(0, m.index)
    const sentenceStart = Math.max(before.lastIndexOf('. '), before.lastIndexOf('! '), before.lastIndexOf('? '), before.lastIndexOf('\n'))
    // A real sentence, not an option or a label such as "Other".
    if (text.slice(sentenceStart + 1, m.index + m[1].length).trim().split(/\s+/).length < 4) continue
    add(m.index, m.index + m[1].length, 'Incomplete sentence', '', '')
  }

  // A comma after an introductory word or phrase at the start of a sentence ("However we will…" → "However, we will…"), on the last word of it.
  for (const m of text.matchAll(INTRODUCTORY)) {
    const phrase = m[2]
    const start = m.index + m[1].length + phrase.lastIndexOf(' ') + 1
    const end = m.index + m[1].length + phrase.length
    add(start, end, 'Punctuation', '', `${text.slice(start, end)},`)
  }

  // "If … please …": the clause that opens the sentence is closed with a comma before the request ("If you like it, please tell us why").
  for (const m of text.matchAll(/(?:^|[.!?]\s+)(?:if|when|after|before|once|whenever|although|while)\b[^,.!?;:\n]{3,80}?(\S)\s+please\b/gi)) {
    const end = m.index + m[0].length - m[0].match(/\s+please\b$/i)![0].length
    const start = end - m[1].length
    const word = text.slice(text.lastIndexOf(' ', start - 1) + 1, end)
    if (/[A-Za-z0-9]$/.test(word)) add(end - word.length, end, 'Punctuation', '', `${word},`)
  }

  // Extra spaces between words: the mark covers the word before and the word after, so there is something to see, and the fix puts one space between them.
  for (const m of text.matchAll(/(?<=\S) {2,}(?=\S)/g)) {
    // The words stop at punctuation, which is not part of them ("part." marks "part").
    const before = text.slice(0, m.index).match(/[^\s.,;:!?]+$/)?.[0] ?? ''
    const after = text.slice(m.index + m[0].length).match(/^[^\s.,;:!?]+/)?.[0] ?? ''
    add(m.index - before.length, m.index + m[0].length + after.length, 'Extra space', '', `${before}${before && after ? ' ' : before ? '' : ' '}${after}`)
  }

  // A question without its question mark: the last word (or a closing full stop or exclamation mark) takes it.
  if (options.question && INTERROGATIVE.test(text) && !text.includes('?') && text.trim().split(/[.!]\s/).length === 1) {
    const trimmed = text.trimEnd()
    if (/[.!]$/.test(trimmed)) add(trimmed.length - 1, trimmed.length, 'Question mark', '', '?')
    else {
      const last = [...trimmed.matchAll(/[A-Za-z0-9'’-]+$/g)][0]
      if (last) add(last.index, trimmed.length, 'Question mark', '', `${last[0]}?`)
    }
  }

  // A question that starts in lowercase.
  const first = text.match(/^\s*([a-z][A-Za-z'’-]*)/)
  if (first) {
    const start = text.indexOf(first[1])
    add(start, start + first[1].length, 'Sentence case', 'Start with a capital letter.', capitalise(first[1]))
  }

  return out.sort((a, b) => a.start - b.start || b.end - a.end)
}

/** Which way a pattern mark changes the letter case of a word, so the same change can be applied to a corrected spelling of it. */
function caseChange(word: string, replacement: string): ((value: string) => string) | null {
  if (replacement === word.toLowerCase()) return (v) => v.toLowerCase()
  if (replacement === capitalise(word.toLowerCase())) return (v) => capitalise(v.toLowerCase())
  if (replacement === capitalise(word)) return capitalise
  return null
}

const isPunctuationMark = (m: Mark) => m.label === 'Repeated punctuation'

/** Marks that overlap (typically several problems with the same word) as one mark over their combined range; see `bundleMarks`. */
function mergeOverlapping(text: string, marks: Mark[]): Mark[] {
  const sorted = [...marks].sort((a, b) => a.start - b.start || b.end - a.end)
  const clusters: Mark[][] = []
  for (const m of sorted) {
    const last = clusters[clusters.length - 1]
    if (last && m.start < Math.max(...last.map((x) => x.end))) last.push(m)
    else clusters.push([m])
  }
  return clusters.map((group) => {
    if (group.length === 1) return group[0]
    const start = Math.min(...group.map((m) => m.start))
    const end = Math.max(...group.map((m) => m.end))
    const around = (m: Mark, value: string) => `${text.slice(start, m.start)}${value}${text.slice(m.end, end)}`
    // Extra spaces along with other problems in the same words: every other fix applied, then the spaces closed.
    const spaceMarks = group.filter((m) => m.label === 'Extra space')
    let closed: string | undefined
    if (spaceMarks.length) {
      let t = text.slice(start, end)
      let limit = Infinity
      let fits = true
      for (const m of group.filter((x) => x.label !== 'Extra space').sort((a, b) => b.start - a.start)) {
        if (m.end > limit) fits = false
        else if (m.replacements[0] !== undefined) t = `${t.slice(0, m.start - start)}${m.replacements[0]}${t.slice(m.end - start)}`
        limit = m.start
      }
      if (fits) closed = t.replace(/ {2,}/g, ' ')
    }
    const individual = group.flatMap((m) => m.replacements.map((r) => around(m, r)))
    // Everything marks the very same word: the typo's correction with the case change applied to it.
    const sameWord = group.every((m) => m.start === start && m.end === end)
    const word = text.slice(start, end)
    const spelling = group.find((m) => !m.label)?.replacements[0]
    const casing = group.find((m) => m.label === 'Sentence case')
    const change = casing?.replacements[0] !== undefined ? caseChange(word, casing.replacements[0]) : null
    const combined = sameWord && spelling !== undefined && change ? [change(spelling)] : []
    const labels = [...new Set(group.map((m) => m.label ?? 'Possible typo'))]
    return { start, end, message: group[0].message, label: labels.join(' · '), replacements: [...new Set([...(closed !== undefined ? [closed] : []), ...combined, ...individual])].slice(0, 3) }
  })
}

/**
 * Groups the marks the researcher should deal with together, so each group is one underline and one card.
 * - Marks that overlap (a typo in a word that is also in Title Case) become one mark over their combined range.
 * - Marked words side by side, with only spaces between them, become one continuous mark. A comma or any other punctuation between them keeps them apart.
 * - A repeated-punctuation problem joins the marked word just before it. After a punctuation problem the next marked word starts a new group.
 * A group's card offers the combined fix first (every part's best fix applied), and, for several problems with one word, each fix on its own.
 * Marks that touch nothing stay as they are.
 */
export function bundleMarks(text: string, marks: Mark[]): Mark[] {
  const words = mergeOverlapping(text, marks)
  const groups: Mark[][] = []
  for (const m of words) {
    const group = groups[groups.length - 1]
    const previous = group?.[group.length - 1]
    if (group && previous && !isPunctuationMark(previous) && /^\s*$/.test(text.slice(previous.end, m.start))) group.push(m)
    else groups.push([m])
  }
  return groups.map((group) => {
    if (group.length === 1) return group[0]
    const start = group[0].start
    const end = group[group.length - 1].end
    let combined = ''
    let at = start
    let removed = false
    for (const m of group) {
      combined += text.slice(at, m.start)
      const fix = m.replacements[0]
      combined += fix ?? text.slice(m.start, m.end)
      if (fix === '') removed = true
      at = m.end
    }
    // A removed placeholder leaves a gap: close it.
    if (removed) combined = combined.replace(/ {2,}/g, ' ').replace(/\s+([?!.,;:])/g, '$1').trim()
    const labels = [...new Set(group.flatMap((m) => (m.label ?? 'Possible typo').split(' · ')))]
    return { start, end, message: group[0].message, label: labels.join(' · '), replacements: [combined] }
  })
}

export interface Proofread {
  /** The mistakes found in this exact text (none while it is being checked, or once the text has changed since), without the ones the researcher dismissed. */
  marksFor: (key: string, text: string) => Mark[] | undefined
  /** The researcher dismissed this word in this text: it is not underlined again (until the word changes). */
  dismiss: (key: string, word: string) => void
}

export const ProofreadContext = createContext<Proofread>({ marksFor: () => undefined, dismiss: () => undefined })
export const useProofread = () => useContext(ProofreadContext)

/**
 * What a text field passes to the design system's inline editors to show the underlines: the marks as ranges with their corrections, what to do when a
 * correction is applied (the new text goes to `onTextChange`), and what to do when a mark is dismissed. `enabled` false (a translated view) shows none.
 */
/**
 * A typo card offers one correction with an Apply, like every other card: the service's best suggestion (the first). The design system shows several as a "Choose a correction" list with no Apply button.
 *
 * Repeated spaces are one mistake with one correction. The service answers it with a list (each space on its own, then both), which the design system shows as a "Choose a correction" list with no
 * Apply button; here the marked words get the single corrected version, so the card has its Apply like any other.
 */
export const oneFix = (marked: string): string[] | null => (/\s{2,}/.test(marked) ? [marked.replace(/\s{2,}/g, ' ')] : null)

export function markProps(proofread: Proofread, key: string, text: string, onTextChange: (text: string) => void, enabled = true) {
  const marks = enabled ? proofread.marksFor(key, text) : undefined
  return {
    marks: marks?.map((m) => ({ start: m.start, end: m.end, suggestions: oneFix(text.slice(m.start, m.end)) ?? m.replacements.slice(0, 1) })),
    onMarkApply: (mark: { start: number; end: number }, replacement: string) => onTextChange(replaceRange(text, mark.start, mark.end, replacement)),
    onMarkDismiss: (mark: { start: number; end: number }) => proofread.dismiss(key, text.slice(mark.start, mark.end)),
  }
}

const DISMISSED_KEY = 'activity-builder:typos-dismissed:v1'
const dismissKey = (key: string, word: string) => `${key}|${word.trim().toLowerCase()}`

function loadDismissed(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(DISMISSED_KEY) ?? '[]') as string[])
  } catch {
    return new Set()
  }
}

interface Entry {
  text: string
  language: string
  marks: Mark[]
}

/**
 * Checks the activity's texts (questions, answer options, Context for AI, welcome and goodbye messages, research goal, audience profile) for typos as they
 * are written. It runs on its own (it is not AI), reads a text again once its wording has been stable for a moment, reads everything that needs it with one
 * request, remembers every answer, and spaces its requests to stay under the free service's limit.
 */
export function useProofreading(activity: Activity, enabled: boolean): Proofread {
  const [entries, setEntries] = useState<Record<string, Entry>>({})
  const [dismissed, setDismissed] = useState(loadDismissed)
  const cache = useRef(new Map<string, Mark[]>())
  const running = useRef(false)
  const again = useRef(false)
  const lastCall = useRef(0)
  const pausedUntil = useRef(0)
  const timer = useRef<number | undefined>(undefined)
  const latest = useRef(activity)
  latest.current = activity
  const entriesRef = useRef(entries)
  entriesRef.current = entries
  const language = activity.options.language

  /** Reads every text that has no answer for its current wording, with one request, and keeps going while more turned up in the meantime. */
  const run = async () => {
    if (running.current) {
      again.current = true
      return
    }
    running.current = true
    try {
      do {
        again.current = false
        const lang = latest.current.options.language
        const todo = proofreadItems(latest.current).filter((i) => {
          const entry = entriesRef.current[i.key]
          return !(entry && entry.text === i.text && entry.language === lang)
        })
        const fresh: Record<string, Entry> = {}
        const missing: ProofreadItem[] = []
        for (const i of todo) {
          const hit = cache.current.get(`${lang}|${i.text}`)
          if (hit) fresh[i.key] = { text: i.text, language: lang, marks: hit }
          else missing.push(i)
        }
        if (missing.length) {
          // While LanguageTool is rate limited the dictionary reads the texts at once; otherwise it is asked, and the dictionary stands in if it can't answer.
          const standIn = async () => {
            const found = await spellCheckTexts(missing, lang)
            // Not remembered as LanguageTool's answer: the texts are read by it again once they change.
            for (const i of missing) fresh[i.key] = { text: i.text, language: lang, marks: found[i.key] ?? [] }
          }
          if (Date.now() < pausedUntil.current) await standIn()
          else {
            const wait = Math.max(lastCall.current + GAP_MS, pausedUntil.current) - Date.now()
            if (wait > 0) {
              // Too soon to ask LanguageTool again: the dictionary's marks show at once, and LanguageTool's answer replaces them when it comes (Megan's test, 2026-11-18: a typo
              // showed only seconds after the field was saved).
              await standIn()
              setEntries((prev) => ({ ...prev, ...fresh }))
              await new Promise((resolve) => window.setTimeout(resolve, wait))
            }
            lastCall.current = Date.now()
            try {
              const found = await checkTexts(missing, lang)
              for (const i of missing) {
                cache.current.set(`${lang}|${i.text}`, found[i.key] ?? [])
                fresh[i.key] = { text: i.text, language: lang, marks: found[i.key] ?? [] }
              }
            } catch (err) {
              if (err instanceof Error && err.message === 'rate_limited') pausedUntil.current = Date.now() + RATE_LIMITED_PAUSE_MS
              console.error(err)
              await standIn()
            }
          }
        }
        if (Object.keys(fresh).length) setEntries((prev) => ({ ...prev, ...fresh }))
      } while (again.current)
    } finally {
      running.current = false
    }
  }

  // Whenever any text changed, read what is new once the writing has paused.
  useEffect(() => {
    if (!enabled) return
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => void run(), SETTLE_MS)
    // The run reads the latest activity itself; `entries` only changes when a read finishes, which never needs another one for the same wording.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activity, language, enabled])

  useEffect(() => () => window.clearTimeout(timer.current), [])

  const dismiss = (key: string, word: string) =>
    setDismissed((prev) => {
      const next = new Set(prev).add(dismissKey(key, word))
      try {
        localStorage.setItem(DISMISSED_KEY, JSON.stringify([...next]))
      } catch {
        /* storage unavailable: the dismissal lasts until the page is closed */
      }
      return next
    })

  // A word the study uses as a name in several places is not a typo (`studyNames`); worked out once per change of the study.
  const names = useMemo(() => studyNames(activity), [activity])
  return {
    marksFor: (key, text) => {
      const local = localMarks(text, { question: key.startsWith('q:') })
      const entry = entries[key]
      const typos = entry?.text === text && entry.language === language ? withoutNames(text, entry.marks, names) : []
      const all = bundleMarks(text, [...local, ...typos]).filter((m) => !dismissed.has(dismissKey(key, text.slice(m.start, m.end))))
      return all.length || entry?.text === text ? all : undefined
    },
    dismiss,
  }
}
