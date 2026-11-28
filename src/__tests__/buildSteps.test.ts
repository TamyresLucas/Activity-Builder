import { describe, expect, it } from 'vitest'
import { buildSteps, currentStep } from '../intake/buildSteps'

describe('the building screen’s steps follow what was decided in the chat (Tamy, 2026-11-17)', () => {
  const labels = (p: Parameters<typeof buildSteps>[0]) => buildSteps(p).map((s) => s.label)
  it('drafts questions when the researcher brought none', () => {
    expect(labels({ kind: 'draft' })).toEqual(['Writing your questions', 'Adding follow-up guidance for each question', 'Writing your welcome and closing messages', 'Working out the final details'])
  })
  it('names what Build with improvements removes and adds, only when it does', () => {
    expect(labels({ kind: 'improve', added: 1, removed: 2 })).toEqual([
      'Removing 2 questions that aren’t about your topics',
      'Adding a question for the topics none of yours covered',
      'Improving the wording of your questions',
      'Writing your welcome and closing messages',
      'Working out the final details',
    ])
    expect(labels({ kind: 'improve', added: 0, removed: 0 })[0]).toBe('Improving the wording of your questions')
  })
  it('names each improvement by question number when they are known (Tamy, 2026-11-25)', () => {
    expect(labels({ kind: 'improve', added: 3, removed: 1, replaced: [3, 1, 2], dropped: [5], forTopics: 2, forLength: 1 })).toEqual([
      'Replacing questions 1, 2 and 3 with new ones',
      'Removing question 5, which isn’t about your topics',
      'Adding 2 questions for the topics none of yours covered',
      'Adding a question so the interview runs at least 10 minutes',
      'Improving the wording of your questions',
      'Writing your welcome and closing messages',
      'Working out the final details',
    ])
    expect(labels({ kind: 'improve', added: 0, removed: 0, replaced: [2], dropped: [], forTopics: 0, forLength: 0 })[0]).toBe('Replacing question 2 with a new one')
  })
  it('keeps the questions as written, and reads a file', () => {
    expect(labels({ kind: 'as-written' })[0]).toBe('Setting up your questions as you wrote them')
    expect(labels({ kind: 'file' })).toEqual(['Reading your file', 'Finding its questions, goal and audience', 'Working out the final details'])
  })
  it('marks every step before the reported stage as done', () => {
    const steps = buildSteps({ kind: 'improve', added: 1, removed: 1 })
    expect(currentStep(steps, null)).toBe(0)
    expect(currentStep(steps, 'questions')).toBe(2)
    expect(currentStep(steps, 'open')).toBe(4)
    expect(currentStep(buildSteps({ kind: 'improve', added: 0, removed: 0 }), 'remove')).toBe(0)
  })
})

describe('the length cut has its own step (Tamy, 2026-11-28)', () => {
  it('says which questions go and the length they fit', () => {
    const steps = buildSteps({ kind: 'improve', added: 0, removed: 3, dropped: [], cut: { numbers: [4, 9, 11], minutes: 5 } }).map((s) => s.label)
    expect(steps).toContain('Removing questions 4, 9 and 11 so the interview fits 5 minutes')
  })
})
