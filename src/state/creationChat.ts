import { confirmedSettingsText } from '../ai/intake'
import { creationSummary } from '../creationSummary'
import { METHODS } from '../methods'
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

const OUTRO = 'Let me know if I understood correctly, or ask me to make adjustments.'

/** The conversation an activity would have had if it had been made in the New activity chat. */
export function reconstructCreationChat(a: Activity): CreationMessage[] {
  const method = RESEARCH_METHOD_LABELS[a.method]
  const finished = Date.parse(a.updatedAt ?? '')
  // Spread over the few minutes before the activity was last saved, so the messages carry sensible times in order.
  const start = (Number.isFinite(finished) ? finished : Date.now()) - 5 * 60_000
  const at = (i: number) => new Date(start + i * 45_000).toISOString()
  const config = METHODS[a.method].options
  const about = [a.goal.trim(), a.audienceDescription?.trim() ? `Audience: ${a.audienceDescription.trim()}` : ''].filter(Boolean).join('\n\n')
  const messages: Omit<CreationMessage, 'id' | 'at'>[] = [
    { role: 'user', text: about || `A ${method} activity called ${a.name}.` },
    { role: 'ai', text: 'Here’s the bigger picture I think you’re after:', proposal: { goal: a.goal, audience: a.audienceDescription ?? '', ...(a.audienceSelection ? { audienceSelection: a.audienceSelection } : {}), ...(objectivesOf(a).length ? { objectives: objectivesOf(a).map((o) => o.text) } : {}) }, after: OUTRO },
    { role: 'user', text: method },
    { role: 'ai', text: `Before I build your ${method} activity, please confirm the settings that have the biggest impact on how it runs.` },
    { role: 'user', text: confirmedSettingsText({ language: a.options.language, ...(config.recordVideo ? { recordVideo: a.options.recordVideo } : {}) }) },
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
