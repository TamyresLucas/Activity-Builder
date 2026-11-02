import { describe, expect, it } from 'vitest'
import { evaluate } from '../quality/evaluate'
import { RESEARCH_TYPES } from '../researchTypes'
import { blankQuestion, seedActivity } from '../data/seed'
import { contextFor } from '../intake/templates'

/** A blank study filled from its type's template (the fallback when no model answers, and what the AI adapts) must raise no wording note: the text is already well written. */
describe('the research methods’ template questions', () => {
  for (const t of RESEARCH_TYPES.filter((r) => r.template?.length)) {
    it(`${t.label}: no finding on any question`, () => {
      const base = seedActivity()
      const questions = t.template!.map(({ text, kind, options, scale }, i) => ({ ...blankQuestion(kind), id: `q${i}`, text, kind, ...(options ? { options } : {}), ...(scale ? { rating: { max: 5, ...scale } } : {}), aiContext: contextFor(text, kind, base.goal) }))
      const report = evaluate({ ...base, researchType: t.id, questions })
      expect(report.findings.filter((f) => f.target.startsWith('q')).map((f) => `${f.rule} ${f.target} ${f.summary}`)).toEqual([])
    })
  }
})
