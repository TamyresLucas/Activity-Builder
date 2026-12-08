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
    { ...blankQuestion('open-end'), id: 'a', text: 'Tell me what you think about the library in general.', aiContext: 'Listen for what drives satisfaction and probe for examples.' },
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
      goal: { text: 'Understand how satisfied students are with the new campus facilities and which improvements matter most to them, so the university can prioritize its next investments in them.', size: 'minor', reason: 'Starts with what to learn.' },
      objectives: { items: ['Understand how satisfied students are with each new facility.', 'Identify which improvements students would prioritize next.'], size: 'minor', reason: 'Clearer aims.' },
      welcome: null,
      goodbye: null,
      questions: [
        { n: 1, text: 'What do you like most about the library?', options: null, size: 'minor', reason: 'More focused.' },
        { n: 2, text: null, options: ['Longer hours', 'More seating', 'Better equipment'], size: 'minor', reason: 'Consistent, plain options.' },
      ],
    } as never)
    const a = study()
    const out = await improveContent(a, { record: ['goal', 'objectives', 'q:a', 'q:b'], silent: [] })
    expect(out.questions[0].text).toBe('What do you like most about the library?')
    expect(out.questions[1].options).toEqual(['Longer hours', 'More seating', 'Better equipment'])
    expect(out.learningObjectives?.map((o) => o.id)).toEqual(['o1', 'o2'])
    expect(out.improvements?.['q:a:text']).toEqual({ original: 'Tell me what you think about the library in general.', improved: 'What do you like most about the library?', reason: 'More focused.' })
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

  it('takes a list with an option dropped or added, by its size, but never fewer than two options', async () => {
    // Dropping an option, marked minor, is applied to the researcher's question and recorded.
    vi.mocked(askJson).mockResolvedValue({ questions: [{ n: 2, text: null, options: ['Longer hours', 'More seating'], size: 'minor', reason: 'x' }] } as never)
    const dropped = await improveContent(study(), { record: ['q:b'], silent: [] })
    expect(dropped.questions[1].options).toEqual(['Longer hours', 'More seating'])
    expect(dropped.improvements?.['q:b:options']?.original).toBe('Longer hours\nmore seating\nBetter kit')
    // An added option with no size is major: it waits for the researcher, and the question stays as written.
    vi.mocked(askJson).mockResolvedValue({ questions: [{ n: 2, text: null, options: ['Longer hours', 'More seating', 'Better kit', 'Quieter areas'], reason: 'x' }] } as never)
    const added = await improveContent(study(), { record: ['q:b'], silent: [] })
    expect(added.questions[1].options).toHaveLength(3)
    expect(added.suggestedChanges?.[0]?.improved).toBe('Longer hours\nMore seating\nBetter kit\nQuieter areas')
    // One option is not a choice question.
    vi.mocked(askJson).mockResolvedValue({ questions: [{ n: 2, text: null, options: ['Longer hours'], size: 'minor', reason: 'x' }] } as never)
    expect((await improveContent(study(), { record: ['q:b'], silent: [] })).questions[1].options).toHaveLength(3)
  })

  it('keeps the first original when an improved text is improved again', async () => {
    vi.mocked(askJson).mockResolvedValueOnce({ questions: [{ n: 1, text: 'What do you like most about the library?', options: null, size: 'minor', reason: 'One question.' }] } as never)
    const once = await improveContent(study(), { record: ['q:a'], silent: [] })
    vi.mocked(askJson).mockResolvedValueOnce({ questions: [{ n: 1, text: 'What do you value most about the library?', options: null, size: 'minor', reason: 'Plainer.' }] } as never)
    const twice = await improveContent(once, { record: ['q:a'], silent: [] })
    expect(twice.improvements?.['q:a:text']).toMatchObject({ original: 'Tell me what you think about the library in general.', improved: 'What do you value most about the library?' })
  })

  it('comes back unchanged when no model answers', async () => {
    vi.mocked(askJson).mockRejectedValue(new Error('daily_limit'))
    const a = study()
    expect(await improveContent(a, { record: ['goal', 'q:a'], silent: [] })).toBe(a)
  })
})

describe('Auto leaves nothing for the notes even when the first answer improves nothing', () => {
  it('rewrites a yes/no question, adds the why to the goal and the missing objective', async () => {
    const a: Activity = {
      ...study(),
      goal: 'I want to learn if my customers enrolled in the last 3 months are happy with the internet service we provide',
      learningObjectives: [{ id: 'o1', text: 'Evaluate overall customer satisfaction with the internet service among recently enrolled users.' }],
      questions: [{ ...blankQuestion('open-end'), id: 'a', text: 'Has there been a point where you considered switching to a competitor?', aiContext: 'Listen for the trigger and probe for examples.', followUps: 2, objectiveId: 'o1' }],
    }
    vi.mocked(askJson).mockImplementation((async (system: string) => {
      if (system.startsWith('You improve the wording')) return { goal: null, objectives: null, welcome: null, goodbye: null, questions: [{ n: 1, text: null, options: null, reason: '' }] }
      if (system.includes('RESEARCH GOAL CHECKLIST') || system.includes('checklist')) return { goal: { practice: 'G2', note: 'Say why the findings matter. State the decision.', suggestion: 'Understand whether customers who enrolled in the last 3 months are happy with our internet service and what shapes their satisfaction, so we can decide what to improve to keep them.' }, audience: null }
      if (system.startsWith('You fix the wording')) return { fixes: [{ n: 1, text: 'What, if anything, has made you consider switching to a competitor?', reason: 'Opens with What, not a yes/no verb.' }] }
      if (system.includes('write the learning objectives')) return { objectives: ['Understand how satisfied recently enrolled customers are with the internet service.', 'Identify what would make them consider switching to a competitor.'], links: [1] }
      throw new Error(`unexpected prompt: ${system.slice(0, 60)}`)
    }) as never)
    const out = await improveContent(a, { record: ['goal', 'q:a'], silent: ['objectives'] })
    expect(out.goal).toContain('so we can decide what to improve')
    expect(out.improvements?.goal?.original).toBe(a.goal)
    expect(out.questions[0].text).toBe('What, if anything, has made you consider switching to a competitor?')
    expect(out.improvements?.['q:a:text']?.original).toBe('Has there been a point where you considered switching to a competitor?')
    expect(out.learningObjectives).toHaveLength(2)
    expect(out.questions[0].objectiveId).toBe(out.learningObjectives![0].id)
    // The objectives the AI wrote itself carry no original to go back to.
    expect(out.improvements?.objectives).toBeUndefined()
  })
})

describe('brief-review at creation is skipped only for a goal the AI wrote and the researcher has not edited', () => {
  const slugs = () => vi.mocked(askJson).mock.calls.map((c) => (c[4] as { slug?: string } | undefined)?.slug)
  const answer = () => vi.mocked(askJson).mockResolvedValue({ goal: null, objectives: null, welcome: null, goodbye: null, questions: [] } as never)

  it('skips it while the goal is still exactly what the AI wrote', async () => {
    answer()
    const a = study()
    await improveContent({ ...a, aiGoal: a.goal }, { record: [], silent: ['goal'] })
    expect(slugs()).not.toContain('brief-review')
  })
  it('runs it for a goal the researcher typed (no AI goal), and for an AI goal they edited', async () => {
    answer()
    await improveContent(study(), { record: ['goal'], silent: [] })
    expect(slugs()).toContain('brief-review')
    vi.mocked(askJson).mockClear()
    answer()
    const a = study()
    await improveContent({ ...a, aiGoal: 'What the AI wrote.' }, { record: [], silent: ['goal'] })
    expect(slugs()).toContain('brief-review')
  })
})

describe('a question that asks two things keeps both (Tamy, 2026-11-10)', () => {
  const two = (text: string, kind: 'open-end' | 'select-one' = 'open-end'): Activity => ({ ...study(), questions: [{ ...blankQuestion(kind), id: 'a', text, aiContext: 'Listen for what drives satisfaction.' }] })

  it('is split in two by rules when the model cut it to one (the live test of 2026-11-10)', async () => {
    vi.mocked(askJson).mockResolvedValue({ questions: [{ n: 1, text: 'What made you cancel?', options: null, size: 'major', reason: 'Asks one thing at a time.' }] } as never)
    const out = await improveContent(two('What made you cancel and what would bring you back?'), { record: [], silent: [], suggest: ['q:a'] })
    expect(out.questions[0].text).toBe('What made you cancel and what would bring you back?')
    expect(out.suggestedChanges).toHaveLength(1)
    expect(out.suggestedChanges?.[0]).toMatchObject({ key: 'split:a', improved: 'What made you cancel?\nWhat would bring you back?', size: 'major' })
  })

  it('keeps the main question and the rest as probes when it holds several questions', async () => {
    vi.mocked(askJson).mockResolvedValue({ questions: [{ n: 1, text: 'Where did you shop last?', options: null, size: 'major', reason: 'One question.' }] } as never)
    const out = await improveContent(two('Where did you shop last? Who did you go with?'), { record: [], silent: [], suggest: ['q:a'] })
    expect(out.suggestedChanges?.[0]).toMatchObject({ key: 'q:a:focus', improved: 'Where did you shop last?', probe: 'Who did you go with?' })
  })

  it('leaves a question with a waiting split to the researcher: the repair request does not rewrite it', async () => {
    vi.mocked(askJson)
      .mockResolvedValueOnce({ questions: [{ n: 1, text: 'What made you cancel?', options: null, size: 'major', reason: 'One question.' }] } as never)
      .mockResolvedValueOnce({ fixes: [{ n: 1, text: 'How do your reasons for cancelling relate to what might bring you back?', reason: 'One question.' }] } as never)
    const out = await improveContent(two('What made you cancel and what would bring you back?'), { record: [], silent: [], suggest: ['q:a'] })
    expect(out.questions[0].text).toBe('What made you cancel and what would bring you back?')
    expect(out.suggestedChanges?.[0].key).toBe('split:a')
  })

  it('takes the model’s split when the rules cannot tell where the second question starts', async () => {
    vi.mocked(askJson).mockResolvedValue({ questions: [{ n: 1, text: null, split: ['What do you like most about the price?', 'What do you like most about the delivery?'], options: null, size: 'major', reason: 'Asks one thing at a time.' }] } as never)
    const out = await improveContent(two('What do you think about the price and the delivery?'), { record: [], silent: [], suggest: ['q:a'] })
    expect(out.suggestedChanges?.[0]).toMatchObject({ key: 'split:a', improved: 'What do you like most about the price?\nWhat do you like most about the delivery?' })
  })

  it('does not use a rewrite that drops one of the two when there is no split', async () => {
    vi.mocked(askJson).mockResolvedValue({ questions: [{ n: 1, text: 'What do you think about the price?', options: null, size: 'minor', reason: 'One question.' }] } as never)
    const out = await improveContent(two('What do you think about the price and the delivery?'), { record: ['q:a'], silent: [] })
    expect(out.questions[0].text).toBe('What do you think about the price and the delivery?')
    expect(out.suggestedChanges ?? []).toHaveLength(0)
  })

  it('still lets a rewrite drop a short "… and why?" (the moderator probes the why)', async () => {
    vi.mocked(askJson).mockResolvedValue({ questions: [{ n: 1, text: 'What do you like most about the library?', options: null, size: 'minor', reason: 'The moderator probes the why.' }] } as never)
    const out = await improveContent(two('What do you like most about the library and why?'), { record: ['q:a'], silent: [] })
    expect(out.questions[0].text).toBe('What do you like most about the library?')
  })
})

describe('the researcher\'s guidance for the AI moderator (Tamy, with Lev, 2026-12-08)', () => {
  it('is sent with its open-ended question, and a better one waits as a suggested change', async () => {
    vi.mocked(askJson).mockResolvedValue({ goal: null, objectives: null, welcome: null, goodbye: null, combine: [], questions: [{ n: 1, text: null, options: null, guidance: 'Listen for what drives satisfaction; ask for one recent visit as an example, without suggesting reasons.', guidance_reason: 'Names an example to ask for.', reason: 'x', size: 'minor' }] })
    const a = study()
    const out = await improveContent(a, { record: ['q:a'], silent: [] })
    const sent = JSON.stringify(vi.mocked(askJson).mock.calls[0][1])
    expect(sent).toContain('Listen for what drives satisfaction and probe for examples.')
    const change = out.suggestedChanges?.find((c) => c.key === 'q:a:guidance')
    expect(change).toMatchObject({ original: a.questions[0].aiContext, size: 'major', reason: 'Names an example to ask for.' })
    expect(out.questions[0].aiContext).toBe(a.questions[0].aiContext)
    const { applySuggestions } = await import('../suggestions')
    expect(applySuggestions(out).activity.questions[0].aiContext).toMatch(/one recent visit/)
  })

  it('does not send guidance the AI wrote itself', async () => {
    vi.mocked(askJson).mockResolvedValue({ questions: [] })
    const a = study()
    a.questions[0] = { ...a.questions[0], inferred: ['aiContext'] }
    await improveContent(a, { record: ['q:a'], silent: [] })
    expect(JSON.stringify(vi.mocked(askJson).mock.calls[0][1])).not.toContain('"guidance"')
  })
})
