import { confirmedSettingsText } from '../ai/intake'
import { METHODS } from '../methods'
import { RESEARCH_METHOD_LABELS, type Activity, type CreationMessage } from '../types'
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
    { role: 'ai', text: 'Here’s the bigger picture I think you’re after:', proposal: { goal: a.goal, audience: a.audienceDescription ?? '' }, after: OUTRO },
    { role: 'user', text: method },
    { role: 'ai', text: `Before I build your ${method} activity, please confirm the settings that have the biggest impact on how it runs.` },
    { role: 'user', text: confirmedSettingsText({ language: a.options.language, ...(config.recordVideo ? { recordVideo: a.options.recordVideo } : {}) }) },
  ]
  return messages.map((m, i) => ({ ...m, id: `creation-${a.id}-${i}`, at: at(i) }))
}

/** The activity with its creation conversation: the one it has, or the one it would have had. */
export const withCreationChat = (a: Activity): Activity => (a.creationChat?.length ? a : { ...a, creationChat: reconstructCreationChat(a) })
