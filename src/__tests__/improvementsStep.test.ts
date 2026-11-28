import { describe, expect, it } from 'vitest'
import { chosenIds, parseImprovementReply, suggestionsText } from '../intake/improvements'
import { improveWho } from '../intake/improvePlan'
import { buildActivity, type Proposal } from '../ai/intake'
import type { SuggestedChange } from '../types'

const change = (n: number, over: Partial<SuggestedChange> = {}): SuggestedChange => ({ id: `s${n}`, key: `q:${n}:text`, label: `Question ${n}`, original: `Old ${n}`, improved: `New ${n}`, reason: 'Clearer.', size: 'major', ...over })

describe('the answer to "as written, or with these improvements"', () => {
  it.each([
    ['Build as written', { kind: 'asWritten' }],
    ['Build with these improvements', { kind: 'all' }],
    ['as written please', { kind: 'asWritten' }],
    ['keep them as I wrote them', { kind: 'asWritten' }],
    ["don't change anything", { kind: 'asWritten' }],
    ['none', { kind: 'asWritten' }],
    ['all', { kind: 'all' }],
    ['yes, apply them', { kind: 'all' }],
    ['go ahead', { kind: 'all' }],
    ['only 1 and 3', { kind: 'some', numbers: [1, 3] }],
    ['just the first two', { kind: 'some', numbers: [1] }],
    ['1, 2', { kind: 'some', numbers: [1, 2] }],
    ['apply the second', { kind: 'some', numbers: [2] }],
    ['all except 2', { kind: 'some', numbers: [1, 3] }],
    ['everything but 1 and 3', { kind: 'some', numbers: [2] }],
    ['skip 1, 2 and 3', { kind: 'asWritten' }],
  ])('%s', (text, expected) => {
    expect(parseImprovementReply(text, 3)).toEqual(expected)
  })
  it('is null for something else, or an improvement that is not in the list', () => {
    expect(parseImprovementReply('what is a learning objective?', 3)).toBeNull()
    expect(parseImprovementReply('only 4', 3)).toBeNull()
    expect(parseImprovementReply('only 0', 3)).toBeNull()
    expect(parseImprovementReply('   ', 3)).toBeNull()
  })
  it('maps a choice to the improvements it keeps', () => {
    const list = [change(1), change(2), change(3)]
    expect(chosenIds({ kind: 'all' }, list)).toBeUndefined()
    expect(chosenIds({ kind: 'asWritten' }, list)).toEqual([])
    expect(chosenIds({ kind: 'some', numbers: [1, 3] }, list)).toEqual(['s1', 's3'])
  })
})

describe('the improvements as the AI says them', () => {
  it('numbers them, shows before and after, and asks before building', () => {
    const text = suggestionsText([change(1, { size: 'minor' }), change(2)])
    expect(text).toContain('I reviewed what you wrote and have 2 suggestions')
    expect(text).toContain('1. Question 1 (small fix)\n   Now: Old 1\n   Suggested: New 1')
    expect(text).toContain('2. Question 2\n')
    expect(text).toContain('as written, or with these improvements')
    expect(text).toContain('“only 1 and 3”')
    expect(suggestionsText([change(1)])).toContain('a suggestion')
  })
})

const proposal = (over: Partial<Proposal> = {}): Proposal => ({
  name: 'Meal kit',
  goal: 'Understand why subscribers cancel.',
  audience: 'US adults.',
  objectives: ['Understand what triggers cancellation.', 'Identify what would bring them back.'],
  questions: [{ text: 'Why did you cancel?', kind: 'open-end' }, { text: 'What would bring you back?', kind: 'open-end' }],
  settings: {},
  intro: '',
  outro: '',
  clarifications: [],
  welcome: 'Hello friend, thanks for joining.',
  ...over,
})

describe('what improve-content is asked to look at when a study is created', () => {
  const study = (p: Proposal) => buildActivity(p, 'ai-interview', 'P')
  it('Manual: everything the researcher brought is only suggested, what the AI wrote is written', () => {
    const p = proposal({ inferredBrief: true, inferredFields: ['objectives'] })
    const a = study(p)
    const who = improveWho(a, p, 'Here are my questions.', 'as-written', false)
    expect(who.silent).toEqual(['objectives'])
    expect(who.record).toEqual([])
    expect(who.suggest).toEqual(['goal', ...a.questions.map((q) => `q:${q.id}`), 'welcome'])
  })
  it('Auto: what the researcher brought is improved and recorded', () => {
    const p = proposal()
    const who = improveWho(study(p), p, '', 'review', false)
    expect(who.suggest).toEqual([])
    expect(who.record).toContain('goal')
    expect(who.record).toContain('welcome')
  })
  it('suggests nothing when they said to build as written, or when the study came from a template', () => {
    const p = proposal()
    expect(improveWho(study(p), p, 'Build them exactly as written.', 'as-written', false).suggest).toEqual([])
    expect(improveWho(study(p), proposal({ asWritten: true }), '', 'as-written', false).suggest).toEqual([])
    const blank = proposal({ questions: [] })
    const who = improveWho(study(blank), blank, '', 'as-written', true)
    expect(who.suggest).toEqual([])
    expect(who.record).toEqual([])
  })
  it('does not review again the questions the AI drafted in the chat, only the researcher\'s own', () => {
    const p = proposal({ questions: [{ text: 'Why did you cancel?', kind: 'open-end' }, { text: 'What would bring you back?', kind: 'open-end', byAssistant: true }] })
    const a = study(p)
    const who = improveWho(a, p, 'Draft the questions.', 'as-written', false)
    expect(who.suggest).toContain(`q:${a.questions[0].id}`)
    expect([...who.suggest!, ...who.record, ...who.silent]).not.toContain(`q:${a.questions[1].id}`)
    const auto = improveWho(a, p, '', 'review', false)
    expect([...auto.suggest!, ...auto.record, ...auto.silent]).not.toContain(`q:${a.questions[1].id}`)
  })
  it('treats objectives picked from the AI\'s draft as the AI\'s: written, not suggested', () => {
    const p = proposal({ objectivesPicked: true })
    const who = improveWho(study(p), p, '', 'as-written', false)
    expect(who.silent).toContain('objectives')
    expect(who.suggest).not.toContain('objectives')
  })
  it('never leaves fewer than two learning objectives: the AI writes the others', () => {
    const p = proposal({ objectives: ['Understand what triggers cancellation.'] })
    expect(improveWho(study(p), p, '', 'as-written', false).silent).toContain('objectives')
  })
})

describe('the cut for a stated length is a section of the review (Tamy, 2026-11-28)', () => {
  const cut = { minutes: 5, estimate: 17, after: 5, questions: [{ number: 4, text: 'What is your role?' }, { number: 9, text: 'Anything else?' }] }
  it('heads it with how many go and the length, says why, and lists each question', async () => {
    const { cutHeading, cutLines, improvementsPreview } = await import('../intake/improvements')
    expect(cutHeading(cut)).toBe('Remove 2 questions to fit a 5-minute interview')
    const { why, lines } = cutLines(cut, 11)
    expect(why).toContain('You asked for a 5-minute interview, and your 11 questions take about 17 minutes')
    expect(lines).toEqual(['Question 4: “What is your role?”', 'Question 9: “Anything else?”'])
    const text = improvementsPreview([], 11, { missing: [], offTopic: [], cut })
    expect(text).toContain('Remove 2 questions to fit a 5-minute interview')
    expect(text).toContain('Keep Improve my questions on to make these changes')
  })
})

describe('chooseCut picks what goes for a stated length (Tamy, 2026-11-28)', () => {
  const topics = [
    'Explore students’ and faculty members’ overall experiences of the renovated classrooms.',
    'Understand their experiences with the furniture, audiovisual equipment and room temperature.',
    'Identify how the renovated spaces affect teaching and learning.',
    'Identify problems users encounter in the renovated classrooms.',
    'Explore which changes users would prioritize for future renovations.',
  ].map((text, i) => ({ id: `o${i + 1}`, text }))
  const questions = [
    'How would you describe the new classrooms overall?',
    'What do you think of the new furniture?',
    'How well does the audiovisual equipment work for you?',
    'How comfortable is the temperature in the rooms?',
    'How has the space changed the way you teach or learn?',
    'What problems have you run into in the renovated rooms?',
    'What would you change about the renovated spaces?',
    'What should we prioritize in future renovations?',
  ].map((text, i) => ({ id: `q${i + 1}`, text }))
  const minutes = (qs: unknown[]) => qs.length * 2
  it('takes from the most crowded topic first, so each topic keeps a question as long as the length allows', async () => {
    const { chooseCut } = await import('../intake/improvements')
    const roomy = chooseCut(questions, () => true, topics, () => undefined, minutes, 10)!
    // 5 questions fit: one per topic.
    expect(roomy.kept).toHaveLength(5)
    expect(roomy.covered).toBe(5)
    expect(roomy.kept.map((q) => q.id)).toContain('q1')
    expect(roomy.kept.filter((q) => ['q2', 'q3', 'q4'].includes(q.id))).toHaveLength(1)
  })
  it('loses whole topics only when the length leaves no room, and says how many are left', async () => {
    const { chooseCut } = await import('../intake/improvements')
    const tight = chooseCut(questions, () => true, topics, () => undefined, minutes, 5)!
    expect(tight.kept).toHaveLength(2)
    expect(tight.covered).toBe(2)
    expect(chooseCut(questions, () => true, topics, () => undefined, minutes, 16)).toBeNull()
  })
})
