import type { Content } from '@google/genai'
import { askJson } from './askJson'
import type { Stimulus } from '../types'

/**
 * A video stimulus's lead-in: what the AI moderator says before the video plays (Tamy, 2026-12-22). In the interview the moderator says it, the video plays 2 s later
 * and the question comes when it ends, so the lead-in tells respondents what they will watch and that a question follows. The AI writes it from the video's title and
 * the question; the template stands in at once and stays when no model answers. The researcher can always edit it.
 */
export const VIDEO_LEAD_IN_SYSTEM = `You write the one sentence an AI interviewer says to a research participant just before a video plays. The participant watches the video, then hears a question about it.

Write it from the video's title and the question:
- Start with "Watch this video" or "Watch this short video" (short only when the length given is 3 minutes or less), then say in a few plain words what the video is about, then say a question follows, for example: "Watch this short video about the zoo, then answer the question that follows."
- Say what it is about only as far as the title makes it clear. A title that is a code, a file name or says nothing clear: leave the topic out ("Watch this short video, then answer the question that follows.").
- Never quote the title, name the channel, give the length, ask the question itself or say what the participant should think of it.
- Write in the language of the question, at most 140 characters, one sentence ending with a full stop.

Reply with JSON only: {"leadIn": string}.`

const SHORT_SECONDS = 180

/** The lead-in the rules write: the AI's sentence without the topic. */
export function templateLeadIn(seconds?: number): string {
  return `Watch this ${seconds && seconds <= SHORT_SECONDS ? 'short ' : ''}video, then answer the question that follows.`
}

/** Asks the AI for a video's lead-in; '' when no model answers or the reply is unusable, so the template stays. */
export async function writeVideoLeadIn(video: Pick<Stimulus, 'name' | 'youtube'>, question: string): Promise<string> {
  const seconds = video.youtube?.seconds
  // An uploaded file's name is its title, without the extension.
  const text = [`Video title: ${video.youtube ? video.name : video.name.replace(/\.[a-z0-9]{2,4}$/i, '')}`, seconds ? `Length: ${Math.max(1, Math.round(seconds / 60))} minute(s)` : '', question.trim() ? `Question: ${question.trim()}` : ''].filter(Boolean).join('\n')
  try {
    const raw = await askJson<{ leadIn?: unknown }>(VIDEO_LEAD_IN_SYSTEM, [{ role: 'user', parts: [{ text }] }] as Content[], false, 'light', { slug: 'video-lead-in' })
    const line = typeof raw.leadIn === 'string' ? raw.leadIn.trim().replace(/^["“]+|["”]+$/g, '') : ''
    return line && line.length <= 200 ? line : ''
  } catch {
    return ''
  }
}
