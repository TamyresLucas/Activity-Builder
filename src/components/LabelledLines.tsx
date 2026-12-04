import type { ReactNode } from 'react'
import type { InlineEditMark } from '@discuss-ds/ui'

/**
 * A text written as labelled lines ("Decision: …", "Listen for: …", as the background context is) read as a bulleted list with each label in bold (Tamy, 2026-12-04: "have these as
 * bullets, and each topic in bold"). Only the reading view changes: the text is stored and edited as plain lines, so the moderator and the prompts read it as before. A local component
 * (the design system's inline editor shows plain text only), like `LineListEdit`.
 */
export interface LabelledLine {
  /** Where the line starts in the text. */
  start: number
  /** The label before the colon, or none for a line without one. */
  label?: string
  /** Where the body starts in the text, and the body itself. */
  bodyStart: number
  body: string
}

/** A label: a few words before a colon at the start of a line (not a sentence that happens to hold a colon). */
const LABEL = /^([^:\n]{1,32}?):\s*/

/** The text's lines, with their labels. Null unless most lines (and at least two) have a label: free text stays as the researcher wrote it. */
export function labelledLines(text: string): LabelledLine[] | null {
  const lines: LabelledLine[] = []
  let at = 0
  for (const raw of text.split('\n')) {
    const start = at
    at += raw.length + 1
    const lead = raw.length - raw.trimStart().length
    const line = raw.trim()
    if (!line) continue
    const m = LABEL.exec(line)
    // A label is short and has no sentence punctuation in it.
    if (m && m[1].split(/\s+/).length <= 4 && !/[.,;!?]/.test(m[1])) lines.push({ start: start + lead, label: m[1].trim(), bodyStart: start + lead + m[0].length, body: line.slice(m[0].length) })
    else lines.push({ start: start + lead, bodyStart: start + lead, body: line })
  }
  const labelled = lines.filter((l) => l.label).length
  return labelled >= 2 && labelled * 2 > lines.length ? lines : null
}

/** A piece of the text with the marks that fall in it underlined, as the inline editor underlines them. */
function withMarks(text: string, from: number, marks: InlineEditMark[]): ReactNode[] {
  const out: ReactNode[] = []
  let i = 0
  for (const m of [...marks].sort((a, b) => a.start - b.start)) {
    const s = Math.max(m.start - from, i)
    const e = Math.min(m.end - from, text.length)
    if (e <= s) continue
    if (s > i) out.push(text.slice(i, s))
    out.push(
      <span key={m.start} data-mark-reading="" className={`border-b-2 ${m.tone === 'warning' ? 'border-warning-foreground' : 'border-destructive-foreground'}`}>
        {text.slice(s, e)}
      </span>,
    )
    i = e
  }
  if (i < text.length) out.push(text.slice(i))
  return out
}

/** The lines as bullets, each label in bold. */
export function LabelledLinesView({ lines, marks = [] }: { lines: LabelledLine[]; marks?: InlineEditMark[] }) {
  return (
    <ul className="flex flex-col gap-1">
      {lines.map((l) => (
        <li key={l.start} className="flex items-start gap-2 text-body-base text-surface-foreground">
          <span className="w-[18px] shrink-0 text-center" aria-hidden>
            •
          </span>
          <span className="min-w-0 flex-1">
            {l.label && <strong className="font-semibold">{withMarks(`${l.label}:`, l.start, marks)} </strong>}
            {withMarks(l.body, l.bodyStart, marks)}
          </span>
        </li>
      ))}
    </ul>
  )
}
