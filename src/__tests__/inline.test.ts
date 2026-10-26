import { describe, expect, it, vi } from 'vitest'
import { normalizeWording } from '../ai/wording'
import { blankQuestion, seedActivity } from '../data/seed'
import { evaluate } from '../quality/evaluate'
import { inlineFindings, inlineMarks, withInlineMarks } from '../quality/inline'
import { activityReducer } from '../state/activityReducer'
import type { Activity, Question } from '../types'

const TEXT = 'Overall, how satisfied are you with our product/service?'
const WORDS = 'our product/service'

const withQuestion = (q: Partial<Question>): { activity: Activity; id: string } => {
  const base = seedActivity()
  const question = { ...blankQuestion('select-one'), id: 'qx', text: TEXT, options: ['Very satisfied', 'Not satisfied'], ...q }
  return { activity: { ...base, questions: [question] }, id: 'qx' }
}

describe('wording notes on the words they are about', () => {
  it('keeps the quoted words only when they are exactly in the text and a replacement came with them', () => {
    const q = { ...blankQuestion('select-one'), text: TEXT, options: ['Ours', 'Theirs'] }
    const ok = normalizeWording({ text: { note: 'Name what you mean.', quote: WORDS, replacement: 'our subscription box', kind: 'confusing' } }, q)
    expect(ok.text).toMatchObject({ quote: WORDS, replacement: 'our subscription box' })
    // Not in the text, no replacement, or the same words back: the note stays a card.
    expect(normalizeWording({ text: { note: 'x.', quote: 'not there', replacement: 'y', kind: 'confusing' } }, q).text?.quote).toBeUndefined()
    expect(normalizeWording({ text: { note: 'x.', quote: WORDS, kind: 'confusing' } }, q).text?.quote).toBeUndefined()
    expect(normalizeWording({ text: { note: 'x.', quote: WORDS, replacement: WORDS, kind: 'confusing' } }, q).text?.quote).toBeUndefined()
    const option = normalizeWording({ options: [{ number: 1, note: 'Say whose.', quote: 'Ours', replacement: 'Our brand', kind: 'confusing' }] }, q)
    expect(option.options[0]).toMatchObject({ index: 0, quote: 'Ours', replacement: 'Our brand' })
  })

  it('turns a note with quoted words into a warning mark with the rationale and the replacement, and takes it off the card list', () => {
    const { activity, id } = withQuestion({ qualityNote: 'Name the one thing you mean: this asks about two.', qualityQuote: WORDS, qualityReplacement: 'our subscription box', qualityKind: 'confusing' })
    const f = evaluate(activity).byTarget[id].find((x) => x.rule === 'QLT-AI')!
    expect(f.inline).toEqual({ text: WORDS, replacement: 'our subscription box', primary: true })
    const [m] = inlineMarks([f], TEXT, (x) => x.option === undefined)
    expect(m.mark).toMatchObject({ start: TEXT.indexOf(WORDS), end: TEXT.indexOf(WORDS) + WORDS.length, tone: 'warning', suggestions: ['our subscription box'] })
    expect(m.mark.message).toContain('Name the one thing you mean')
    expect(inlineFindings([f], activity.questions[0]).has(f)).toBe(true)
    // The words are no longer in the text (it was edited): the note is a card again, and the edit also clears the note itself.
    expect(inlineFindings([f], { ...activity.questions[0], text: 'Overall, how satisfied are you?' }).has(f)).toBe(false)
    const edited = activityReducer({ activity, past: [] }, { type: 'UPDATE_QUESTION', id, updates: { text: 'Overall, how satisfied are you with our subscription box?' } }).activity.questions[0]
    expect(edited.qualityNote).toBeUndefined()
    expect(edited.qualityQuote).toBeUndefined()
  })

  it('puts an answer option’s note on the words of that option', () => {
    const { activity, id } = withQuestion({ options: ['Ours', 'Not satisfied'], optionNotes: [{ index: 0, option: 'Ours', note: 'Say whose.', quote: 'Ours', replacement: 'Our brand', kind: 'confusing' }] })
    const f = evaluate(activity).byTarget[id].find((x) => x.option === 0)!
    expect(inlineMarks([f], 'Ours', (x) => x.option === 0)).toHaveLength(1)
    expect(inlineMarks([f], 'Not satisfied', (x) => x.option === 1)).toHaveLength(0)
  })

  it('sits rule-based wording findings on their words too (no Apply: there is no replacement), but never an error', () => {
    const { activity, id } = withQuestion({ text: 'Obviously, how satisfied are you with the box?' })
    const f = evaluate(activity).byTarget[id].find((x) => x.rule === 'QLT-L2')!
    expect(f.inline).toEqual({ text: 'Obviously' })
    expect(inlineMarks([f], 'Obviously, how satisfied are you with the box?', () => true)[0].mark.suggestions).toBeUndefined()
    // An error is a card that blocks launch, whatever it carries.
    expect(inlineMarks([{ ...f, severity: 'blocking' }], 'Obviously, how', () => true)).toHaveLength(0)
    // A finding that is not about particular words has none.
    expect(inlineMarks([{ ...f, fix: 'scale' }], 'Obviously, how', () => true)).toHaveLength(0)
  })

  it('leaves the spellcheck’s marks as they are: a warning on the same words yields to the typo, and each kind is dismissed its own way', () => {
    const { activity, id } = withQuestion({ qualityNote: 'Name the one thing.', qualityQuote: WORDS, qualityReplacement: 'the box', qualityKind: 'confusing' })
    const f = evaluate(activity).byTarget[id].find((x) => x.rule === 'QLT-AI')!
    const apply = vi.fn()
    const dismissMark = vi.fn()
    const dismissFinding = vi.fn()
    const typo = { start: TEXT.indexOf('satisfied'), end: TEXT.indexOf('satisfied') + 9 }
    const both = withInlineMarks({ marks: [typo], onMarkApply: apply, onMarkDismiss: dismissMark }, TEXT, [f], () => true, dismissFinding)
    expect(both.marks).toHaveLength(2)
    both.onMarkDismiss({ start: TEXT.indexOf(WORDS), end: TEXT.indexOf(WORDS) + WORDS.length })
    expect(dismissFinding).toHaveBeenCalledExactlyOnceWith(f)
    both.onMarkDismiss(typo)
    expect(dismissMark).toHaveBeenCalledExactlyOnceWith(typo)
    // A typo inside the same words wins.
    const overlap = withInlineMarks({ marks: [{ start: TEXT.indexOf(WORDS), end: TEXT.indexOf(WORDS) + 3 }], onMarkApply: apply, onMarkDismiss: dismissMark }, TEXT, [f], () => true, dismissFinding)
    expect(overlap.marks).toHaveLength(1)
  })
  it('puts the quality check’s note on the words too, and gives overlapping notes ONE mark: the wording check’s, with its reason and its single replacement', () => {
    const { activity, id } = withQuestion({
      qualityNote: 'Asks about two things at once.',
      qualityQuote: WORDS,
      qualityReplacement: 'our subscription box',
      qualityKind: 'confusing',
      reviewNote: 'Replace ‘product/service’ with the specific offering.',
      reviewSuggestion: 'Overall, how satisfied are you with our product?',
      reviewQuote: 'product/service',
      reviewReplacement: 'subscription',
    })
    const all = evaluate(activity).byTarget[id].filter((x) => x.rule === 'QLT-AI')
    expect(all).toHaveLength(2)
    expect(all.every((x) => x.inline)).toBe(true)
    // Both are about overlapping words: one mark, the wording check's (the primary), with only its reason and its one replacement (so it has an Apply).
    const marks = inlineMarks(all, TEXT, () => true)
    expect(marks).toHaveLength(1)
    expect(marks[0].findings).toHaveLength(2)
    expect(marks[0].mark.start).toBe(TEXT.indexOf(WORDS))
    expect(marks[0].mark.end).toBe(TEXT.indexOf(WORDS) + WORDS.length)
    expect(marks[0].mark.message).toBe('Asks about two things at once.')
    expect(marks[0].mark.suggestions).toEqual(['our subscription box'])
    // The same whichever comes first, and a note without the primary flag is the lead when it is alone with a primary-less one.
    expect(inlineMarks([...all].reverse(), TEXT, () => true)[0].mark.message).toBe('Asks about two things at once.')
    // Neither is also listed as a card, and dismissing the mark dismisses both notes.
    expect(inlineFindings(all, activity.questions[0]).size).toBe(2)
    const dismiss = vi.fn()
    const props = withInlineMarks({ marks: [], onMarkApply: vi.fn(), onMarkDismiss: vi.fn() }, TEXT, all, () => true, dismiss)
    props.onMarkDismiss(marks[0].mark)
    expect(dismiss).toHaveBeenCalledTimes(2)
    // Applying changes the text, which clears both notes.
    const edited = activityReducer({ activity, past: [] }, { type: 'UPDATE_QUESTION', id, updates: { text: TEXT.replace(WORDS, 'our subscription box') } }).activity.questions[0]
    expect([edited.qualityNote, edited.reviewNote, edited.qualityQuote, edited.reviewQuote]).toEqual([undefined, undefined, undefined, undefined])
  })
})
