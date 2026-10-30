import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { PROMPTS } from '../ai/promptRegistry'
import { PROMPT_FLOWS } from '../ai/promptFlows'

const fingerprint = (template: string) => createHash('sha1').update(template).digest('hex').slice(0, 10)
const PATTERNS = ['routing', 'prompt-chaining', 'parallelization', 'evaluator-optimizer', 'tool-loop', 'guardrail', 'human-in-the-loop', 'fallback-chain']

describe('every prompt has a flow in the Claude doc', () => {
  it('has one entry for each prompt in the registry, and none for a prompt that is gone', () => {
    expect(PROMPT_FLOWS.map((f) => f.slug).sort()).toEqual(PROMPTS.map((p) => p.slug).sort())
  })

  it('names the patterns it follows, from the shared vocabulary', () => {
    for (const f of PROMPT_FLOWS) {
      expect(f.patterns.length, f.slug).toBeGreaterThan(0)
      for (const p of f.patterns) expect(PATTERNS, `${f.slug}: ${p}`).toContain(p)
    }
  })

  it('names the file that sends the prompt, and that file still does', () => {
    for (const f of PROMPT_FLOWS) {
      const source = readFileSync(f.calledFrom, 'utf8')
      expect(source.includes(`'${f.slug}'`), `${f.calledFrom} no longer sends ${f.slug}: update the flow in the Claude doc and calledFrom`).toBe(true)
    }
  })

  it('was reviewed for the template the code holds now', () => {
    for (const p of PROMPTS) {
      const flow = PROMPT_FLOWS.find((f) => f.slug === p.slug)
      expect(flow?.template, `${p.slug}: the template changed. Update its Flow table (and the diagram, if a step or decision changed) in the Claude doc, then set template to '${fingerprint(p.template)}' in src/ai/promptFlows.ts`).toBe(fingerprint(p.template))
    }
  })
})
