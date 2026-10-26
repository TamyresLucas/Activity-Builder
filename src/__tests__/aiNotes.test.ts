import { describe, expect, it } from 'vitest'
import { blankQuestion, seedActivity } from '../data/seed'
import { aiNotesOn, isAiNote } from '../quality/aiNotes'
import { allFindings } from '../quality/evaluate'
import type { Activity, Question } from '../types'

const study = (q: Partial<Question>): Activity => ({
  ...seedActivity(),
  learningObjectives: [{ id: 'o1', text: 'Understand what stood out to them.' }],
  questions: [{ ...blankQuestion('open-end'), id: 'a', text: 'Tell me about your last order from the service.', aiContext: 'Listen for what stood out and why; probe for an example if it stays general.', followUps: 2, objectiveId: 'o1', ...q }],
})
const on = (a: Activity) => aiNotesOn(allFindings(a).filter((f) => f.target === 'a'))

describe('AI notes on a card', () => {
  it('counts only the notes the AI wrote: each wording, scope and Context for AI note is one', () => {
    expect(on(study({}))).toHaveLength(0)
    expect(on(study({ qualityNote: 'Ask it in plainer words.' }))).toHaveLength(1)
    const three = on(study({ qualityNote: 'Ask it in plainer words.', scopeNote: 'Reword or remove it: it is off topic.', contextNote: 'Name what to listen for.' }))
    expect(three.map((f) => f.rule).sort()).toEqual(['QLT-5', 'QLT-AI', 'QLT-CTX'])
  })

  it('does not count the built-in checks, so one AI note beside a built-in one is not "more than one"', () => {
    // A yes/no question that is probed is the built-in check QLT-7.
    const a = study({ text: 'Did you enjoy your last order from the service?', qualityNote: 'Ask it in plainer words.' })
    const found = allFindings(a).filter((f) => f.target === 'a')
    expect(found.length).toBeGreaterThan(1)
    expect(aiNotesOn(found)).toHaveLength(1)
    expect(isAiNote(found.find((f) => f.rule === 'QLT-7')!)).toBe(false)
  })

  it('counts the notes on the words of the text too, and the objectives and the same-topic notes', () => {
    const inline = on(study({ qualityNote: 'Replace the vague words.', qualityQuote: 'your last order', qualityReplacement: 'the last box you received', contextNote: 'Name what to listen for.' }))
    expect(inline).toHaveLength(2)
    expect(on(study({ topicOverlap: { id: 'b', key: 'k', note: 'both cover the order' } })).length).toBe(0)
  })
})
