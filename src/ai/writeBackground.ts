import type { Content } from '@google/genai'
import type { Activity } from '../types'
import { askJson } from './askJson'

/**
 * The background context the AI moderator reads, written by AI for an AI interview whose researcher wrote none (Tamy, 2026-12-04: "I dont want it just to copy and paste research
 * goal, audience profile, etc. I want it to write something that will add something valuable to the AI moderator"). What it covers follows what practitioners brief a moderator on
 * (sources, 2026-12-04: discuss.io/blog/how-to-get-the-most-out-of-ai-moderated-interviews-a-practical-guide-for-qualitative-researchers, help.outset.ai "Improving participant experience",
 * questionpro.com/blog/ai-moderated-interview-guide, nngroup.com/articles/ai-interviewers, quirks.com "Minimizing client problems on focus group projects"): the decision behind the study, what to listen and probe for, what a useful answer is, the
 * terms and names, what not to re-ask, tone and care, and the guardrails. The moderator and the assistant already get the goal, audience and objectives, so they are never restated.
 * What can't be known from the study (the business decision, hypotheses) is written as an assumption for the researcher to confirm. Both sides of the decision, factors as probes not a
 * checklist, and skipping without explaining were added after the chat found them missing in one (Tamy, 2026-12-04). The text below is the code's fallback copy; the
 * prompt is managed in Braintrust.
 */
export const BACKGROUND_WRITE_TEMPLATE = `You brief an AI moderator who will run one-to-one research interviews for a market researcher. The moderator already has the research goal, the audience profile, the learning objectives and the questions: never restate or paraphrase them.
Write the background context the moderator reads before every interview, to help it probe well and judge answers. The same text also guides the assistant that reviews and improves the study. Cover only what the study below supports, in short labelled lines, in this order, leaving out any line you have nothing specific for:
Decision: the business decision the findings likely feed and why it matters. You can't know it for sure: end the line with "(assumed, confirm)".
Listen for: the signals that matter most for this goal, on both sides of the decision (what draws people in or keeps them, as well as what pushes them away; e.g. the moment a choice was made, trade-offs, emotional versus practical reasons, comparisons with alternatives), and what to probe when they come up. Name factors as possible probes, not a checklist: participants may raise others, and those count.
Useful answer: what a good answer contains (a specific, recent example; the why behind a choice) and when to ask for one (vague, short or general answers).
Terms: brand, product, competitor and category names, and jargon from the study or the attached documents, with what they mean; how participants likely talk about the topic.
Known facts: what the attached documents already establish, so the moderator does not ask it again.
Tone and care: the tone that suits this audience, and any topic that may be sensitive for them and how to handle it; participants can skip a detail without having to explain why.
Avoid: leading or suggesting answers, assuming a problem, defending or pitching the product, more than one question at a time; add any risk specific to this study.
Be specific to this study: no line that would fit any study. Plain sentences, no markdown, no bullets, at most 900 characters in all. Write in the study's language.
Reply with JSON only: {"text": string}.`

/** What the prompt is sent: the study as the moderator will run it, and the text of its documents (attached when it was made, or added under Sources). */
export function backgroundWriteMessage(a: Pick<Activity, 'name' | 'goal' | 'audienceDescription' | 'learningObjectives' | 'questions' | 'studyDetails' | 'attachedFiles' | 'backgroundFiles' | 'options'>): string {
  // The files attached when it was made and the documents added under Sources.
  const files = [...(a.attachedFiles ?? []), ...(a.backgroundFiles ?? [])]
    .filter((f) => f.text?.trim())
    .map((f) => `${f.name}:\n${f.text!.trim().slice(0, 3000)}`)
    .join('\n\n')
    .slice(0, 6000)
  return [
    `Study: ${a.name}`,
    a.options?.language && `Language: ${a.options.language}`,
    `Research goal: ${a.goal.trim()}`,
    a.audienceDescription?.trim() && `Audience: ${a.audienceDescription.trim()}`,
    a.learningObjectives?.length && `Learning objectives:\n${a.learningObjectives.map((o) => `- ${o.text}`).join('\n')}`,
    a.questions.length && `Questions:\n${a.questions.slice(0, 30).map((q, i) => `${i + 1}. ${q.text}`).join('\n')}`,
    a.studyDetails?.material?.length && `Material tested: ${a.studyDetails.material.join('; ')}`,
    files && `Attached documents:\n${files}`,
  ]
    .filter(Boolean)
    .join('\n')
}

/** Writes the background context. Empty when no model answers or the reply is unusable: the rules' text then stays (`inferBackground`). Never throws. */
export async function writeBackground(a: Parameters<typeof backgroundWriteMessage>[0]): Promise<string> {
  if (!a.goal.trim()) return ''
  const text = backgroundWriteMessage(a)
  try {
    const raw = await askJson<{ text?: unknown }>(BACKGROUND_WRITE_TEMPLATE, [{ role: 'user', parts: [{ text }] }] as Content[], false, 'writing', { slug: 'background-context-write', vars: { study: text } })
    const out = typeof raw.text === 'string' ? raw.text.trim() : ''
    // Too short to add anything, or a run-on: the rules' text is kept.
    return out.length >= 80 && out.length <= 2000 ? out : ''
  } catch {
    return ''
  }
}
