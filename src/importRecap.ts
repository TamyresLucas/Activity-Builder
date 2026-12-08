import type { Activity, BriefField } from './types'

const NAMES: Record<BriefField, string> = { goal: 'research goal', audience: 'audience profile', objectives: 'learning objectives' }
const list = (items: string[]) => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`)

/**
 * What the builder chat says when a study was imported from a file (Jilleun and Zolin, design review 2026-11-20; the 2026-11-20 huddle): what came from the file, what the AI wrote because
 * the file did not have it (tagged Inferred), what could not be built exactly as written, and that the researcher can keep it or change it. Plain text, as the chat shows it.
 */
export function importRecap(a: Activity, written: BriefField[], notes: string[], file: string, guidedByFile?: boolean[]): string {
  const n = a.questions.length
  const missing = (['goal', 'audience', 'objectives'] as const).filter((f) => (f === 'goal' ? !a.goal.trim() : f === 'audience' ? !a.audienceDescription.trim() : !(a.learningObjectives?.length ?? 0)))
  // Only what the AI wrote is said to be (Tamy, 2026-12-08: Lev's guide had its own welcome and guidance for every question, and the chat said it wrote them): the welcome and goodbye when
  // they are tagged Inferred, and the guidance of an open-ended question the file gave none for.
  // `guidedByFile` says, question by question, whether the file gave its guidance; without it every open-ended question's guidance counts as written.
  const wroteGuidance = a.questions.some((q, i) => q.kind === 'open-end' && !guidedByFile?.[i])
  const wrote = [
    ...(a.inferred?.includes('welcome') && a.inferred?.includes('goodbye') ? ['the welcome and goodbye messages'] : a.inferred?.includes('welcome') ? ['the welcome message'] : a.inferred?.includes('goodbye') ? ['the goodbye message'] : []),
    ...(a.method === 'ai-interview' ? ['the background context'] : []),
    ...(wroteGuidance ? [guidedByFile?.some(Boolean) ? 'what the AI moderator should probe for on the open-ended questions the file gave no guidance for' : 'what the AI moderator should probe for on each open-ended question'] : []),
  ]
  const parts = [
    n ? `I imported ${n} ${n === 1 ? 'question' : 'questions'} from ${file} as written.` : `I couldn’t find any questions in ${file}: add them in the builder, or ask me to draft some.`,
    written.length ? `The file didn’t state the ${list(written.map((f) => NAMES[f]))}, so I wrote ${written.length === 1 && written[0] !== 'objectives' ? 'it' : 'them'} from what it says. ${written.length === 1 && written[0] !== 'objectives' ? 'It’s' : 'They’re'} tagged Inferred in the Summary.` : '',
    missing.length ? `I couldn’t find the ${list(missing.map((f) => NAMES[f]))} in the file: add ${missing.length === 1 && missing[0] !== 'objectives' ? 'it' : 'them'} in the Summary.` : '',
    // The background context the AI moderator reads is written for an imported AI interview too (`withBackground`), and tagged Inferred (Tamy, 2026-12-01).
    wrote.length ? `I also wrote ${list(wrote)}.` : '',
  ].filter(Boolean)
  const changed = notes.length ? `\n\nWhat I couldn’t build exactly as written:\n${notes.map((x) => `- ${x}`).join('\n')}` : ''
  return `${parts.join(' ')}${changed}\n\nTell me anything you’d change.`
}
