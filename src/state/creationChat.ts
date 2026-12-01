import { creationSummary } from '../creationSummary'
import { planReadyText } from '../intake/modeAsk'
import { openingText } from '../intake/opening'
import { topicOf } from '../messages'
import { RESEARCH_METHOD_LABELS, objectivesOf, type Activity, type CreationMessage } from '../types'
import type { ChatMessage } from '../ai/useGeminiChat'

/**
 * The conversation that led to an activity being built (what the researcher described, the goal and audience the AI understood, the method, the settings), kept with the
 * activity so its chat always opens with it. Activities made in the New activity chat keep the real one; the others (the samples, and any saved before this) get the one
 * they would have had, written from what the activity says.
 */

export const toStored = (messages: ChatMessage[]): CreationMessage[] =>
  messages.map((m) => ({ id: m.id, role: m.role, text: m.text, at: m.at.toISOString(), file: m.file, proposal: m.proposal, after: m.after }))

export const fromStored = (messages: CreationMessage[]): ChatMessage[] => messages.map((m) => ({ id: m.id, role: m.role, text: m.text, at: new Date(m.at), file: m.file, proposal: m.proposal, after: m.after }))

/**
 * The conversation an activity would have had if it had been made in the New study chat as it goes today (Tamy, 2026-12-01): the study type was picked with its button (New AI
 * Interview), so the chat never asks for it, and there is no settings step. The chat opens with what the AI needs, the researcher describes the study, the AI says it filled the plan
 * and asks the last question, the researcher clicks Build study, and the AI says what it created.
 */
export function reconstructCreationChat(a: Activity): CreationMessage[] {
  const method = RESEARCH_METHOD_LABELS[a.method]
  const finished = Date.parse(a.updatedAt ?? '')
  // Spread over the few minutes before the activity was last saved, so the messages carry sensible times in order.
  const start = (Number.isFinite(finished) ? finished : Date.now()) - 5 * 60_000
  const at = (i: number) => new Date(start + i * 45_000).toISOString()
  // The researcher's message reads as typed: a goal that starts with what to do ("Understand why…") becomes "I want to understand why…".
  const goal = a.goal.trim().replace(/^(Understand|Learn|Identify|Explore|Find out|Discover|See|Know)\b/, (w) => `I want to ${w.toLowerCase()}`)
  const about = [goal, a.audienceDescription?.trim() ? `Audience: ${a.audienceDescription.trim()}` : ''].filter(Boolean).join('\n\n')
  const messages: Omit<CreationMessage, 'id' | 'at'>[] = [
    { role: 'ai', text: openingText() },
    { role: 'user', text: about || `A ${method} study called ${a.name}.` },
    { role: 'ai', text: `I’ve filled in your study plan from what you told me: the research goal, who you want to interview and the topics to cover.\n\n${planReadyText(objectivesOf(a).length)}` },
    { role: 'user', text: 'Build study' },
    // The conversation always ends with the assistant, saying what it built.
    { role: 'ai', text: creationSummary(a, 'what you described', null) },
  ]
  return messages.map((m, i) => ({ ...m, id: `creation-${a.id}-${i}`, at: at(i) }))
}

/** The activity with its creation conversation: the one it has, or the one it would have had. */
export const withCreationChat = (a: Activity): Activity => {
  if (!a.creationChat?.length) return { ...a, creationChat: reconstructCreationChat(a) }
  // One saved before the conversation always ended with the assistant ends with the researcher's settings: the assistant's last message is added.
  const last = a.creationChat[a.creationChat.length - 1]
  if (last.role === 'ai') return a
  const tail = reconstructCreationChat(a).slice(-1)[0]
  return { ...a, creationChat: [...a.creationChat, { ...tail, id: `${last.id}-built`, at: new Date(Date.parse(last.at) + 45_000).toISOString() }] }
}

const TRAILING = new Set(['a', 'an', 'the', 'to', 'of', 'in', 'on', 'for', 'with', 'and', 'or', 'than', 'that', 'who', 'is', 'are'])
const MAX_TITLE_WORDS = 9

/**
 * The name of the conversation that led to an activity, written the way Claude and Gemini name a chat: a short, sentence-case phrase about what the conversation is for
 * (here, the research question), never the activity's own name and with no closing punctuation. It is cut at a natural break (a comma) when the goal runs long.
 */
export function creationChatTitle(a: Pick<Activity, 'goal' | 'name' | 'method'>): string {
  const topic = topicOf(a.goal ?? '').replace(/\s+/g, ' ').trim()
  if (!topic) return `${RESEARCH_METHOD_LABELS[a.method]} setup`
  let words = topic.split(' ')
  if (words.length > MAX_TITLE_WORDS) {
    const comma = words.slice(0, MAX_TITLE_WORDS).findLastIndex((w) => /,$/.test(w))
    const clause = topic.split(/\s+(?:rather than|instead of|and which|so that)\s+/i)[0].split(' ')
    words = comma >= 3 ? words.slice(0, comma + 1) : clause.length <= MAX_TITLE_WORDS && clause.length >= 3 ? clause : words.slice(0, MAX_TITLE_WORDS)
    // Cut mid-sentence, a trailing "to the meal" is dropped rather than left half said.
    const tail = words.findLastIndex((w, i) => i >= 4 && /^(?:to|of|in|for|with|at|on|from|about)$/i.test(w))
    if (words.length === MAX_TITLE_WORDS && tail >= 4) words = words.slice(0, tail)
  }
  while (words.length > 3 && TRAILING.has(words[words.length - 1].replace(/[,;:]+$/, '').toLowerCase())) words = words.slice(0, -1)
  const title = words.join(' ').replace(/[,;:.!?]+$/, '')
  return `${title.charAt(0).toUpperCase()}${title.slice(1)}`
}
