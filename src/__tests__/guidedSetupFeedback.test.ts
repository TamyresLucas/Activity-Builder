import { describe, expect, it } from 'vitest'
import { ASK_AS_YOU, KEEP_AS_THEY, applyAnswer, askedAsYou, nextAsk, talksAboutRespondents, type Draft } from '../intake/system'
import { evaluate } from '../quality/evaluate'
import { changeHeadline } from '../ai/changeSummary'
import { blankQuestion, newId } from '../data/seed'
import type { Activity } from '../types'

// Kirsten Nantz's guided setup feedback (2026-11-05).

const draft = (texts: string[]): Draft => ({
  name: 'Lessons',
  goal: '',
  audience: '',
  questions: texts.map((text) => ({ text, kind: 'open-end' as const })),
  settings: {},
})

describe('questions written about respondents, built as written', () => {
  it('finds questions that say they, them or their and never you', () => {
    expect(talksAboutRespondents({ text: 'How long have they been thinking about it?', kind: 'open-end' })).toBe(true)
    expect(talksAboutRespondents({ text: 'What made them finally sign up?', kind: 'open-end' })).toBe(true)
    expect(talksAboutRespondents({ text: 'Did your friends say they liked it?', kind: 'open-end' })).toBe(false)
    expect(talksAboutRespondents({ text: 'Why did you cancel?', kind: 'open-end' })).toBe(false)
    expect(talksAboutRespondents({ text: 'What made them sign up?', kind: 'open-end', keepPerson: true })).toBe(false)
  })

  it('asks them as you, keeping capitals and contractions', () => {
    expect(askedAsYou('How long have they been thinking about it?')).toBe('How long have you been thinking about it?')
    expect(askedAsYou('What made them finally sign up for their lessons?')).toBe('What made you finally sign up for your lessons?')
    expect(askedAsYou('They’re thinking about it themselves')).toBe('You’re thinking about it yourself')
  })

  it('offers "you" after the scale and options, as written only', () => {
    const d = draft(['How long have they been thinking about it?', 'Why did you choose us?', 'What made them finally sign up?'])
    const ask = nextAsk(d, 'as-written')
    expect(ask).toMatchObject({ kind: 'perspective', questions: [0, 2] })
    expect(ask?.clarification.choices?.map((c) => c.label)).toEqual([ASK_AS_YOU, KEEP_AS_THEY])
    expect(nextAsk(d, 'review')?.kind).not.toBe('perspective')
  })

  it('changes the wording on yes, and is not asked again on keep', () => {
    const d = draft(['How long have they been thinking about it?', 'Why did you choose us?'])
    const ask = nextAsk(d, 'as-written')!
    const yes = applyAnswer(d, ask, ASK_AS_YOU)!
    expect(yes.questions.map((q) => q.text)).toEqual(['How long have you been thinking about it?', 'Why did you choose us?'])
    expect(nextAsk(yes, 'as-written')?.kind).not.toBe('perspective')
    const keep = applyAnswer(d, ask, 'No, keep it')!
    expect(keep.questions[0].text).toBe('How long have they been thinking about it?')
    expect(nextAsk(keep, 'as-written')?.kind).not.toBe('perspective')
    expect(applyAnswer(d, ask, 'what do you mean?')).toBeNull()
  })
})

const activity = (questions: Activity['questions']): Activity =>
  ({
    id: 'a',
    name: 'Lessons',
    method: 'ai-interview',
    goal: 'Understand what leads adults to sign up for music lessons and what would bring lapsed students back to them.',
    audienceDescription: 'Adults in the United States who take music lessons now or took them in the last two years.',
    learningObjectives: [],
    questions,
    welcome: "Welcome\n\nBefore you start:\n• Find a quiet, private place.\n• Don't take part while driving.\n• Allow your microphone and camera.\n• Use a stable internet connection.",
    goodbye: 'Thank you',
    options: { language: 'en' },
  }) as unknown as Activity

describe('a question just added', () => {
  it('shows no notes until it is written', () => {
    const q = { ...blankQuestion('open-end'), id: newId() }
    // An empty question is never called out on its card (Tamy, 2026-11-16), only kept from launching.
    const shown = evaluate(activity([q]))
    expect(shown.findings.some((f) => f.rule === 'ERR-2' && f.target === q.id)).toBe(true)
    expect(shown.byTarget[q.id]?.some((f) => f.rule === 'ERR-2')).toBeFalsy()
    // Since 2026-11-16 (Tamy) only probes with no Context for AI (ERR-7) are an error that blocks launch; every other rule is a warning, offered as an improvement in the chat review.
    expect(shown.canLaunch).toBe(true)
    const held = evaluate(activity([q]), undefined, q.id)
    expect(held.byTarget[q.id]).toBeUndefined()
    expect(held.canLaunch).toBe(true)
  })

  it('starts open-ended in an AI interview, with no blank options', () => {
    const q = blankQuestion('open-end')
    expect(q.options).toEqual([])
  })
})

describe('the toast after a change', () => {
  it('names what changed in one line', () => {
    const a = { ...blankQuestion('open-end'), id: 'q1', text: 'How long have they been thinking about it?' }
    const b = { ...blankQuestion('open-end'), id: 'q2', text: 'Why did you choose us?' }
    expect(changeHeadline(activity([a, b]), activity([a]))).toBe('Removed question 2.')
    expect(changeHeadline(activity([a]), activity([{ ...a, text: 'How long have you been thinking about it?' }]))).toBe('Reworded question 1.')
    expect(changeHeadline(activity([a]), activity([a]))).toBeNull()
  })
})
