import { researchTypeInfo, type ResearchTypeId } from '../researchTypes'
import type { Question } from '../types'

const LINK = /\bhttps?:\/\/[^\s<>)"']+|\bwww\.[^\s<>)"']+/i

/** The first link in the text, as an address a browser opens; undefined when there is none. */
export function findLink(text: string): string | undefined {
  const found = text.match(LINK)?.[0]?.replace(/[.,;:!?]+$/, '')
  if (!found) return undefined
  return /^https?:\/\//i.test(found) ? found : `https://${found}`
}

/** Whether the research method asks for a link (to the site or prototype) and the researcher has not given one in what they wrote. */
export const needsLink = (type: ResearchTypeId, said: string): boolean => (researchTypeInfo(type).needs ?? []).some((n) => n.kind === 'url' && n.asked) && !findLink(said)

/** The reply to "paste the link, or skip": a link, a skip, or neither (null). */
export function readLinkReply(text: string): { url: string } | { skip: true } | null {
  const url = findLink(text)
  if (url) return { url }
  return /^(skip|later|no|not yet|i('| wi)?ll add (it )?later|don'?t have (it|one)|none)\b/i.test(text.trim()) ? { skip: true } : null
}

/** The link goes with the screen-recording questions that have none: it is what respondents are given to open (the optional link of such a question). */
export function withLink(questions: Question[], url: string): Question[] {
  return questions.map((q) => (q.kind === 'screen-recording' && !q.url ? { ...q, url } : q))
}
