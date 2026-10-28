import { describe, expect, it } from 'vitest'
import { seedActivity } from '../data/seed'
import { evaluate } from '../quality/evaluate'
import { MIN_OBJECTIVES } from '../types'
import { applyAnswer, emptyDraft } from '../intake/system'

describe('a study has at least two learning objectives', () => {
  const one = { ...seedActivity(), learningObjectives: [{ id: 'o1', text: 'Understand why subscribers cancel.' }] }

  it('one objective gets a note asking for another; two do not', () => {
    expect(MIN_OBJECTIVES).toBe(2)
    const f = evaluate(one).findings.find((x) => x.rule === 'QLT-OBJ')
    expect(f?.headline).toContain('at least one more')
    const two = { ...one, learningObjectives: [...one.learningObjectives, { id: 'o2', text: 'Identify what would bring them back.' }] }
    expect(evaluate(two).findings.some((x) => x.rule === 'QLT-OBJ')).toBe(false)
  })

  it('none gets the note too, saying at least two', () => {
    const none = { ...one, learningObjectives: [] }
    expect(evaluate(none).findings.find((x) => x.rule === 'QLT-OBJ')?.headline).toContain('at least two')
  })

  it('the setup chat does not accept a single objective', () => {
    const ask = { kind: 'objectives' } as never
    const draft = emptyDraft()
    expect(applyAnswer(draft, ask, 'Understand why subscribers cancel.')).toBeNull()
    expect(applyAnswer(draft, ask, 'Understand why subscribers cancel.\nIdentify what would bring them back.')?.objectives).toHaveLength(2)
  })
})
