import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// Design-system rule (Tamy, 2026-12-09): a Cancel button is always `ghost`, never outline,
// subtle or primary. Every <Button> whose text is Cancel must say variant="ghost".
const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((n) => {
    const p = join(dir, n)
    return statSync(p).isDirectory() ? files(p) : p.endsWith('.tsx') && !p.includes('.test.') ? [p] : []
  })

describe('Cancel buttons', () => {
  const found = files(join(__dirname, '..')).flatMap((f) =>
    [...readFileSync(f, 'utf8').matchAll(/<Button\b((?:[^>{]|\{[^}]*\})*)>\s*Cancel\s*<\/Button>/g)].map((m) => ({ f, attrs: m[1] })),
  )

  it('finds the Cancel buttons', () => {
    expect(found.length).toBeGreaterThanOrEqual(7)
  })

  it.each(found.map((b) => [b.f.split('/src/')[1], b.attrs]))('%s: Cancel is a ghost button', (_file, attrs) => {
    expect(attrs).toMatch(/variant="ghost"/)
  })
})
