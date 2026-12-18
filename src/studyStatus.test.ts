import { describe, expect, it } from 'vitest'
import { activityReducer } from './state/activityReducer'
import { seedActivityFor } from './data/seed'
import { canPublish, canSetComplete, canSetDraft, draftReasons, draftVersion, publishBlocked, publishRecord, studyStatus } from './studyStatus'
import type { Activity } from './types'

const filled = (): Activity => {
  const a = seedActivityFor('ai-interview')
  // Only filled questions with filled choices, so the sample can be published.
  return { ...a, name: 'Checkout study', goal: 'Learn why people leave at checkout', questions: a.questions.filter((q) => q.text.trim() && q.options.every((o) => o.trim())), published: undefined, completedAt: undefined }
}
const publish = (a: Activity): Activity => ({ ...a, published: publishRecord(a, '2026-12-14T00:00:00Z') })

describe('what keeps a study from being published', () => {
  it('is nothing when every requirement is met', () => {
    expect(draftReasons(filled())).toEqual([])
  })
  it('is an empty goal, question or choice', () => {
    const a = filled()
    expect(draftReasons({ ...a, goal: ' ' })).toContain('Add a research goal')
    const n = a.questions.length + 1
    expect(draftReasons({ ...a, questions: [...a.questions, { ...a.questions[0], id: 'x', text: '' }] })).toContain(`Fill in or remove question ${n}`)
    const base = { ...a.questions[0], id: 'c', kind: 'select-one' as const, text: 'Pick one' }
    expect(draftReasons({ ...a, questions: [...a.questions, { ...base, options: ['Yes', ''] }] })).toContain(`Fill in or remove option 2 from question ${n}`)
    expect(draftReasons({ ...a, questions: [...a.questions, { ...base, options: ['Yes'] }] })).toContain(`Add at least 2 options to question ${n}`)
  })
  it('names each question missing its Guidance for AI moderator, where the question shows it', () => {
    const a = filled()
    const open = a.questions.findIndex((q) => q.kind === 'open-end')
    const questions = a.questions.map((q, i) => (i === open ? { ...q, aiContext: ' ' } : q))
    expect(draftReasons({ ...a, questions })).toContain(`Add guidance for the AI moderator to question ${open + 1}`)
  })
  it('is a study shorter than 5 minutes or with no question', () => {
    const a = filled()
    expect(draftReasons({ ...a, questions: [] })).toContain('Add a question')
    expect(draftReasons({ ...a, welcome: 'Thanks for joining!' })).toContain('Add the “Before you start” instructions to the welcome')
    expect(draftReasons({ ...a, questions: [{ ...a.questions[0], kind: 'select-one', options: ['A', 'B'], followUps: 0 }] })).toContain('Make the study at least 5 minutes long')
  })
})

describe('studyStatus', () => {
  it('is a Draft until published, even when it could be published', () => {
    expect(studyStatus(filled())).toBe('draft')
    expect(canPublish(filled())).toBe(true)
  })
  it('cannot be published while something is missing', () => {
    expect(canPublish({ ...filled(), goal: '' })).toBe(false)
  })
  it('is Published once published, as version 1', () => {
    const a = publish(filled())
    expect(studyStatus(a)).toBe('published')
    expect(a.published?.version).toBe(1)
    expect(draftVersion(a)).toBeNull()
    expect(canPublish(a)).toBe(false)
  })
  it('is Completed once set, whatever else', () => {
    expect(studyStatus({ ...publish({ ...filled(), goal: '' }), completedAt: '2026-12-04T00:00:00Z' })).toBe('complete')
    expect(studyStatus({ ...filled(), completedAt: '2026-12-04T00:00:00Z' })).toBe('complete')
  })
})

describe('a published study that is edited', () => {
  it('becomes a Draft, version 2, that can be published', () => {
    const a = { ...publish(filled()), welcome: `A new welcome.\n\n${filled().welcome}` }
    expect(studyStatus(a)).toBe('draft')
    expect(draftVersion(a)).toBe(2)
    expect(canPublish(a)).toBe(true)
  })
  it('publishes the draft as version 2, and has no draft version until the next edit', () => {
    const v2 = publish({ ...publish(filled()), welcome: 'A new welcome' })
    expect(v2.published?.version).toBe(2)
    expect(draftVersion(v2)).toBeNull()
    expect(draftVersion({ ...v2, goodbye: 'Bye' })).toBe(3)
  })
  it('has no draft version once the edit is undone', () => {
    const a = publish(filled())
    expect(draftVersion({ ...a, welcome: a.welcome })).toBeNull()
    expect(studyStatus({ ...a, welcome: a.welcome })).toBe('published')
  })
  it('cannot publish a draft version that breaks a requirement', () => {
    expect(canPublish({ ...publish(filled()), goal: '' })).toBe(false)
  })
  it('has no draft version once completed', () => {
    expect(draftVersion({ ...publish(filled()), welcome: 'x', completedAt: '2026-12-14T00:00:00Z' })).toBeNull()
  })
})

describe('setting a study as completed', () => {
  it('is offered once at least one respondent finished it', () => {
    expect(canSetComplete('published', 0)).toBe(false)
    expect(canSetComplete('published', 1)).toBe(true)
    expect(canSetComplete('draft', 3)).toBe(true)
  })
  it('is not offered again for a Completed study', () => {
    expect(canSetComplete('complete', 5)).toBe(false)
  })
})

describe('setting a Complete study as Draft', () => {
  it('is offered only for a Complete study', () => {
    expect(canSetDraft('complete')).toBe(true)
    expect(canSetDraft('published')).toBe(false)
    expect(canSetDraft('draft')).toBe(false)
  })
  it('makes it a Draft that can be published again', () => {
    const back = { ...publish(filled()), completedAt: undefined, published: undefined }
    expect(studyStatus(back)).toBe('draft')
    expect(canPublish(back)).toBe(true)
  })
})

describe('editing a Complete study (Tamy, 2026-12-15)', () => {
  const complete = (): Activity => ({ ...publish(filled()), completedAt: '2026-12-15T00:00:00Z' })
  it('moves it back to a Draft, unpublished, as Set as Draft does', () => {
    const { activity } = activityReducer({ activity: complete(), past: [] }, { type: 'UPDATE_META', updates: { goal: 'Learn why people leave at payment' } })
    expect(studyStatus(activity)).toBe('draft')
    expect(activity.completedAt).toBeUndefined()
    expect(activity.published).toBeUndefined()
  })
  it('does not count notes and reviews the app writes', () => {
    const { activity } = activityReducer({ activity: complete(), past: [] }, { type: 'UPDATE_META', updates: { chatReview: undefined, coverageFailedKey: 'x' } })
    expect(studyStatus(activity)).toBe('complete')
  })
})

describe('why Publish can’t publish (the error notification, Tamy 2026-12-18)', () => {
  it('is nothing when the study can be published', () => {
    expect(publishBlocked(filled())).toBeNull()
  })
  it('lists what is missing', () => {
    expect(publishBlocked({ ...filled(), goal: '' })).toMatchObject({ title: 'We couldn’t publish your study', reasons: ['Add a research goal'] })
  })
  it('says a published study has nothing new, and a complete one must go back to Draft', () => {
    const p = publish(filled())
    expect(publishBlocked(p)?.title).toBe('Nothing new to publish')
    expect(publishBlocked({ ...p, completedAt: '2026-12-15T00:00:00Z' })?.title).toBe('This study is complete, so it can’t be published')
  })
})
