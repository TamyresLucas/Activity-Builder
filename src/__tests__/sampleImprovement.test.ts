import { describe, expect, it } from 'vitest'
import { IMPROVED_Q8, seedActivities } from '../data/seed'
import { restore } from '../state/useActivity'
import { improvedFor } from '../improvements'

describe('the Decision Drivers sample shows an improvement Auto made', () => {
  const drivers = () => seedActivities().find((a) => a.id === 'ai-interview')!

  it('question 8 is the improved text, with its original and the reason behind the Inferred tag', () => {
    const a = drivers()
    const q = a.questions.find((x) => x.id === 'q7')!
    expect(q.text).toBe(IMPROVED_Q8.improved)
    expect(improvedFor(a.improvements ?? {}, 'q:q7:text', q.text)?.original).toBe('Has there been a point where you considered switching to a competitor?')
    expect(IMPROVED_Q8.reason.length).toBeLessThan(60)
  })

  it('a copy saved before it gets the improvement, while the question is still the original', () => {
    const old = drivers()
    const saved = { ...old, improvements: undefined, questions: old.questions.map((x) => (x.id === 'q7' ? { ...x, text: IMPROVED_Q8.original } : x)) }
    const restored = restore(saved)
    expect(restored.questions.find((x) => x.id === 'q7')!.text).toBe(IMPROVED_Q8.improved)
    expect(restored.improvements?.['q:q7:text']?.original).toBe(IMPROVED_Q8.original)
  })

  it('a question the researcher already rewrote is left alone', () => {
    const old = drivers()
    const saved = { ...old, improvements: undefined, questions: old.questions.map((x) => (x.id === 'q7' ? { ...x, text: 'Their own wording of this question here.' } : x)) }
    expect(restore(saved).improvements).toBeUndefined()
  })
})
