import { Type, type Content, type FunctionDeclaration } from '@google/genai'
import { askJson } from './askJson'

/**
 * The platform's facts, looked up only when a researcher asks (Zolin, decided 2026-11-05): the New study assistant (intake-agent) and the builder chat (chat-assistant) call the tool
 * `check_platform`, which asks the prompt `platform-facts` and returns its JSON reply as the tool result. The facts live in that prompt, in Braintrust, so a new one is added once, not in two
 * prompts. The text below is the code's fallback copy, used only when Braintrust has no such prompt.
 */
export const PLATFORM_FACTS_TEMPLATE = `You answer a market researcher's question about what AI Interviews on the Discuss platform can and cannot do, from these facts only.
- Up to 40 questions in total, open-ended and closed-ended together; no more than 15 open-ended is recommended, because beyond that interviews usually run past about 30 minutes and answer quality drops.
- Question types: open-ended (answered by video or audio), screen recording, single select, multi select and rating (3 or 5 points). The moderator can ask 0 to 5 follow-ups on an open-ended question.
- There is no skip logic, no blocks or sections, and the AI moderator does not read scripted transitions. Every participant gets every question; randomization shuffles all the questions, never only some.
- Screen recording works on desktop only and camera flip on mobile only. No "Other, please specify" choices and no quota or screening questions.
- Respondents in China, North Korea, Russia, Belarus, Cuba, Iran, Syria, Venezuela and Ukraine cannot take an AI Interview.
Answer in one to three plain sentences, in the researcher's language. When the facts do not settle it, say you cannot confirm it.
Reply with JSON only: {"status": "supported" | "not_supported" | "limited" | "cannot_confirm", "answer": string}.`

export type PlatformAnswer = { status: 'supported' | 'not_supported' | 'limited' | 'cannot_confirm'; answer: string }

/** What the tool returns when the prompt cannot be asked or answers in another shape. */
export const CANNOT_CONFIRM: PlatformAnswer = { status: 'cannot_confirm', answer: 'I can’t confirm that here.' }

const STATUSES = ['supported', 'not_supported', 'limited', 'cannot_confirm']

/** The tool the two chats call for a platform question. */
export const CHECK_PLATFORM_TOOL: FunctionDeclaration = {
  name: 'check_platform',
  description:
    'Ask whether AI Interviews or Discuss support something (question types, limits, logic or randomization, sessions, stimuli, links, devices, recording, messages, settings, countries, languages, translation). Use it whenever the researcher asks what the platform can do; never answer such a question from memory, and pass its answer on in your own words.',
  parameters: { type: Type.OBJECT, properties: { question: { type: Type.STRING, description: 'The researcher’s question, on its own, in plain words.' } }, required: ['question'] },
}

export type CheckPlatform = (question: string) => Promise<PlatformAnswer>

/** Asks `platform-facts` one question. Never throws: a failure, or a reply in another shape, is "can't confirm". */
export const checkPlatform: CheckPlatform = async (question) => {
  const q = question.trim()
  if (!q) return CANNOT_CONFIRM
  try {
    const raw = await askJson<{ status?: unknown; answer?: unknown }>(PLATFORM_FACTS_TEMPLATE, [{ role: 'user', parts: [{ text: `Question: ${q.slice(0, 2000)}` }] }] as Content[], false, 'light', { slug: 'platform-facts', vars: { question: q.slice(0, 2000) } })
    const answer = typeof raw.answer === 'string' ? raw.answer.trim() : ''
    return typeof raw.status === 'string' && STATUSES.includes(raw.status) && answer ? { status: raw.status as PlatformAnswer['status'], answer } : CANNOT_CONFIRM
  } catch {
    return CANNOT_CONFIRM
  }
}
