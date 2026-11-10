import { describe, expect, it } from 'vitest'
import { blankQuestion, seedActivity } from '../data/seed'
import { applyAndRecord, applyChange, applySuggestions, contextWithProbe } from '../suggestions'
import { tidyOnBuild } from '../ai/tidy'
import { allFindings } from '../quality/evaluate'
import { coverageKey } from '../ai/wording'
import { MAX_CONTEXT_LENGTH, type Activity, type SuggestedChange } from '../types'

const study = (): Activity => {
  const a: Activity = {
    ...seedActivity(),
    handling: 'review',
    learningObjectives: [
      { id: 'o1', text: 'Identify why subscribers cancelled their meal kit.' },
      { id: 'o2', text: 'Identify what might bring cancelled subscribers back.' },
    ],
    questions: [
      { ...blankQuestion('open-end'), id: 'a', text: 'Tell me about your last delivery.', aiContext: 'Understand how the last delivery went.', objectiveId: 'o1' },
      { ...blankQuestion('open-end'), id: 'b', text: 'What made you cancel and what would bring you back?', aiContext: 'Understand why they left.', objectiveId: 'o1', followUps: 2 },
      { ...blankQuestion('open-end'), id: 'c', text: 'Where did you shop last? Who did you go with?', aiContext: 'Understand where they shop.', objectiveId: 'o2' },
    ],
    suggestedChanges: undefined,
  }
  return { ...a, coverageReview: { key: coverageKey(a), gaps: [] } }
}
const change = (c: Partial<SuggestedChange>): SuggestedChange => ({ id: c.key ?? 'x', key: '', label: 'Question 2', original: '', improved: '', reason: 'Asks one thing at a time.', size: 'major', ...c })
const split = change({ key: 'split:b', original: 'What made you cancel and what would bring you back?', improved: 'What made you cancel?\nWhat would bring you back?' })
const focus = change({ key: 'q:c:focus', original: 'Where did you shop last? Who did you go with?', improved: 'Where did you shop last?', probe: 'Who did you go with?' })

describe('a split suggestion', () => {
  it('keeps the question with the first part and adds the second right after it, with the same settings', () => {
    const { activity, applied } = applyChange(study(), split)
    expect(applied).toBe(true)
    expect(activity.questions.map((q) => q.text)).toEqual(['Tell me about your last delivery.', 'What made you cancel?', 'What would bring you back?', 'Where did you shop last? Who did you go with?'])
    const [kept, added] = [activity.questions[1], activity.questions[2]]
    expect(kept.id).toBe('b')
    expect(added.id).not.toBe('b')
    expect(added).toMatchObject({ kind: 'open-end', followUps: 2, objectiveId: 'o1' })
    expect(added.aiContext).toBeTruthy()
  })

  it('asks the second part openly when the question had answer options written for the first', () => {
    const a = { ...study(), questions: [{ ...blankQuestion('select-one'), id: 'q', text: 'Have the interruptions stopped, or do you prefer the old way?', options: ['Yes', 'No'] }] }
    const { activity } = applyChange(a, change({ key: 'split:q', original: a.questions[0].text, improved: 'Have the interruptions stopped?\nHow do you feel about the old way compared with now?' }))
    expect(activity.questions[0]).toMatchObject({ kind: 'select-one', options: ['Yes', 'No'] })
    expect(activity.questions[1]).toMatchObject({ kind: 'open-end', options: [], text: 'How do you feel about the old way compared with now?' })
  })

  it('is skipped when the question changed since it was suggested', () => {
    const a = study()
    const edited = { ...a, questions: a.questions.map((q) => (q.id === 'b' ? { ...q, text: 'Why did you cancel?' } : q)) }
    expect(applyChange(edited, split).applied).toBe(false)
  })
})

describe('a focus suggestion', () => {
  it('keeps the main question and adds the rest to the Context for AI', () => {
    const { activity, applied } = applyChange(study(), focus)
    expect(applied).toBe(true)
    const q = activity.questions.find((x) => x.id === 'c')!
    expect(q.text).toBe('Where did you shop last?')
    expect(q.aiContext).toBe('Understand where they shop. Also explore: Who did you go with?')
  })

  it('is skipped when the Context for AI has no room for it', () => {
    expect(contextWithProbe('x'.repeat(MAX_CONTEXT_LENGTH), 'Who did you go with?')).toBeNull()
  })
})

describe('applying the suggestions', () => {
  it('applies the split first and records neither split nor focus', () => {
    const a = { ...study(), suggestedChanges: [focus, split] }
    expect(applySuggestions(a).activity.questions).toHaveLength(4)
    const recorded = applyAndRecord(a)
    expect(recorded.questions).toHaveLength(4)
    expect(Object.keys(recorded.improvements ?? {}).filter((k) => k.startsWith('split:') || k.endsWith(':focus') || k.startsWith('q:b:') || k.startsWith('q:c:'))).toEqual([])
  })
})

describe('tidyOnBuild', () => {
  it('splits "X and what Y?" and keeps several questions as one with probes, so nothing is dropped and no note is left', () => {
    const tidied = tidyOnBuild(study())
    expect(tidied.questions.map((q) => q.text)).toEqual(['Tell me about your last delivery.', 'What made you cancel?', 'What would bring you back?', 'Where did you shop last?'])
    expect(tidied.questions[3].aiContext).toContain('Also explore: Who did you go with?')
    expect(allFindings(tidied).filter((f) => f.rule === 'QLT-L1')).toEqual([])
  })
})
