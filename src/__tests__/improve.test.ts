import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../ai/askJson', () => ({ askJson: vi.fn() }))
import { askJson } from '../ai/askJson'
import { improveContent } from '../ai/improve'
import { blankQuestion, seedActivity } from '../data/seed'
import type { Activity } from '../types'

const study = (): Activity => ({
  ...seedActivity(),
  method: 'ai-interview',
  goal: 'We want to know if people like the new facilities.',
  audienceDescription: 'US students who used the new facilities this semester.',
  welcome: 'Hi! A few questions about campus. Taking part is voluntary, answers are confidential and the call is recorded.',
  goodbye: 'Thanks!',
  learningObjectives: [
    { id: 'o1', text: 'Understand satisfaction.' },
    { id: 'o2', text: 'Identify improvements.' },
  ],
  questions: [
    { ...blankQuestion('open-end'), id: 'a', text: 'What do you like about the library, and what would you change?', aiContext: 'Listen for what drives satisfaction and probe for examples.' },
    { ...blankQuestion('select-one'), id: 'b', text: 'Which improvement matters most?', options: ['Longer hours', 'more seating', 'Better kit'], aiContext: 'Note the choice and probe for why.' },
  ],
  improvements: undefined,
})

beforeEach(() => {
  vi.mocked(askJson).mockReset()
})

describe('improveContent (model answers written by hand)', () => {
  it('improves what the researcher wrote, keeping the original and the reason', async () => {
    vi.mocked(askJson).mockResolvedValue({
      goal: { text: 'Understand how satisfied students are with the new campus facilities and which improvements matter most to them, so the university can prioritize its next investments in them.', reason: 'Starts with what to learn.' },
      objectives: { items: ['Understand how satisfied students are with each new facility.', 'Identify which improvements students would prioritize next.'], reason: 'Clearer aims.' },
      welcome: null,
      goodbye: null,
      questions: [
        { n: 1, text: 'What do you like most about the library?', options: null, reason: 'Asks one thing at a time.' },
        { n: 2, text: null, options: ['Longer hours', 'More seating', 'Better equipment'], reason: 'Consistent, plain options.' },
      ],
    } as never)
    const a = study()
    const out = await improveContent(a, { record: ['goal', 'objectives', 'q:a', 'q:b'], silent: [] })
    expect(out.questions[0].text).toBe('What do you like most about the library?')
    expect(out.questions[1].options).toEqual(['Longer hours', 'More seating', 'Better equipment'])
    expect(out.learningObjectives?.map((o) => o.id)).toEqual(['o1', 'o2'])
    expect(out.improvements?.['q:a:text']).toEqual({ original: 'What do you like about the library, and what would you change?', improved: 'What do you like most about the library?', reason: 'Asks one thing at a time.' })
    expect(out.improvements?.['q:b:options']?.original).toBe('Longer hours\nmore seating\nBetter kit')
    expect(out.improvements?.goal?.original).toBe(a.goal)
    expect(out.improvements?.objectives?.original).toBe('Understand satisfaction.\nIdentify improvements.')
  })

  it('writes what the AI wrote itself without keeping an original', async () => {
    vi.mocked(askJson).mockResolvedValue({ questions: [{ n: 1, text: 'What do you like most about the library?', options: null, reason: 'One question.' }] } as never)
    const out = await improveContent(study(), { record: [], silent: ['q:a'] })
    expect(out.questions[0].text).toBe('What do you like most about the library?')
    expect(out.improvements).toBeUndefined()
  })

  it('leaves a candidate that fails the checks as it was', async () => {
    vi.mocked(askJson).mockResolvedValue({
      goal: { text: 'Prove that students love the new facilities because they are amazing and obviously the best investment the university made in years, which we want to show.', reason: 'x' },
      questions: [{ n: 1, text: 'Do you like the library, and what would you change about it?', options: null, reason: 'x' }, { n: 2, text: null, options: ['Longer hours', 'Longer hours', 'x'], reason: 'x' }],
    } as never)
    const a = study()
    const out = await improveContent(a, { record: ['goal', 'q:a', 'q:b'], silent: [] })
    expect(out.goal).toBe(a.goal)
    // The candidate has more notes than the original (a yes/no opener on top of two questions in one): it is not used.
    expect(out.questions[0].text).toBe(a.questions[0].text)
    // Options that repeat are not used.
    expect(out.questions[1].options).toEqual(a.questions[1].options)
    expect(out.improvements).toBeUndefined()
  })

  it('does not change the number of options', async () => {
    vi.mocked(askJson).mockResolvedValue({ questions: [{ n: 2, text: null, options: ['Longer hours', 'More seating'], reason: 'x' }] } as never)
    expect((await improveContent(study(), { record: ['q:b'], silent: [] })).questions[1].options).toHaveLength(3)
  })

  it('keeps the first original when an improved text is improved again', async () => {
    vi.mocked(askJson).mockResolvedValueOnce({ questions: [{ n: 1, text: 'What do you like most about the library?', options: null, reason: 'One question.' }] } as never)
    const once = await improveContent(study(), { record: ['q:a'], silent: [] })
    vi.mocked(askJson).mockResolvedValueOnce({ questions: [{ n: 1, text: 'What do you value most about the library?', options: null, reason: 'Plainer.' }] } as never)
    const twice = await improveContent(once, { record: ['q:a'], silent: [] })
    expect(twice.improvements?.['q:a:text']).toMatchObject({ original: 'What do you like about the library, and what would you change?', improved: 'What do you value most about the library?' })
  })

  it('comes back unchanged when no model answers', async () => {
    vi.mocked(askJson).mockRejectedValue(new Error('daily_limit'))
    const a = study()
    expect(await improveContent(a, { record: ['goal', 'q:a'], silent: [] })).toBe(a)
  })
})
