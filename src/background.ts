import { studyDetailLines, type Activity, type StudyDetails } from './types'

/** The most background text the AI is given (typed text and the uploaded documents together), so a long document can't crowd out the study itself. */
export const BACKGROUND_MAX_CHARS = 8000

/** The study-level background context for the AI: what the researcher typed, then the text of each uploaded document. Empty when there is none. */
export function backgroundText(a: Pick<Activity, 'backgroundContext' | 'backgroundFiles'>): string {
  const parts = [a.backgroundContext?.trim() ?? '', ...(a.backgroundFiles ?? []).filter((f) => f.text?.trim()).map((f) => `${f.name}:\n${f.text!.trim()}`)].filter(Boolean)
  const text = parts.join('\n\n')
  return text.length > BACKGROUND_MAX_CHARS ? `${text.slice(0, BACKGROUND_MAX_CHARS).trimEnd()}…` : text
}

/** The line every AI input carries when the study has background context (none otherwise). */
export const backgroundLine = (a: Pick<Activity, 'backgroundContext' | 'backgroundFiles'>): string[] => {
  const text = backgroundText(a)
  return text ? [`Background context (study level; use it as context, do not quote it): ${text}`] : []
}

/**
 * The background context the study details give (Tamy, 2026-12-04: the Study details step is gone, and what the assistant gathered for it goes in the Background context card):
 * the researcher's context lines as a paragraph, then the links, material, images, task length and device one per line. Empty when there are none.
 */
export function backgroundFromDetails(d?: StudyDetails): string {
  const context = (d?.context ?? []).map((c) => c.trim()).filter(Boolean).join(' ')
  const rest = studyDetailLines({ ...d, context: undefined })
  return [context, rest.join('\n')].filter(Boolean).join('\n\n')
}

/** What the AI would take as background from the brief, written by rules (no model call): the goal, the audience and the learning objectives, as context for every question. */
export function inferBackground(a: Pick<Activity, 'goal' | 'audienceDescription' | 'method' | 'learningObjectives'>): string {
  const goal = a.goal.trim()
  if (!goal) return ''
  const who = a.audienceDescription?.trim()
  const learn = (a.learningObjectives ?? []).map((o) => o.text.trim().replace(/[.!?]+$/, '')).filter(Boolean)
  return `This study is about: ${goal}${/[.!?]$/.test(goal) ? '' : '.'}${who ? ` The people taking part are: ${who}${/[.!?]$/.test(who) ? '' : '.'}` : ''}${learn.length ? ` It aims to: ${learn.join('; ')}.` : ''} Use this as context when asking follow-up questions.`
}

/** An AI interview always lands with background context: when the researcher has not written any (and none was kept), the one inferred from the brief is added, tagged Inferred. */
export function withBackground<T extends Pick<Activity, 'goal' | 'audienceDescription' | 'method' | 'learningObjectives' | 'backgroundContext' | 'inferred'>>(a: T): T {
  if (a.method !== 'ai-interview' || a.backgroundContext !== undefined) return a
  const text = inferBackground(a)
  return text ? { ...a, backgroundContext: text, inferred: [...new Set([...(a.inferred ?? []), 'background' as const])] } : a
}
