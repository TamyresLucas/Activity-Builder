import type { Activity, BriefField } from './types'

const NAMES: Record<BriefField, string> = { goal: 'research goal', audience: 'audience profile', objectives: 'learning objectives' }
const list = (items: string[]) => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`)

/**
 * What the builder chat says when a study was imported from a file (Jilleun and Zolin, design review 2026-11-20; the 2026-11-20 huddle): what came from the file, what the AI wrote because
 * the file did not have it (tagged Inferred), what could not be built exactly as written, and that the researcher can keep it or change it. Plain text, as the chat shows it.
 */
export function importRecap(a: Activity, written: BriefField[], notes: string[], file: string, opts: { messagesFromFile?: boolean } = {}): string {
  const n = a.questions.length
  const missing = (['goal', 'audience', 'objectives'] as const).filter((f) => (f === 'goal' ? !a.goal.trim() : f === 'audience' ? !a.audienceDescription.trim() : !(a.learningObjectives?.length ?? 0)))
  const openEnded = a.questions.some((q) => q.kind === 'open-end')
  const parts = [
    n ? `I imported ${n} ${n === 1 ? 'question' : 'questions'} from ${file} as written.` : `I couldn’t find any questions in ${file}: add them in the builder, or ask me to draft some.`,
    written.length ? `The file didn’t state the ${list(written.map((f) => NAMES[f]))}, so I wrote ${written.length === 1 && written[0] !== 'objectives' ? 'it' : 'them'} from what it says. ${written.length === 1 && written[0] !== 'objectives' ? 'It’s' : 'They’re'} tagged Inferred in the Summary.` : '',
    missing.length ? `I couldn’t find the ${list(missing.map((f) => NAMES[f]))} in the file: add ${missing.length === 1 && missing[0] !== 'objectives' ? 'it' : 'them'} in the Summary.` : '',
    // The welcome and goodbye came from the file when it had them (the Subscriber Study sample, Tamy 2026-12-01): then the recap doesn't say the AI wrote them.
    opts.messagesFromFile
      ? openEnded ? 'I also wrote what the AI moderator should probe for on each open-ended question.' : ''
      : `I also wrote the welcome and goodbye messages${openEnded ? ' and what the AI moderator should probe for on each open-ended question' : ''}.`,
  ].filter(Boolean)
  const changed = notes.length ? `\n\nWhat I couldn’t build exactly as written:\n${notes.map((x) => `- ${x}`).join('\n')}` : ''
  return `${parts.join(' ')}${changed}\n\nTell me anything you’d change.`
}
