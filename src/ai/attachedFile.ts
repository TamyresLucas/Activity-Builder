import type { Content } from '@google/genai'

/** A file the researcher attached, as the prompts see it: its name and the text read from it. */
export interface AttachedFile {
  name: string
  type: string
  text: string
}

/** The longest text kept per file with the study, and the most sent to the prompts per call (as research-type-ranking). */
export const ATTACHED_FILE_MAX = 20000

/** The name of the attachment a pasted block becomes in the New study chat (`pasteAsFile`). */
export const PASTED_NAME = 'Pasted text'

/** What a file card shows: pasted text has no name of its own, so its card shows how the text begins, to tell several apart (Tamy, 2026-12-04). */
export const fileCardLabel = (file: { name: string; text?: string }, max = 80) => {
  const start = file.name === PASTED_NAME ? (file.text ?? '').replace(/\s+/g, ' ').trim() : ''
  if (!start) return file.name
  return start.length > max ? `${start.slice(0, max).trimEnd()}…` : start
}

/** How the prompts are told about an attachment: pasted text is not a file, so the AI says "what you pasted", not "the file" (Tamy, 2026-11-18). */
export const attachedLabel = (name: string) => (name === PASTED_NAME ? 'Text the researcher pasted (not a file)' : `Attached file "${name}"`)

/** The section the prompts know an attached file by (intake-agent, intake-conversation, chat-assistant). */
export const attachedFileSection = (file: Pick<AttachedFile, 'name' | 'text'>, max = ATTACHED_FILE_MAX) => `${attachedLabel(file.name)}:\n${file.text.slice(0, max)}`

/**
 * One section per attached file, within one budget for all of them (a second upload is added alongside the first, both named). A file that does not fit in what is left is cut there;
 * with no budget left the files that follow are left out.
 */
export function attachedFileSections(files: Pick<AttachedFile, 'name' | 'text'>[] | undefined, max = ATTACHED_FILE_MAX): string[] {
  const out: string[] = []
  let left = max
  for (const f of files ?? []) {
    if (left <= 0) break
    if (!f.text.trim()) continue
    out.push(attachedFileSection(f, left))
    left -= f.text.length
  }
  return out
}

/** The files with this one added alongside them: a file with the same name is replaced, and its text is kept up to the limit. A file with no readable text is not kept. */
export function withFile(files: AttachedFile[] | undefined, file: { name: string; type: string; text?: string } | null | undefined): AttachedFile[] {
  const rest = files ?? []
  if (!file?.text?.trim()) return rest
  return [...rest.filter((f) => f.name !== file.name), { name: file.name, type: file.type, text: file.text.slice(0, ATTACHED_FILE_MAX) }]
}

/** The history with the attached files put before its first user message: a copy, so the files are never stored in the history and repeated on every turn. */
export function withAttachedFiles(history: Content[], files: Pick<AttachedFile, 'name' | 'text'>[] | undefined, max = ATTACHED_FILE_MAX): Content[] {
  const sections = attachedFileSections(files, max)
  if (!sections.length) return history
  const at = history.findIndex((c) => c.role === 'user')
  if (at < 0) return history
  return history.map((c, i) => (i === at ? { ...c, parts: [{ text: `${sections.join('\n\n')}\n\n` }, ...(c.parts ?? [])] } : c))
}
