import { describe, expect, it } from 'vitest'
import { blankQuestion, seedActivity } from '../data/seed'
import { briefKey } from '../quality/brief'
import { allFindings, evaluate } from '../quality/evaluate'
import { inlineMarks, shownOnText, withInlineMarks } from '../quality/inline'
import { messagesKey, wordingPrompt } from '../ai/wording'
import { readingHints } from '../quality/rules/local'
import type { Activity, Question } from '../types'

const q = (over: Partial<Question> = {}): Question => ({ ...blankQuestion('select-one'), id: 'a', text: 'Which meal kit do you prefer?', options: ['Ours', 'A competitor'], ...over })
const base = (over: Partial<Activity> = {}): Activity => ({ ...seedActivity(), learningObjectives: [{ id: 'o1', text: 'Understand which meal kit they prefer.' }], questions: [q({ objectiveId: 'o1' })], ...over })
const on = (a: Activity, target: string) => allFindings(a).filter((f) => f.target === target)

describe('a rewrite of a whole text is shown on the text, not as a card', () => {
  it('marks the whole question text when the AI gave a rewrite and no exact words', () => {
    const a = base({ questions: [q({ qualityNote: 'Ask about the brand by name.', qualitySuggestion: 'Which meal kit brand do you prefer?' })] })
    const f = on(a, 'a').find((x) => x.rule === 'QLT-AI')!
    expect(f.inline).toEqual({ text: 'Which meal kit do you prefer?', replacement: 'Which meal kit brand do you prefer?', primary: true })
    const marks = inlineMarks([f], a.questions[0].text, (x) => x.option === undefined)
    expect(marks).toHaveLength(1)
    expect(marks[0].mark).toMatchObject({ start: 0, end: 'Which meal kit do you prefer?'.length, suggestions: ['Which meal kit brand do you prefer?'] })
  })

  it('keeps a note with no rewrite as a card, and exact words as they were', () => {
    const noRewrite = base({ questions: [q({ qualityNote: 'Ask about the brand by name.' })] })
    expect(on(noRewrite, 'a').find((x) => x.rule === 'QLT-AI')?.inline).toBeUndefined()
    const words = base({ questions: [q({ qualityNote: 'Name the brand.', qualityQuote: 'meal kit', qualityReplacement: 'Voyage box', qualitySuggestion: 'Which Voyage box do you prefer?' })] })
    expect(on(words, 'a').find((x) => x.rule === 'QLT-AI')?.inline).toMatchObject({ text: 'meal kit', replacement: 'Voyage box' })
  })

  it('marks a whole answer option the same way', () => {
    const a = base({ questions: [q({ optionNotes: [{ index: 0, option: 'Ours', note: 'Name the brand.', suggestion: 'Our brand' }] })] })
    const f = on(a, 'a').find((x) => x.option === 0)!
    expect(f.inline).toEqual({ text: 'Ours', replacement: 'Our brand', primary: true })
  })

  it('marks the paragraph of a message, and leaves a header as a card', () => {
    const a = base({ goodbyeTitle: 'Thanks', goodbye: 'Thank you for your time today. Your answers will help us.' })
    const review = { key: messagesKey(a), goodbyeTitle: { note: 'Use a warmer header.', suggestion: 'Thank you, subscriber' }, goodbye: { note: 'Say what happens next.', suggestion: 'Thank you! Your answers will help us improve your meals.' } }
    const found = on({ ...a, messageReview: review }, 'goodbye').filter((f) => f.rule === 'QLT-AI')
    const paragraph = found.find((f) => f.part === 'body')!
    expect(paragraph.inline).toEqual({ text: a.goodbye, replacement: 'Thank you! Your answers will help us improve your meals.', primary: true })
    expect(found.find((f) => f.part === 'title')?.inline).toBeUndefined()
    expect([...shownOnText(found, a.goodbye, (f) => f.part === 'body')]).toEqual([paragraph])
  })

  it('marks the research goal, and leaves the audience profile as a card', () => {
    const a = base({ goal: 'Understand which meal kit subscribers prefer and why they stay with it.', audienceSelection: undefined, audienceDescription: 'Adults in the US who subscribe to a meal kit.' })
    const review = { key: briefKey(a), goal: { practice: 'G5', note: 'Name the subject and the angle.', suggestion: 'Understand which meal kit brand subscribers prefer, and why that brand keeps them subscribed.' }, audience: { practice: 'A2', note: 'Add criteria you can screen on.', suggestion: 'Adults in the US who subscribed to a meal kit for at least three months.' } }
    const goal = on({ ...a, briefReview: review }, 'goal').find((f) => f.rule === 'QLT-BRIEF')!
    const audience = on({ ...a, briefReview: review }, 'audience').find((f) => f.rule === 'QLT-BRIEF')!
    expect(goal.inline).toMatchObject({ text: a.goal, replacement: review.goal.suggestion })
    expect(audience.inline).toBeUndefined()
  })
})

describe('a mark on the whole text and the typo marks', () => {
  const text = 'Which meal kit do you prefer?'
  const finding = on(base({ questions: [q({ qualityNote: 'Ask about the brand by name.', qualitySuggestion: 'Which meal kit brand do you prefer?' })] }), 'a').find((x) => x.rule === 'QLT-AI')!
  const props = (spell: { start: number; end: number }[]) => ({ marks: spell, onMarkApply: () => undefined, onMarkDismiss: () => undefined })

  it('takes the place of the typo marks it covers, since its replacement is the corrected text', () => {
    const out = withInlineMarks(props([{ start: 6, end: 10 }]), text, [finding], (f) => f.option === undefined, () => undefined)
    expect(out.marks).toHaveLength(1)
    expect(out.marks?.[0]).toMatchObject({ start: 0, end: text.length, tone: 'warning' })
  })

  it('offers the text with the typos it covers already corrected, when the replacement keeps the writer’s words or there is none', () => {
    const typo = [{ start: 6, end: 10, suggestions: ['meal'] }]
    const t = 'Which mael kit do you prefer?'
    const kept = { ...finding, inline: { text: t, replacement: `${t}\n\nIt takes 10 minutes.`, primary: true } }
    const a = withInlineMarks({ ...props([]), marks: typo }, t, [kept], (f) => f.option === undefined, () => undefined)
    expect(a.marks?.[0]).toMatchObject({ suggestions: ['Which meal kit do you prefer?\n\nIt takes 10 minutes.'] })
    const none = { ...finding, inline: { text: t, primary: true } }
    const b = withInlineMarks({ ...props([]), marks: typo }, t, [none], (f) => f.option === undefined, () => undefined)
    expect(b.marks?.[0]).toMatchObject({ suggestions: ['Which meal kit do you prefer?'] })
    // The AI's own rewrite (it does not start with the written text) is left as it wrote it.
    const rewrite = { ...finding, inline: { text: t, replacement: 'Which meal kit brand do you prefer?', primary: true } }
    const c = withInlineMarks({ ...props([]), marks: typo }, t, [rewrite], (f) => f.option === undefined, () => undefined)
    expect(c.marks?.[0]).toMatchObject({ suggestions: ['Which meal kit brand do you prefer?'] })
  })

  it('still lets a typo win over a mark on only some of the words', () => {
    const some = { ...finding, inline: { text: 'meal kit', replacement: 'box' } }
    const out = withInlineMarks(props([{ start: 6, end: 10 }]), text, [some], (f) => f.option === undefined, () => undefined)
    expect(out.marks).toEqual([{ start: 6, end: 10 }])
  })
})

describe('the yes/no opener is a mark on the words, not a card in the list', () => {
  it('marks the opening words of a yes/no question and lists nothing under it', () => {
    const a = base({ questions: [q({ kind: 'open-end', text: 'Has there been a point where you considered switching to a competitor?', options: [], followUps: 2, aiContext: 'Learn what made them consider switching; probe when the answer is vague.' })] })
    const f = on(a, 'a').find((x) => x.rule === 'QLT-7')!
    expect(f.inline).toEqual({ text: 'Has there been a' })
    expect(inlineMarks([f], a.questions[0].text, (x) => x.option === undefined)).toHaveLength(1)
    expect(shownOnText([f], a.questions[0].text, (x) => x.option === undefined).has(f)).toBe(true)
  })
})

describe('a scripted lead-in is a mark on the lead-in', () => {
  it('marks the lead-in and the letter after it, and applying capitalises that letter', () => {
    const a = base({ questions: [q({ kind: 'open-end', text: 'Now let’s move on to talk about delivery: how did your last order arrive?', options: [], followUps: 2, aiContext: 'Learn how the last delivery went; probe when the answer is vague.' })] })
    const f = on(a, 'a').find((x) => x.rule === 'CNT-6')!
    expect(f.inline).toEqual({ text: 'Now let’s move on to talk about delivery: how did your last order arrive?'.slice(0, 'Now let’s move on to t'.length), replacement: 'T' })
    const [mark] = inlineMarks([f], a.questions[0].text, (x) => x.option === undefined)
    expect(a.questions[0].text.slice(mark.mark.end)).toBe('alk about delivery: how did your last order arrive?')
  })
})

describe('length and reading level are marks on the question text, and the AI is told what to fix', () => {
  const long = 'When you think back to the last few times you contacted our customer support team about a missing or damaged box, walk me through what you remember about each of them and how it made you feel afterwards.'
  const a = () => base({ questions: [q({ kind: 'open-end', text: long, options: [], followUps: 2, aiContext: 'Learn how the contacts with support went; probe when the answer is vague.' })] })

  it('marks the whole text for a spoken question that is too long', () => {
    const f = on(a(), 'a').find((x) => x.rule === 'QLT-14')!
    expect(f.inline).toEqual({ text: long })
  })

  it('gives the wording review a hint, so its rewrite shortens the question', () => {
    expect(readingHints(long, true)[0]).toContain('words and a question read aloud should have 35 or fewer')
    expect(readingHints('Which meal kit do you prefer?', true)).toEqual([])
    expect(wordingPrompt({ goal: 'g', audience: 'a', spoken: true }, a().questions, [{ index: 0 }])).toContain('Hint: it has')
  })
})

describe('a highlight goes when its text is edited, until the next quality check', () => {
  const long = 'When you think back to the last few times you contacted our customer support team about a missing or damaged box, walk me through what you remember about each of them and how it made you feel afterwards.'
  const a = () => base({ questions: [q({ kind: 'open-end', text: long, options: [], followUps: 2, aiContext: 'Learn how the contacts with support went; probe when the answer is vague.' })] })

  it('drops the marks on an edited question, and keeps the others', () => {
    const open = evaluate(a()).findings.filter((f) => f.target === 'a' && f.inline)
    expect(open.length).toBeGreaterThan(0)
    const afterEdit = evaluate(a(), new Set(['a'])).findings.filter((f) => f.target === 'a' && f.inline)
    expect(afterEdit).toEqual([])
    // Another question's text was edited: this one is untouched.
    expect(evaluate(a(), new Set(['other'])).findings.filter((f) => f.target === 'a' && f.inline)).toHaveLength(open.length)
  })

  it('does the same for the welcome paragraph and the goal', () => {
    const missing = base({ welcome: 'Thanks for joining.' })
    expect(evaluate(missing).findings.some((f) => f.rule === 'QLT-WEL' && f.inline)).toBe(true)
    expect(evaluate(missing, new Set(['welcome:body'])).findings.some((f) => f.rule === 'QLT-WEL')).toBe(false)
  })
})
