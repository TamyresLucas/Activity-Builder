import type { Question } from '../types'
import type { Finding } from './types'

/** Only recommendations about the wording go on the words: an error never does (it is a card that blocks launch), and neither does anything that is not about particular words. */
export const isInlineWording = (f: Finding) => !!f.inline && f.severity !== 'blocking' && (f.fix === 'text' || f.fix === 'options' || f.fix === 'goal' || ((f.fix === 'welcome' || f.fix === 'goodbye') && f.part === 'body'))

/** Notes about the question as a whole (one job per question, scope, same topic) that are shown on its text. */
const TEXT_JUDGEMENTS = new Set(['QLT-FOCUS', 'QLT-TOPIC', 'QLT-14', 'QLT-L8', 'QLT-LONG', 'ERR-10'])

export interface InlineMark {
  /** The findings this mark stands for: one, or several that are about overlapping words (the mark shows the first of them that is primary). */
  findings: Finding[]
  mark: { start: number; end: number; tone: 'warning'; message: string; suggestions?: string[] }
}

/**
 * The warning marks for the findings whose words are in `text`, each with its message and, when the finding has a replacement for those words, an Apply. `pick` selects the
 * findings that belong to this text (the question text, or one answer option). Findings about overlapping words give ONE mark: the mark of the primary note (the per-question
 * wording check's, else the first), with its reason and its replacement. The others are covered by it: `findings` lists them all, so none is also listed under the question,
 * and dismissing the mark dismisses all of them.
 */
export function inlineMarks(findings: Finding[], text: string, pick: (f: Finding) => boolean): InlineMark[] {
  const found = findings
    .filter((f) => isInlineWording(f) && pick(f) && text.includes(f.inline!.text))
    .map((f) => {
      const start = text.indexOf(f.inline!.text)
      return { finding: f, start, end: start + f.inline!.text.length, replacement: f.inline!.replacement, primary: !!f.inline!.primary }
    })
    .sort((a, b) => a.start - b.start)
  const clusters: (typeof found)[] = []
  for (const m of found) {
    const last = clusters[clusters.length - 1]
    if (last && m.start < Math.max(...last.map((x) => x.end))) last.push(m)
    else clusters.push([m])
  }
  return clusters.map((group) => {
    const lead = group.find((m) => m.primary) ?? group[0]
    return {
      findings: group.map((m) => m.finding),
      mark: {
        start: lead.start,
        end: lead.end,
        tone: 'warning' as const,
        // The one-job, scope and same-topic notes sitting on the same words add their reason to the lead's, so none is lost when one mark stands for them all. Other overlapping notes are covered by the lead (see above).
        message: [lead.finding, ...group.map((m) => m.finding).filter((f) => f !== lead.finding && TEXT_JUDGEMENTS.has(f.rule))].map((f) => f.inline!.message ?? [f.headline, f.detail].filter(Boolean).join(' ')).join(' '),
        suggestions: lead.replacement !== undefined ? [lead.replacement] : undefined,
      },
    }
  })
}

/** The findings shown on the words of one text edited in place (a message's paragraph, the research goal), so they are not also listed under it. */
export function shownOnText(findings: Finding[], text: string, pick: (f: Finding) => boolean): Set<Finding> {
  const shown = new Set<Finding>()
  for (const { findings: group } of inlineMarks(findings, text, pick)) group.forEach((f) => shown.add(f))
  return shown
}

/** The findings of a question that are shown on its words (the question text and each answer option), so they are not also listed under it. */
export function inlineFindings(findings: Finding[], q: Pick<Question, 'text' | 'options'>): Set<Finding> {
  const shown = new Set<Finding>()
  for (const { findings: group } of inlineMarks(findings, q.text, (f) => f.option === undefined)) group.forEach((f) => shown.add(f))
  q.options.forEach((option, i) => {
    for (const { findings: group } of inlineMarks(findings, option, (f) => f.option === i)) group.forEach((f) => shown.add(f))
  })
  return shown
}

/** `markProps`-style props that add the warning marks to the ones the spellcheck found: a warning mark that overlaps a spelling mark is dropped (the typo comes first). */
export function withInlineMarks<M extends { start: number; end: number }>(
  base: { marks?: M[]; onMarkApply: (mark: { start: number; end: number }, replacement: string) => void; onMarkDismiss: (mark: { start: number; end: number }) => void },
  text: string,
  findings: Finding[],
  pick: (f: Finding) => boolean,
  dismiss: (f: Finding) => void,
  fix?: (findings: Finding[]) => Promise<void> | void,
) {
  const spell = base.marks ?? []
  // A mark on the whole text (the AI's rewrite of all of it) takes the place of the typo marks it covers: its replacement is the corrected text. Any other warning mark yields to a typo.
  const whole = (m: { start: number; end: number }) => m.start === 0 && m.end >= text.length
  const warnings = inlineMarks(findings, text, pick).filter(({ mark }) => whole(mark) || !spell.some((s) => mark.start < s.end && s.start < mark.end))
  if (!warnings.length) return base
  const covered = (s: { start: number; end: number }) => warnings.some((w) => whole(w.mark) && s.start < w.mark.end && w.mark.start < s.end)
  const warningAt = (m: { start: number; end: number }) => warnings.find((w) => w.mark.start === m.start && w.mark.end === m.end)
  // The card on the whole text offers the text with its typos and grammar slips already corrected: a replacement that keeps the writer's words (they are its start) gets the spellcheck's first suggestion for each slip it covers.
  const corrected = (mark: InlineMark['mark']): InlineMark['mark'] => {
    if (!whole(mark)) return mark
    const slips = spell.filter((s) => s.start < mark.end && mark.start < s.end && (s as { suggestions?: string[] }).suggestions?.length).sort((a, b) => b.start - a.start)
    if (!slips.length) return mark
    const fix = (t: string) => slips.reduce((acc, s) => acc.slice(0, s.start) + (s as unknown as { suggestions: string[] }).suggestions[0] + acc.slice(s.end), t)
    const fixed = fix(text)
    const [replacement] = mark.suggestions ?? []
    if (replacement === undefined) return fixed === text ? mark : { ...mark, suggestions: [fixed] }
    const kept = text.trimEnd()
    return text === text.trimStart() && replacement.startsWith(kept) ? { ...mark, suggestions: [fix(kept) + replacement.slice(kept.length), ...(mark.suggestions ?? []).slice(1)] } : mark
  }
  return {
    marks: [...spell.filter((s) => !covered(s)), ...warnings.map((w) => corrected(w.mark))] as (M | (typeof warnings)[number]['mark'])[],
    // A warning mark applies its replacement for just those words; the note goes with the old text (see the reducer). Anything else is the spellcheck's.
    onMarkApply: (mark: { start: number; end: number }, replacement: string) => {
      const w = warningAt(mark)
      const fixing = w?.findings.filter((f) => f.inline?.fixOnApply) ?? []
      if (fix && fixing.length) void fix(fixing)
      else base.onMarkApply(mark, replacement)
    },
    // Dismissing a mark dismisses every note on it.
    onMarkDismiss: (mark: { start: number; end: number }) => {
      const w = warningAt(mark)
      if (w) w.findings.forEach((f) => dismiss(f))
      else base.onMarkDismiss(mark)
    },
  }
}
