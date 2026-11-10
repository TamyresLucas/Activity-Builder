import { afterEach, describe, expect, it, vi } from 'vitest'
import { bundleMarks, checkTexts, localMarks, replaceRange, studyNames, withoutNames, type Mark } from '../proofread'
import { blankQuestion, seedActivity } from '../data/seed'
import type { Activity } from '../types'

const wordsOf = (text: string) => localMarks(text).map((m) => text.slice(m.start, m.end))

describe('localMarks', () => {
  it('marks placeholder text', () => {
    const text = 'How satisfied are you with [brand] and {product}?'
    expect(wordsOf(text)).toEqual(['[brand]', '{product}'])
    expect(localMarks(text)[0].replacements).toEqual([''])
    expect(localMarks(text)[0].label).toBe('Placeholder text')
  })

  it('marks repeated punctuation and offers the single mark', () => {
    const text = 'Did you like it??? Tell me more.... Why,, though?'
    const marks = localMarks(text)
    expect(marks.map((m) => [text.slice(m.start, m.end), m.replacements[0]])).toEqual([['???', '?'], ['....', '...'], [',,', ',']])
    expect(wordsOf('Wait... what?')).toEqual([])
  })

  it('marks ALL CAPS runs, keeping the capital at the start of a sentence', () => {
    const marks = localMarks('WHAT DID YOU THINK of the delivery?')
    expect(marks).toHaveLength(1)
    expect(marks[0].replacements).toEqual(['What did you think'])
    const mid = localMarks('Tell me about THE LAST ORDER you made.')
    expect(mid[0].replacements).toEqual(['the last order'])
  })

  it('marks Title Case, but not a sentence with a few proper names', () => {
    const title = 'How Important Is Price When Choosing A Meal Kit Subscription?'
    expect(wordsOf(title)).toEqual(['Important', 'Is', 'Price', 'When', 'Choosing', 'A', 'Meal', 'Kit', 'Subscription'])
    expect(localMarks(title)[0].replacements).toEqual(['important'])
    expect(wordsOf('Tell me about Netflix Disney Hulu and what you watch.')).toEqual([])
    expect(wordsOf('How important is price when choosing a meal kit?')).toEqual([])
    // Still a title after one word has been fixed.
    expect(wordsOf('How important Is Price When Choosing A Meal Kit Subscription?')).toEqual(['Is', 'Price', 'When', 'Choosing', 'A', 'Meal', 'Kit', 'Subscription'])
    expect(wordsOf('Tell me about Netflix Disney Hulu.')).toEqual([])
  })

  it('marks a question that starts in lowercase', () => {
    const marks = localMarks('tell me about your last order.')
    expect(marks).toHaveLength(1)
    expect(marks[0].replacements).toEqual(['Tell'])
    expect(wordsOf('iPhone use')).toEqual(['iPhone'])
  })

  it('marks a sentence that ends on a word that cannot end one, as left over after a placeholder is removed', () => {
    const text = 'Thanks for joining the study. We will ask you about your experience with.'
    const marks = localMarks(text)
    expect(marks.map((m) => [text.slice(m.start, m.end), m.label, m.replacements])).toEqual([['with', 'Incomplete sentence', ['']]])
    expect(replaceRange(text, marks[0].start, marks[0].end, '')).toBe('Thanks for joining the study. We will ask you about your experience.')
    // The removal that leaves it: the placeholder itself is marked first, the dangling word only appears once it is gone.
    const before = 'We will ask you about your experience with [brand].'
    expect(wordsOf(before)).toEqual(['[brand]'])
    const placeholder = localMarks(before)[0]
    expect(wordsOf(replaceRange(before, placeholder.start, placeholder.end, ''))).toEqual(['with'])
  })

  it('does not mark sentences that end properly, questions, ellipses or short labels', () => {
    expect(wordsOf('We will ask you about your experience.')).toEqual([])
    expect(wordsOf('What do you use it for?')).toEqual([])
    expect(wordsOf('Tell me what you think...')).toEqual([])
    expect(wordsOf('Of the')).toEqual([])
    expect(wordsOf('Other')).toEqual([])
  })

  it('marks the word that needs a comma: after an introductory word or phrase, and before please after an opening If clause', () => {
    const fix = (text: string) => localMarks(text).filter((m) => m.label === 'Punctuation').map((m) => [text.slice(m.start, m.end), m.replacements[0]])
    expect(fix('However we will ask you about your experience.')).toEqual([['However', 'However,']])
    expect(fix('Thanks for joining. In addition we would like to know more.')).toEqual([['addition', 'addition,']])
    expect(fix('If you like it please tell us why.')).toEqual([['it', 'it,']])
    expect(fix('However, we will ask you.')).toEqual([])
    expect(fix('Please tell us why.')).toEqual([])
    expect(fix('We will first ask about price.')).toEqual([])
    // Words that can start a sentence without being introductory.
    expect(fix('Next time you order, tell us. First impressions matter. Overall satisfaction counts.')).toEqual([])
    expect(fix('If you like it, please tell us why.')).toEqual([])
  })

  it('marks extra spaces together with the word before and after them, with the fix that puts one space', () => {
    const text = 'Why did you  leave'
    const marks = localMarks(text)
    expect(marks.map((m) => [text.slice(m.start, m.end), m.replacements[0]])).toEqual([['you  leave', 'you leave']])
    expect(replaceRange(text, marks[0].start, marks[0].end, marks[0].replacements[0])).toBe('Why did you leave')
  })

  it('marks a question without its question mark, for question texts only', () => {
    const q = (text: string) => localMarks(text, { question: true }).map((m) => [text.slice(m.start, m.end), m.replacements[0]])
    expect(q('Why did you leave')).toEqual([['leave', 'leave?']])
    expect(q('Why did you leave.')).toEqual([['.', '?']])
    expect(q('Why did you leave?')).toEqual([])
    expect(q('Tell me about a time you left.')).toEqual([])
    expect(localMarks('Do nothing')).toEqual([])
  })

  it('may return marks that overlap, which bundleMarks then combines', () => {
    const text = 'WHAT DID YOU THINK OF [brand]??'
    const marks = bundleMarks(text, localMarks(text))
    for (let i = 1; i < marks.length; i++) expect(marks[i].start).toBeGreaterThanOrEqual(marks[i - 1].end)
  })
})

describe('replaceRange', () => {
  it('replaces a range', () => {
    expect(replaceRange('I ordred a kit', 2, 8, 'ordered')).toBe('I ordered a kit')
  })

  it('removing a range closes the gap it leaves', () => {
    const text = 'How satisfied are you with [brand] delivery?'
    expect(replaceRange(text, 27, 34, '')).toBe('How satisfied are you with delivery?')
    const end = 'Tell me about your delivery from [brand]?'
    expect(replaceRange(end, 33, 40, '')).toBe('Tell me about your delivery from?')
  })
})

describe('bundleMarks', () => {
  const typo = (start: number, end: number, ...replacements: string[]): Mark => ({ start, end, message: 'Possible spelling mistake found.', replacements })

  it('leaves marks that touch nothing as they are', () => {
    const marks = [typo(0, 3, 'abc'), typo(10, 13, 'xyz')]
    expect(bundleMarks('abc ........ xyc', marks)).toEqual(marks)
  })

  it('bundles a typo in a word that is also in Title Case, and the Title Case words next to it, into one mark with the combined fix', () => {
    const text = 'How Importnt Is Price When Choosing A Meal Kit Subscription?'
    const bundled = bundleMarks(text, [...localMarks(text), typo(4, 12, 'Important')])
    expect(bundled).toHaveLength(1)
    expect(bundled[0].label).toBe('Sentence case · Possible typo')
    expect(replaceRange(text, bundled[0].start, bundled[0].end, bundled[0].replacements[0])).toBe('How important is price when choosing a meal kit subscription?')
  })

  it('offers the combined fix and each single fix when one word has several problems', () => {
    const text = 'Is Importnt, really'
    const bundled = bundleMarks(text, [{ start: 3, end: 11, message: '', label: 'Sentence case', replacements: ['importnt'] }, typo(3, 11, 'Important')])
    expect(bundled).toHaveLength(1)
    expect(bundled[0].replacements).toEqual(['important', 'importnt', 'Important'])
  })

  it('combines marks over different ranges into their union, with each fix written out in full', () => {
    const text = 'WHAT DID YOU THINK'
    const bundled = bundleMarks(text, [typo(5, 8, 'dig'), { start: 0, end: 18, message: '', label: 'Sentence case', replacements: ['What did you think'] }])
    expect(bundled).toHaveLength(1)
    expect(bundled[0]).toMatchObject({ start: 0, end: 18 })
    expect(bundled[0].replacements).toEqual(['What did you think', 'WHAT dig YOU THINK'])
  })

  const texts = (text: string, marks: Mark[]) => bundleMarks(text, marks).map((m) => text.slice(m.start, m.end))

  it('makes marked words side by side one continuous mark with the combined fix', () => {
    const text = 'I ordred a speling mistake'
    const bundled = bundleMarks(text, [typo(2, 8, 'ordered'), typo(11, 18, 'spelling')])
    expect(bundled).toHaveLength(2)
    const adjacent = 'The ordred speling mistake'
    const one = bundleMarks(adjacent, [typo(4, 10, 'ordered'), typo(11, 18, 'spelling')])
    expect(one).toHaveLength(1)
    expect(adjacent.slice(one[0].start, one[0].end)).toBe('ordred speling')
    expect(one[0].replacements).toEqual(['ordered spelling'])
  })

  it('keeps marked words apart when punctuation sits between them', () => {
    const text = 'Your ordred, speling mistake'
    expect(texts(text, [typo(5, 11, 'ordered'), typo(13, 20, 'spelling')])).toEqual(['ordred', 'speling'])
  })

  it('joins a repeated-punctuation problem to the marked word just before it, but not the word after it', () => {
    const text = 'Was it delvery?? Importnt thing'
    const marks: Mark[] = [typo(7, 14, 'delivery'), { start: 14, end: 16, message: '', label: 'Repeated punctuation', replacements: ['?'] }, typo(17, 25, 'Important')]
    const bundled = bundleMarks(text, marks)
    expect(bundled.map((m) => text.slice(m.start, m.end))).toEqual(['delvery??', 'Importnt'])
    expect(bundled[0].replacements).toEqual(['delivery?'])
    expect(bundled[0].label).toBe('Possible typo · Repeated punctuation')
  })

  it('bundles a whole Title Case run into one mark that fixes the lot', () => {
    const text = 'How Important Is Price When Choosing A Meal Kit Subscription?'
    const bundled = bundleMarks(text, localMarks(text))
    expect(bundled).toHaveLength(1)
    expect(text.slice(bundled[0].start, bundled[0].end)).toBe('Important Is Price When Choosing A Meal Kit Subscription')
    expect(replaceRange(text, bundled[0].start, bundled[0].end, bundled[0].replacements[0])).toBe('How important is price when choosing a meal kit subscription?')
  })

  it('closes the gap when a removed placeholder sits next to a typo', () => {
    const text = 'Rate [brand] delvery please'
    const marks: Mark[] = [{ start: 5, end: 12, message: '', label: 'Placeholder text', replacements: [''] }, typo(13, 20, 'delivery')]
    const bundled = bundleMarks(text, marks)
    expect(bundled).toHaveLength(1)
    expect(replaceRange(text, bundled[0].start, bundled[0].end, bundled[0].replacements[0])).toBe('Rate delivery please')
  })
})

describe('extra spaces and the words around them', () => {
  const text = 'Thanks  for taking  part. Your feedback will help us. TBD'

  it('are one continuous mark up to the next punctuation, with one fix; a placeholder after punctuation stays apart', () => {
    const bundled = bundleMarks(text, localMarks(text))
    expect(bundled.map((m) => text.slice(m.start, m.end))).toEqual(['Thanks  for taking  part', 'TBD'])
    expect(bundled[0].replacements).toEqual(['Thanks for taking part'])
    expect(replaceRange(text, bundled[0].start, bundled[0].end, bundled[0].replacements[0])).toBe('Thanks for taking part. Your feedback will help us. TBD')
  })

  it('stay apart when punctuation sits between them', () => {
    const t = 'Thanks  for joining, and  welcome.'
    expect(bundleMarks(t, localMarks(t)).map((m) => t.slice(m.start, m.end))).toEqual(['Thanks  for', 'and  welcome'])
  })

  it('close the spaces together with another fix in the same words', () => {
    const t = 'We ordred  it'
    const bundled = bundleMarks(t, [...localMarks(t), { start: 3, end: 9, message: '', replacements: ['ordered'] }])
    expect(bundled).toHaveLength(1)
    expect(bundled[0].replacements[0]).toBe('ordered it')
    expect(replaceRange(t, bundled[0].start, bundled[0].end, bundled[0].replacements[0])).toBe('We ordered it')
  })
})

/** What LanguageTool answers for "We was late. Buy a apple. Teh end." (offsets in the one text the checker sends). */
const answer = {
  matches: [
    { offset: 3, length: 3, message: 'Use a first-person plural verb with ‘we’.', replacements: [{ value: 'were' }], rule: { id: 'PERS_PRONOUN_AGREEMENT', category: { id: 'GRAMMAR' } } },
    { offset: 17, length: 1, message: 'Use “an” instead of ‘a’.', replacements: [{ value: 'an' }], rule: { id: 'EN_A_VS_AN', category: { id: 'MISC' } } },
    { offset: 26, length: 3, message: 'Possible spelling mistake found.', replacements: [{ value: 'The' }], rule: { id: 'MORFOLOGIK_RULE_EN_US', category: { id: 'TYPOS' } } },
    { offset: 0, length: 2, message: 'Style: wordy.', replacements: [{ value: 'x' }], rule: { id: 'STYLE_RULE', category: { id: 'STYLE' } } },
  ],
}

describe('grammar marks', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('underlines grammar mistakes and typos (with a Grammar label), not style advice', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, status: 200, json: async () => answer })))
    const marks = (await checkTexts([{ key: 'q', text: 'We was late. Buy a apple. Teh end.' }], 'en-US')).q
    expect(marks.map((m) => [m.start, m.label, m.replacements[0]])).toEqual([
      [3, 'Grammar', 'were'],
      [17, 'Grammar', 'an'],
      [26, undefined, 'The'],
    ])
  })
})

describe('names the study uses are not typos (Brand Perception test, 2026-11-10)', () => {
  const study = (over: Partial<Activity> = {}): Activity => ({
    ...seedActivity(),
    name: 'Bank brand study',
    goal: 'Understand how people see Northwind Bank compared with other banks.',
    questions: [
      { ...blankQuestion('open-end'), id: 'a', text: 'What comes to mind when you think of Northwind Bank?' },
      { ...blankQuestion('open-end'), id: 'b', text: 'How much do you trust Northwnd with your money?' },
    ],
    ...over,
  })
  it('takes a capitalised word written the same way in two texts, or in the study name, as a name', () => {
    const names = studyNames(study())
    expect(names.has('Northwind')).toBe(true)
    expect(names.has('Northwnd')).toBe(false)
    expect(studyNames(study({ name: 'Zorblax launch' })).has('Zorblax')).toBe(true)
  })
  it('drops typo marks on a name but keeps a misspelling of it and grammar marks on the same word', () => {
    const text = 'How much do you trust Northwind or Northwnd?'
    const at = (w: string) => ({ start: text.indexOf(w), end: text.indexOf(w) + w.length })
    const marks: Mark[] = [
      { ...at('Northwind'), message: 'typo', replacements: ['Northward'] },
      { ...at('Northwnd'), message: 'typo', replacements: ['Northwind'] },
      { ...at('Northwind'), message: 'grammar', label: 'Grammar', replacements: [] },
    ]
    const kept = withoutNames(text, marks, studyNames(study()))
    expect(kept.map((m) => [text.slice(m.start, m.end), m.label ?? 'typo'])).toEqual([['Northwnd', 'typo'], ['Northwind', 'Grammar']])
  })
})
