import { describe, expect, it } from 'vitest'
import { blankQuestion } from '../data/seed'
import { spanOf } from '../ai/notes'
import { messagesKey, normalizeMessages, normalizeWording, wordingKey } from '../ai/wording'
import { activityReducer } from '../state/activityReducer'
import { seedActivity } from '../data/seed'
import { evaluate } from '../quality/evaluate'
import type { Activity, Question } from '../types'

const choice = (over: Partial<Question> = {}): Question => ({ ...blankQuestion('select-one'), id: 'c0', text: 'Which of these do you value the most in a subscription?', options: ['Price', 'Stuff', 'Convenience'], ...over })
const withQ = (q: Question): Activity => ({ ...seedActivity(), questions: [q] })

describe('recommendation headers and the spellcheck', () => {
  const q = blankQuestion('select-one')
  const sq = { ...q, options: ['Ours', 'Theirs'] }

  it('keeps a precise header written by the AI and drops a vague or overlong one', () => {
    const w = normalizeWording({ text: { note: 'Ask it in your audience’s words.', title: 'Use plainer words to engage subscribers', kind: 'engagement' }, options: [{ number: 1, note: 'Name the brand.', title: 'x '.repeat(20), kind: 'confusing' }] }, sq)
    expect(w.text?.title).toBe('Use plainer words to engage subscribers.')
    expect(w.options[0].title).toBeUndefined()
  })

  it('leaves spelling and grammar to the spellcheck: such notes are dropped', () => {
    const w = normalizeWording({ text: { note: 'Fix the grammar of this sentence.', kind: 'confusing' }, options: [{ number: 1, note: 'Correct the spelling of ‘Ours’.', kind: 'confusing' }, { number: 2, note: 'Say whose ‘Theirs’ is.', kind: 'confusing' }] }, sq)
    expect(w.text).toBeUndefined()
    expect(w.options.map((o) => o.index)).toEqual([1])
    const a: Activity = { ...seedActivity(), welcomeTitle: 'WELCOME' }
    expect(Object.keys(normalizeMessages({ welcomeTitle: { note: 'Add a comma after the greeting: punctuation matters.', suggestion: 'Welcome, all' } }, a))).toEqual(['key'])
    expect(normalizeMessages({ welcomeTitle: { note: 'Use a warmer header.', title: 'Use a warmer header to increase engagement.', suggestion: 'Welcome, all' } }, a).welcomeTitle?.title).toBe('Use a warmer header to increase engagement.')
  })
})

describe('words a note sits on', () => {
  it('are kept only when exactly in the text and a different replacement came with them', () => {
    const text = 'Overall, how satisfied are you with our product/service?'
    expect(spanOf('our product/service', 'our box', text)).toEqual({ quote: 'our product/service', replacement: 'our box' })
    expect(spanOf(' product/service ', '', text)).toEqual({ quote: 'product/service', replacement: '' })
    expect(spanOf('not there', 'x', text)).toEqual({})
    expect(spanOf('our product/service', undefined, text)).toEqual({})
    expect(spanOf('our product/service', 'our product/service', text)).toEqual({})
    expect(spanOf(null, null, text)).toEqual({})
  })
})

describe('wording review', () => {
  it('keeps only well-formed notes about options that exist', () => {
    const q = choice()
    const review = normalizeWording(
      { text: { note: '‘Stuff’ is vague.', suggestion: 'Better wording?' }, options: [{ number: 2, note: '‘Stuff’ does not say what it is.', suggestion: 'Ingredient quality' }, { number: 9, note: 'no such option' }, { number: 1, note: '' }] },
      q,
    )
    expect(review.text).toEqual({ note: '‘Stuff’ is vague.', suggestion: 'Better wording?', kind: 'confusing' })
    expect(review.options).toEqual([{ index: 1, option: 'Stuff', note: '‘Stuff’ does not say what it is.', suggestion: 'Ingredient quality', kind: 'confusing' }])
    // An improvement for this audience is kept as one.
    expect(normalizeWording({ text: { note: 'Ask it in your audience’s words.', suggestion: 'Why did you start?', kind: 'engagement' } }, q).text?.kind).toBe('engagement')
    expect(normalizeWording({ text: null, options: [] }, q)).toMatchObject({ text: undefined, options: [] })
    // Nothing to add about an empty option: its own check reports it.
    expect(normalizeWording({ options: [{ number: 1, note: 'Option 1 is blank.' }] }, { options: ['', 'B'] }).options).toEqual([])
    expect(normalizeWording('nonsense', q).options).toEqual([])
  })

  it('identifies wording by text and options only', () => {
    const q = choice()
    expect(wordingKey(q)).toBe(wordingKey({ ...q, followUps: 3, aiContext: 'x' } as Question))
    expect(wordingKey(q)).not.toBe(wordingKey({ ...q, text: `${q.text}?` }))
    expect(wordingKey(q)).not.toBe(wordingKey({ ...q, options: ['Price', 'Stuff', 'Speed'] }))
  })

  it('shows an option note as a medium quality issue with a suggestion that replaces just that option', () => {
    const q = choice({ optionNotes: [{ index: 1, option: 'Stuff', note: '‘Stuff’ does not say what it is.', suggestion: 'Ingredient quality' }] })
    const report = evaluate(withQ(q))
    const f = report.findings.find((x) => x.rule === 'QLT-AI')!
    expect(f.impact).toBe('medium')
    expect(f.headline).toBe('Option 2: ‘Stuff’ does not say what it is.')
    expect(f.suggestion).toMatchObject({ field: 'option', index: 1, value: 'Ingredient quality' })
  })

  it('drops an option note once that option is reworded, and keeps the others', () => {
    const q = choice({
      optionNotes: [
        { index: 1, option: 'Stuff', note: 'vague' },
        { index: 2, option: 'Convenience', note: 'also vague' },
      ],
    })
    const state = { activity: withQ(q), past: [] }
    const next = activityReducer(state, { type: 'UPDATE_QUESTION', id: 'c0', updates: { options: ['Price', 'Ingredient quality', 'Convenience'] } }).activity.questions[0]
    expect(next.optionNotes).toEqual([{ index: 2, option: 'Convenience', note: 'also vague' }])
    const none = activityReducer({ activity: withQ(next), past: [] }, { type: 'UPDATE_QUESTION', id: 'c0', updates: { options: ['Price', 'Ingredient quality', 'Speed'] } }).activity.questions[0]
    expect(none.optionNotes).toBeUndefined()
  })

  it('finds the earlier question a question repeats, and keeps only a real earlier question', () => {
    const first = { ...choice(), id: 'c0' }
    const second = { ...choice(), id: 'c1', text: 'Which of these matter most to you when choosing?' }
    const review = normalizeWording({ text: null, options: [], repeats: { number: 1, note: 'both ask what drives the choice' } }, second, [first])
    expect(review.repeatOf).toEqual({ id: 'c0', key: wordingKey(first), note: 'both ask what drives the choice' })
    expect(normalizeWording({ repeats: { number: 5, note: 'x' } }, second, [first]).repeatOf).toBeUndefined()
    expect(normalizeWording({ repeats: { number: 1, note: '' } }, second, [first]).repeatOf).toBeUndefined()
    expect(normalizeWording({ repeats: null }, second, [first]).repeatOf).toBeUndefined()
  })

  it('shows an AI overlap as a recommendation to merge while neither question has been reworded', () => {
    const first = { ...choice(), id: 'c0', text: 'What is the main reason you subscribed to the service?', options: ['Price', 'Taste', 'Speed'] }
    const second = { ...choice(), id: 'c1', text: 'Which of these matter most to you when choosing a service?', options: ['Cost', 'Flavour', 'Delivery time', 'Brand'] }
    const marked = { ...second, repeatOf: { id: 'c0', key: wordingKey(first), note: 'both ask what drives the decision' } }
    const a = { ...seedActivity(), questions: [first, marked] }
    const f = evaluate(a).findings.find((x) => x.rule === 'QLT-MERGE')
    expect(f).toMatchObject({ category: 'quality', impact: 'low', severity: 'advisory', target: 'c1', related: 'c0', summary: 'Combine Questions 1 and 2.' })
    expect(f?.headline).toBe('Both ask what drives the decision')
    // The same note is on the earlier question too, resolved by the same Apply.
    expect(evaluate(a).findings.find((x) => x.rule === 'QLT-MERGE' && x.target === 'c0')).toMatchObject({ related: 'c1', summary: 'Combine Questions 1 and 2.' })
    // The earlier question was reworded since the AI looked: the finding no longer stands.
    expect(evaluate({ ...a, questions: [{ ...first, text: 'Tell me about the day you subscribed.' }, marked] }).findings.some((x) => x.rule === 'QLT-MERGE')).toBe(false)
    // The question itself is reworded: the AI's finding about it goes.
    const reworded = activityReducer({ activity: a, past: [] }, { type: 'UPDATE_QUESTION', id: 'c1', updates: { text: 'Which of these keep you subscribed today?' } }).activity.questions[1]
    expect(reworded.repeatOf).toBeUndefined()
  })

  it('turns the welcome and goodbye recommendations into findings that stand while the text and study are as the AI saw them', () => {
    const a: Activity = { ...seedActivity(), welcomeTitle: 'WELCOME', goodbyeTitle: 'Thank you' }
    const review = normalizeMessages(
      { welcomeTitle: { note: 'Use a warmer header for subscribers.', suggestion: 'Welcome, subscriber' }, goodbyeTitle: { note: 'Same header.', suggestion: 'Thank you' }, welcome: null, goodbye: { note: '', suggestion: 'x' } },
      a,
    )
    // A suggestion that is the text itself, a note without words and null entries are dropped.
    expect(Object.keys(review).sort()).toEqual(['key', 'welcomeTitle'])
    const shown = evaluate({ ...a, messageReview: review }).findings.filter((f) => f.rule === 'QLT-AI' && f.target === 'welcome')
    expect(shown).toHaveLength(1)
    expect(shown[0]).toMatchObject({ part: 'title', impact: 'low', summary: 'Make the header more engaging.', headline: 'Use a warmer header for subscribers.' })
    expect(shown[0].suggestion).toMatchObject({ field: 'welcomeTitle', value: 'Welcome, subscriber' })
    // The study changed since the AI read it (a question was reworded): the recommendation no longer stands.
    const changed = { ...a, messageReview: review, questions: [{ ...a.questions[0], text: 'A completely different question here?' }, ...a.questions.slice(1)] }
    expect(messagesKey(changed)).not.toBe(review.key)
    expect(evaluate(changed).findings.some((f) => f.rule === 'QLT-AI' && f.target === 'welcome')).toBe(false)
  })

  it('shows a scope note only when the AI found the question out of scope, and drops it once the question is reworded', () => {
    const q = choice({ scopeNote: 'Reword or remove this question: it asks about football, which seems out of scope.' })
    const f = evaluate(withQ(q)).findings.find((x) => x.rule === 'QLT-5')
    expect(f).toMatchObject({ impact: 'medium', category: 'quality', headline: `${q.scopeNote} You can also link it to the objective it serves.`, target: 'c0' })
    expect(evaluate(withQ(choice())).findings.some((x) => x.rule === 'QLT-5')).toBe(false)
    expect(normalizeWording({ scope: { note: 'Reword or remove it: off topic.' } }, q).scope?.note).toBe('Reword or remove it: off topic.')
    expect(normalizeWording({ scope: null }, q).scope).toBeUndefined()
    const next = activityReducer({ activity: withQ(q), past: [] }, { type: 'UPDATE_QUESTION', id: 'c0', updates: { text: 'Which meal kit factor matters most to you when you choose?' } }).activity.questions[0]
    expect(next.scopeNote).toBeUndefined()
  })

  it('shows a Context for AI recommendation (not about length), applies its rewrite, and clears it when the context is edited', () => {
    const q = { ...blankQuestion('open-end'), id: 'o0', text: 'What made you start using a meal kit subscription?', followUps: 2, aiContext: 'Understand why.', contextNote: 'Name what to listen for: ‘Understand why’ doesn’t say what a good answer holds.', contextSuggestion: 'Listen for the main trigger and a concrete example; if the answer is vague or lacks either, probe for it.' }
    const f = evaluate(withQ(q)).findings.find((x) => x.rule === 'QLT-CTX')
    expect(f).toMatchObject({ impact: 'medium', fix: 'context', summary: 'Improve this question’s guidance for the AI moderator (in its settings).' })
    expect(f?.suggestion).toMatchObject({ field: 'context', value: q.contextSuggestion })
    // A long context is not flagged for its length any more.
    const long = { ...q, contextNote: undefined, contextSuggestion: undefined, aiContext: 'Listen for the reason, ' + 'a very detailed and long explanation of what matters '.repeat(4) }
    expect(evaluate(withQ(long)).findings.some((x) => x.rule === 'QLT-CTX' || x.rule === 'QLT-10')).toBe(false)
    const next = activityReducer({ activity: withQ(q), past: [] }, { type: 'UPDATE_QUESTION', id: 'o0', updates: { aiContext: 'Listen for the main trigger; probe if it is vague.' } }).activity.questions[0]
    expect(next.contextNote).toBeUndefined()
    expect(normalizeWording({ context: { note: 'Name what to listen for.', suggestion: 'Listen for X.' } }, q).context).toEqual({ note: 'Name what to listen for.', suggestion: 'Listen for X.' })
    expect(normalizeWording({ context: null }, q).context).toBeUndefined()
  })
})
