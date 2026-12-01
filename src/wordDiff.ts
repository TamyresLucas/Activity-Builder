/** One run of a diff: words kept, removed (in the current text only) or added (in the new text only). */
export interface DiffPart {
  kind: 'same' | 'del' | 'ins'
  /** The run's text, with the spaces inside it (a line break is kept as its own run). */
  text: string
  /** A space goes before the run (outside its marking). */
  space: boolean
}

interface Token {
  text: string
  space: boolean
}

/** Words, numbers and single punctuation marks, each with whether a space comes before it, so "18 to 25" and "18–24" share the 18 (Tamy, 2026-12-01). */
const tokens = (t: string): Token[] => [...t.matchAll(/\n+|\d+|[\p{L}\p{M}'’]+|[^\s\d\p{L}]/gu)].map((m) => ({ text: m[0], space: m.index > 0 && / /.test(t[m.index - 1]) }))

/**
 * What changes from `before` to `after` (Tamy, 2026-12-01: a rewording reads "~~If you answered yes~~ **Thinking about your answer** to the last question"): a longest common
 * subsequence of words, numbers and punctuation, so what stays shows once and only the changes are marked. Removed runs come before added ones at each change.
 */
export function wordDiff(before: string, after: string): DiffPart[] {
  const a = tokens(before)
  const b = tokens(after)
  const n = a.length
  const m = b.length
  const lcs = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0))
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) lcs[i][j] = a[i].text === b[j].text ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1])
  const out: { kind: DiffPart['kind']; tokens: Token[] }[] = []
  const push = (kind: DiffPart['kind'], token: Token) => {
    const last = out[out.length - 1]
    if (last && last.kind === kind) last.tokens.push(token)
    else out.push({ kind, tokens: [token] })
  }
  let i = 0
  let j = 0
  while (i < n && j < m) {
    // A kept word takes the new text's spacing.
    if (a[i].text === b[j].text) push('same', b[j++]), i++
    else if (lcs[i + 1][j] >= lcs[i][j + 1]) push('del', a[i++])
    else push('ins', b[j++])
  }
  while (i < n) push('del', a[i++])
  while (j < m) push('ins', b[j++])
  for (let k = 0; k + 1 < out.length; k++)
    if (out[k].kind === 'ins' && out[k + 1].kind === 'del') [out[k], out[k + 1]] = [out[k + 1], out[k]]
  const punct = (p: { tokens: Token[] }) => p.tokens.every((x) => /^[^\s\d\p{L}]$/u.test(x.text))
  return out.map((p, k) => ({
    kind: p.kind,
    // A replacement reads "~~old~~ new": a space between them, unless both are punctuation ("joining~~!~~.").
    space: k > 0 && (p.tokens[0].space || (p.kind === 'ins' && out[k - 1].kind === 'del' && !(punct(p) && punct(out[k - 1])))),
    text: p.tokens.map((t, x) => (x > 0 && t.space ? ` ${t.text}` : t.text)).join(''),
  }))
}

/** One row of a proposed list of answer options: kept, changed (shown as a diff in its own row), removed, or added. */
export type ListRow = { kind: 'same'; index: number } | { kind: 'change'; index: number; to: string } | { kind: 'del'; index: number } | { kind: 'ins'; text: string }

/**
 * A proposed list of answer options against the current one, row by row (Tamy, 2026-12-01: "when the recommendation is to remove, display the text of the option as well as crossed", then
 * "these should be displayed in the same choice card"): options kept, options replaced (each removed option paired, in order, with an added one at the same place, shown in one row),
 * and the rest removed or added where they fall.
 */
export function listRows(before: string[], after: string[]): ListRow[] {
  const n = before.length
  const m = after.length
  const lcs = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0))
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) lcs[i][j] = before[i] === after[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1])
  const rows: ListRow[] = []
  let dels: number[] = []
  let inss: string[] = []
  const flush = () => {
    const pairs = Math.min(dels.length, inss.length)
    for (let k = 0; k < pairs; k++) rows.push({ kind: 'change', index: dels[k], to: inss[k] })
    for (const index of dels.slice(pairs)) rows.push({ kind: 'del', index })
    for (const text of inss.slice(pairs)) rows.push({ kind: 'ins', text })
    dels = []
    inss = []
  }
  let i = 0
  let j = 0
  while (i < n || j < m) {
    if (i < n && j < m && before[i] === after[j]) {
      flush()
      rows.push({ kind: 'same', index: i++ })
      j++
    } else if (j >= m || (i < n && lcs[i + 1][j] >= lcs[i][j + 1])) dels.push(i++)
    else inss.push(after[j++])
  }
  flush()
  return rows
}
