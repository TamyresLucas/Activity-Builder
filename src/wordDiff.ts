/** One run of a word diff: words kept, removed (in the current text only) or added (in the new text only). */
export interface DiffPart {
  kind: 'same' | 'del' | 'ins'
  /** The run's words, as they read (a line break is kept as its own run of "\n"). */
  text: string
}

const tokens = (t: string) => t.match(/\n+|[^\s]+/g) ?? []

/**
 * The words that change from `before` to `after` (Tamy, 2026-12-01: a rewording reads "~~If you answered yes~~ **Thinking about your answer** to the last question"): a longest common
 * subsequence of words, so unchanged words show once and only the changed ones are marked. Removed runs come before added ones at each change.
 */
export function wordDiff(before: string, after: string): DiffPart[] {
  const a = tokens(before)
  const b = tokens(after)
  const n = a.length
  const m = b.length
  // lcs[i][j]: the longest common run of a[i..] and b[j..].
  const lcs = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0))
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) lcs[i][j] = a[i] === b[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1])
  const out: { kind: DiffPart['kind']; words: string[] }[] = []
  const push = (kind: DiffPart['kind'], word: string) => {
    const last = out[out.length - 1]
    if (last && last.kind === kind) last.words.push(word)
    else out.push({ kind, words: [word] })
  }
  let i = 0
  let j = 0
  while (i < n && j < m) {
    if (a[i] === b[j]) push('same', a[i++]), j++
    else if (lcs[i + 1][j] >= lcs[i][j + 1]) push('del', a[i++])
    else push('ins', b[j++])
  }
  while (i < n) push('del', a[i++])
  while (j < m) push('ins', b[j++])
  // Deletions before insertions at each change, so the old words read first.
  for (let k = 0; k + 1 < out.length; k++)
    if (out[k].kind === 'ins' && out[k + 1].kind === 'del') [out[k], out[k + 1]] = [out[k + 1], out[k]]
  return out.map((p) => ({ kind: p.kind, text: join(p.words) }))
}

/** Words joined by spaces, with no space around a line break. */
const join = (words: string[]) => words.reduce((s, w, k) => (k === 0 ? w : w.startsWith('\n') || s.endsWith('\n') ? s + w : `${s} ${w}`), '')

/**
 * Which items of `before` a new list drops and which items it adds (by exact text, in order): the answer options a review step proposes, shown on the question's card (Tamy, 2026-12-01:
 * "when the recommendation is to remove, display the text of the option as well as crossed").
 */
export function listDiff(before: string[], after: string[]): { removed: number[]; added: string[] } {
  const n = before.length
  const m = after.length
  const lcs = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0))
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) lcs[i][j] = before[i] === after[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1])
  const removed: number[] = []
  const added: string[] = []
  let i = 0
  let j = 0
  while (i < n && j < m) {
    if (before[i] === after[j]) i++, j++
    else if (lcs[i + 1][j] >= lcs[i][j + 1]) removed.push(i++)
    else added.push(after[j++])
  }
  while (i < n) removed.push(i++)
  while (j < m) added.push(after[j++])
  return { removed, added }
}
