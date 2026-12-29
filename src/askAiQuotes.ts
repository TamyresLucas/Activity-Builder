import type { Activity, Question } from './types'
import { ASK_AI_TEXT_IDS, contextAskAiId } from './components/CardAskAi'

/** "Question 2 (“…”): " for one active question; lists all when several are on. */
export function askAiPrefix(activity: Activity, ids: string[]): string {
  const picked = activity.questions
    .map((q, i) => ({ q, n: i + 1 }))
    .filter(({ q }) => ids.includes(q.id))
  const label = ({ q, n }: { q: Question; n: number }) => `${n} (“${q.text}”)`
  // The study's texts picked on their cards (Tamy, 2026-11-25), and a question's Context for AI by its number.
  const contexts = activity.questions.map((q, i) => ({ q, n: i + 1 })).filter(({ q }) => ids.includes(contextAskAiId(q.id)))
  const parts = [
    ids.includes(ASK_AI_TEXT_IDS.goal) ? 'the research goal' : '',
    ids.includes(ASK_AI_TEXT_IDS.audience) ? 'the audience profile' : '',
    ids.includes(ASK_AI_TEXT_IDS.objectives) ? 'the learning objectives' : '',
    ids.includes(ASK_AI_TEXT_IDS.background) ? 'the background context' : '',
    ids.includes('welcome') ? 'the welcome screen' : '',
    picked.length ? `${picked.length === 1 ? 'Question' : 'Questions'} ${picked.map(label).join(', ')}` : '',
    ...contexts.map(({ n }) => `the guidance for the AI moderator of question ${n}`),
    ids.includes('goodbye') ? 'the goodbye message' : '',
  ].filter(Boolean)
  return parts.length ? `${parts.join(', ')}: ` : ''
}

/** What a quote chip says for an item picked with Ask AI: "Question 2 (“…”)", "the research goal"… */
export function quoteLabel(activity: Activity, id: string): string {
  const words = askAiPrefix(activity, [id]).replace(/: $/, '')
  return words.charAt(0).toUpperCase() + words.slice(1)
}

/** The name alone of an item picked with Ask AI, from its quote label: "Question 2", "Research goal", "Question 3 guidance" (the tag in a phone's Ask AI box; Tamy, 2026-12-29). */
export function quoteName(label: string): string {
  const guidance = /^the guidance .* of question (\d+)$/i.exec(label)
  if (guidance) return `Question ${guidance[1]} guidance`
  const name = label.replace(/ \(“[\s\S]*$/, '').replace(/^the /i, '')
  return name.charAt(0).toUpperCase() + name.slice(1)
}

/**
 * The message the chat gets for the quotes attached with Ask AI and what was typed: each item it is about, with its comment, then the typed text. One item without a comment reads as the
 * old prefix did ("Question 2 (“…”): make it shorter"), which the chat's tools already read.
 */
export function quotedMessage(activity: Activity, quotes: { id: string; comment: string }[], text: string): string {
  const typed = text.trim()
  if (!quotes.length) return text
  const lines = quotes.map((q) => `${askAiPrefix(activity, [q.id]).replace(/: $/, '')}${q.comment ? `: ${q.comment}` : ''}`)
  if (quotes.length === 1 && !quotes[0].comment) return typed ? `${lines[0]}: ${typed}` : lines[0]
  return [...lines, ...(typed ? [typed] : [])].join('\n')
}

/** The chat box's placeholder: with one item selected on a phone (a quote with no comment yet), it says the request is about that item (Tamy, 2026-12-29). */
export function chatPlaceholder(quotes: { label: string; comment: string }[]): string {
  const [only] = quotes
  if (quotes.length !== 1 || only.comment) return 'Add context or ask for changes…'
  const name = only.label.replace(/ \(“[\s\S]*$/, '')
  return `Ask for changes to ${name.charAt(0).toLowerCase()}${name.slice(1)}…`
}
