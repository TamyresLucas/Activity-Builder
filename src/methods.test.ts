import { describe, expect, it } from 'vitest'
import { blankQuestion, seedActivityFor } from './data/seed'
import { METHODS, afterTaskQuestions, estimateMinutes, hasFollowUps, isKindAvailable, questionError } from './methods'
import { toRespondentActivity } from './respondentLink'

describe('data collection modes', () => {
  it('offers different question types per method', () => {
    expect(isKindAvailable('ai-interview', 'screen-recording')).toBe(true)
    expect(isKindAvailable('ai-interview', 'upload-photo')).toBe(false)
    expect(isKindAvailable('self-paced', 'upload-photo')).toBe(true)
    expect(isKindAvailable('self-paced', 'screen-recording')).toBe(false)
    expect(isKindAvailable('self-paced', 'upload-video')).toBe(true)
    expect(isKindAvailable('ai-interview', 'upload-photo')).toBe(false)
    expect(METHODS['live-interview'].kinds).toEqual(['open-end'])
  })

  it('shows the answer field only for self-paced', () => {
    expect(METHODS['self-paced'].responseField).toBe(true)
    expect(METHODS['ai-interview'].responseField).toBe(false)
    expect(METHODS['live-interview'].responseField).toBe(false)
  })

  it('applies AI follow-ups only to open-ended types in an AI interview', () => {
    expect(hasFollowUps('ai-interview', 'open-end')).toBe(true)
    expect(hasFollowUps('ai-interview', 'select-one')).toBe(false)
    expect(hasFollowUps('self-paced', 'open-end')).toBe(false)
    expect(hasFollowUps('live-interview', 'open-end')).toBe(false)
  })

  it('adds up each question’s own time in a live interview', () => {
    const questions = [{ ...blankQuestion('open-end'), minutes: 5 }, { ...blankQuestion('open-end'), minutes: 3 }]
    const live = { ...seedActivityFor('live-interview'), questions, welcomeMinutes: 2, goodbyeMinutes: 1 }
    // 5 + 3 for the questions, plus the welcome (2) and goodbye (1) messages.
    expect(estimateMinutes(live)).toBe(11)
  })

  it('counts follow-ups in the estimate only where the AI asks them', () => {
    const q = { ...blankQuestion('open-end'), followUps: 4 }
    const base = seedActivityFor('ai-interview')
    expect(estimateMinutes({ ...base, questions: [q] })).toBeGreaterThan(estimateMinutes({ ...base, method: 'self-paced', questions: [q] }))
  })

  it('estimates the worst case: 45 s per open answer, 25 s per probe, 25 s per closed question, 2 min intro and outro', () => {
    const open = { ...blankQuestion('open-end'), followUps: 3 }
    const closed = blankQuestion('select-one')
    // 45 + 3 * 25 = 120 s, plus 25 s = 145 s (2.4 min), plus 2 min = 4.4, rounded.
    expect(estimateMinutes({ ...seedActivityFor('ai-interview'), questions: [open, closed] })).toBe(4)
    expect(estimateMinutes({ ...seedActivityFor('ai-interview'), questions: [] })).toBe(2)
  })

  it('shows the larger of the probes and 1.5 minutes per open-ended question, only where an AI moderator talks', () => {
    const open = (followUps: number) => ({ ...blankQuestion('open-end'), followUps })
    const interview = seedActivityFor('ai-interview')
    // 13 open questions with no probes: 13 x 45 s = 9.75 min + 2 = 11.75; at 1.5 min each it is 19.5 + 2 = 21.5, the larger.
    expect(estimateMinutes({ ...interview, questions: Array.from({ length: 13 }, () => open(0)) })).toBe(22)
    // With 3 probes each the probes are the larger: 13 x 120 s = 26 min + 2 = 28.
    expect(estimateMinutes({ ...interview, questions: Array.from({ length: 13 }, () => open(3)) })).toBe(28)
    // A closed question counts 25 s next to the open ones.
    expect(estimateMinutes({ ...interview, questions: [...Array.from({ length: 13 }, () => open(0)), blankQuestion('select-one')] })).toBe(22)
    // A self-paced study has no moderator: 13 x 45 s + 2 min.
    expect(estimateMinutes({ ...seedActivityFor('self-paced'), questions: Array.from({ length: 13 }, () => blankQuestion('open-end')) })).toBe(12)
  })

  it('counts an upload (video, photo, document) like a single choice question: it is a file already made, not an answer given live', () => {
    const base = seedActivityFor('self-paced')
    const minutes = (kind: Parameters<typeof blankQuestion>[0]) => estimateMinutes({ ...base, questions: Array.from({ length: 12 }, () => blankQuestion(kind)) })
    for (const kind of ['upload-video', 'upload-photo', 'upload-document'] as const) expect(minutes(kind), kind).toBe(minutes('select-one'))
    expect(minutes('upload-video')).toBeLessThan(minutes('open-end'))
  })

  it('flags a question whose type the method does not offer, in as few words as possible', () => {
    expect(questionError('self-paced', 'screen-recording')).toBe('Not available in Self-paced study')
    expect(questionError('ai-interview', 'upload-photo')).toBe('Not available in AI interview')
    expect(questionError('ai-interview', 'open-end')).toBeUndefined()
  })

  it('offers each method its own study options', () => {
    expect(METHODS['ai-interview'].options).toMatchObject({ interviewer: true, recordVideo: true, devices: true, oneAtATime: false, activityLabel: false })
    expect(METHODS['self-paced'].options).toMatchObject({ interviewer: false, recordVideo: false, oneAtATime: true, randomizeOrder: true, activityLabel: false })
    expect(Object.values(METHODS['live-interview'].options).some(Boolean)).toBe(false)
  })
})

describe('screen recording task settings (Tamy, 2026-12-17)', () => {
  const task = (extra: object) => ({ ...seedActivityFor('ai-interview'), questions: [{ ...blankQuestion('screen-recording'), followUps: 0, ...extra }] })
  it('counts the time limit and the questions asked after the task', () => {
    const plain = estimateMinutes(task({ askSuccess: false, askEase: false }))
    expect(estimateMinutes(task({ askSuccess: false, askEase: false, taskMinutes: 10 }))).toBeGreaterThanOrEqual(plain + 8)
    expect(afterTaskQuestions({ kind: 'screen-recording' })).toBe(2)
    expect(afterTaskQuestions({ kind: 'screen-recording', askEase: false })).toBe(1)
    expect(afterTaskQuestions({ kind: 'open-end' })).toBe(0)
  })
  it('puts them in the respondent link, only for a screen recording task and only when set', () => {
    const a = { ...task({ taskTitle: ' Pick two dinners ', doneWhen: ' two dinners are in the basket ', taskMinutes: 5, askEase: false }), consentForm: undefined }
    const [q] = toRespondentActivity(a as never).questions
    expect(q).toMatchObject({ taskTitle: 'Pick two dinners', doneWhen: 'two dinners are in the basket', taskMinutes: 5, askEase: false })
    expect(q).not.toHaveProperty('askSuccess')
    const [open] = toRespondentActivity({ ...a, questions: [{ ...a.questions[0], kind: 'open-end' }] } as never).questions
    expect(open).not.toHaveProperty('doneWhen')
    expect(open).not.toHaveProperty('taskTitle')
  })
})
