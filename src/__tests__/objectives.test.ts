import { beforeEach, describe, expect, it, vi } from 'vitest'

const askJson = vi.fn()
vi.mock('../ai/askJson', () => ({ askJson: (...args: unknown[]) => askJson(...args) }))

import { buildActivity, cleanObjectives, inferFromDocument, type Proposal } from '../ai/intake'
import { fixWithAI } from '../ai/fix'
import { createToolRunner, serializeActivity } from '../ai/tools'
import { coverageKey, reviewCoverage, reviewRepeats, wordingPrompt } from '../ai/wording'
import { blankQuestion, seedActivity } from '../data/seed'
import { extractObjectives, parseObjectiveList } from '../intake/system'
import { allFindings } from '../quality/evaluate'
import { reasonOf } from '../quality/rules/quality'
import { groupByComponent } from '../components/FeedbackList'
import { activityReducer } from '../state/activityReducer'
import type { Activity, Question } from '../types'

const q = (id: string, over: Partial<Question> = {}): Question => ({ ...blankQuestion('open-end'), id, text: `Tell me about the topic called ${id} please?`, aiContext: 'Understand what stood out to them.', ...over })
const study = (over: Partial<Activity> = {}): Activity => ({
  ...seedActivity(),
  learningObjectives: [
    { id: 'o1', text: 'Understand what led them to sign up.' },
    { id: 'o2', text: 'Identify what keeps them subscribed.' },
  ],
  questions: [q('a', { objectiveId: 'o1' }), q('b', { objectiveId: 'o1' }), q('c', { objectiveId: 'o2' })],
  ...over,
})
const rules = (a: Activity) => allFindings(a).filter((f) => f.rule.startsWith('QLT-OBJ'))

describe('reading learning objectives', () => {
  it('reads a list written as bullets, numbers, lines or semicolons, and leaves out what is too short or too long', () => {
    expect(parseObjectiveList('- Understand why people cancel.\n- Identify what would bring them back.')).toEqual(['Understand why people cancel', 'Identify what would bring them back'])
    expect(parseObjectiveList('1. Understand why people cancel.\n2) Identify what would bring them back.')).toHaveLength(2)
    expect(parseObjectiveList('Understand why people cancel; identify what brings them back; Compare the two')).toHaveLength(3)
    expect(parseObjectiveList('too short')).toEqual([])
    expect(parseObjectiveList(`- ${'x'.repeat(250)}`)).toEqual([])
    expect(parseObjectiveList(Array.from({ length: 9 }, (_, i) => `- Understand topic number ${i}.`).join('\n'))).toHaveLength(5)
  })

  it('takes the objectives out of a text that lists them under that heading, so they are not read as questions', () => {
    const text = 'Research goal: why subscribers stay.\nLearning objectives:\n1. Understand what led them to sign up.\n2. Identify what keeps them subscribed.\n1. Why did you subscribe?\n2. What keeps you?'
    const { objectives, rest } = extractObjectives(text)
    expect(objectives).toEqual(['Understand what led them to sign up', 'Identify what keeps them subscribed'])
    expect(rest).toContain('Research goal')
    expect(rest).toContain('Why did you subscribe?')
    expect(rest).not.toContain('Identify what keeps them')
    // On one line, with semicolons.
    expect(extractObjectives('Learning objectives: Understand why they cancel; Identify what brings them back').objectives).toHaveLength(2)
    // A bare "Objectives:" is still the goal.
    expect(extractObjectives('Objectives: understand why subscribers cancel.')).toEqual({ objectives: [], rest: 'Objectives: understand why subscribers cancel.' })
  })

  it('keeps the sentences the AI gave that fit, without repeats or list markers', () => {
    expect(cleanObjectives(['1. Understand why they cancel.', 'Understand why they cancel.', 'short', 5, 'Identify what brings them back.'])).toEqual(['Understand why they cancel.', 'Identify what brings them back.'])
    expect(cleanObjectives('nope')).toEqual([])
  })
})

/** The parts of the brief in the study's inferred list (the AI-written messages are in it too). */
const briefOf = (a: { inferred?: string[] }) => {
  const fields = a.inferred?.filter((f) => f !== 'welcome' && f !== 'goodbye' && f !== 'background')
  return fields?.length ? fields : undefined
}

describe('building a study with learning objectives', () => {
  const proposal = (over: Partial<Proposal> = {}): Proposal => ({ name: 'Retention', goal: 'Understand why subscribers stay.', audience: 'US subscribers', objectives: ['Understand what led them to sign up.', 'Identify what keeps them subscribed.'], settings: {}, intro: '', outro: '', clarifications: [], questions: [{ text: 'What made you sign up for the service?', kind: 'open-end', objective: 1 }, { text: 'What keeps you subscribed today?', kind: 'open-end', objective: 2 }, { text: 'Anything else you would like to add?', kind: 'open-end' }], ...over })

  it('gives the study the objectives and links each question to its own, and nothing from the sample', () => {
    const a = buildActivity(proposal(), 'ai-interview', 'Project')
    expect(a.learningObjectives?.map((o) => o.text)).toEqual(['Understand what led them to sign up.', 'Identify what keeps them subscribed.'])
    expect(a.questions.map((x) => x.objectiveId)).toEqual([a.learningObjectives![0].id, a.learningObjectives![1].id, undefined])
    const none = buildActivity(proposal({ objectives: [], questions: proposal().questions.map((x) => ({ ...x, objective: undefined })) }), 'ai-interview', 'Project')
    expect(none.learningObjectives).toBeUndefined()
  })

  it('tags the objectives Inferred in Auto mode when the AI wrote them, and in Manual tags nothing', () => {
    expect(briefOf(buildActivity({ ...proposal(), inferredBrief: true }, 'ai-interview', 'P', undefined, 'review'))).toEqual(['goal', 'objectives'])
    expect(briefOf(buildActivity({ ...proposal(), inferredBrief: true, inferredFields: ['objectives'] }, 'ai-interview', 'P', undefined, 'review'))).toEqual(['objectives'])
    expect(briefOf(buildActivity({ ...proposal(), inferredBrief: true }, 'ai-interview', 'P', undefined, 'as-written'))).toBeUndefined()
  })
})

describe('the document read asks for objectives and the question each serves', () => {
  beforeEach(() => askJson.mockReset())
  const file = { name: 'brief.docx', type: 'DOCX', text: 'We want to know why people stay.\nQuestions:\n1. Why did you sign up?\n2. What keeps you?' }

  it('asks for them with their links, and keeps only links to an objective that exists', async () => {
    askJson.mockResolvedValue({ name: 'n', goal: 'g', audience: 'a', objectives: ['Understand what led them to sign up.', 'Identify what keeps them.'], links: [1, 7] })
    const out = await inferFromDocument(file, '')
    expect(out.objectives).toHaveLength(2)
    expect(out.links).toEqual([1, null])
    const system = askJson.mock.calls[0][0] as string
    expect(system).toContain('"objectives": string[], "links"')
  })

  it('does not ask again for objectives the researcher already has', async () => {
    askJson.mockResolvedValue({ name: 'n', goal: 'g', audience: 'a' })
    const out = await inferFromDocument(file, '', { objectives: ['Understand why they cancel.', 'Identify what would bring them back.'] })
    expect(askJson.mock.calls[0][0] as string).not.toContain('"objectives": string[]')
    expect(out.objectives).toEqual(['Understand why they cancel.', 'Identify what would bring them back.'])
  })
})

describe('the checks on learning objectives', () => {
  it('say nothing when every objective has a question and every question an objective', () => {
    expect(rules(study())).toEqual([])
  })

  it('suggest adding objectives to a study that has questions and none, and never block', () => {
    const f = rules(study({ learningObjectives: [] }))
    expect(f.map((x) => x.rule)).toEqual(['QLT-OBJ'])
    expect(f[0]).toMatchObject({ target: 'objectives', impact: 'medium', severity: 'warning', fix: 'objectives' })
    expect(rules(study({ learningObjectives: undefined, questions: [] }))).toEqual([])
  })

  it('never ask the researcher to link a question: the AI links them when it reads the study', () => {
    expect(rules(study({ questions: [q('a'), q('b'), q('c')] })).some((x) => x.rule === 'QLT-OBJLINK')).toBe(false)
    expect(rules(study({ questions: [q('a', { objectiveId: 'o1' }), q('b'), q('c', { objectiveId: 'o2' })] })).some((x) => x.rule === 'QLT-OBJLINK')).toBe(false)
  })

  it('name an objective no question serves only when no model could read the study (otherwise the AI recommends a question)', () => {
    const base = study({ questions: [q('a', { objectiveId: 'o1' }), q('b', { objectiveId: 'o1' })] })
    expect(rules(base)).toEqual([])
    const f = rules({ ...base, coverageFailedKey: coverageKey(base) })
    expect(f.map((x) => [x.rule, x.target])).toEqual([['QLT-OBJGAP', 'objectives']])
    expect(f[0].headline).toBe('No question is linked to “Identify what keeps them subscribed”: add one that asks about it, link an existing one, or remove the objective.')
  })

  it('drop a question’s link when its objective is removed, and the Inferred tag when the objectives are rewritten', () => {
    const state = { activity: study({ inferred: ['objectives'] }), past: [] }
    const next = activityReducer(state, { type: 'UPDATE_META', updates: { learningObjectives: [{ id: 'o2', text: 'Identify what keeps them subscribed.' }] } }).activity
    expect(next.questions.map((x) => x.objectiveId)).toEqual([undefined, undefined, 'o2'])
    expect(next.inferred).toBeUndefined()
  })
})

describe('what the AI reads about the objectives', () => {
  it('lists them in the wording prompt, with the one each question serves', () => {
    const a = study()
    const p = wordingPrompt({ goal: 'g', audience: 'a', objectives: a.learningObjectives }, a.questions, [{ index: 0 }])
    expect(p).toContain('Learning objectives (in the order the interview covers them):\n1. Understand what led them to sign up.\n2. Identify what keeps them subscribed.')
    expect(p).toContain('1. REVIEW [Open end]')
    expect(p).toMatch(/1\. REVIEW .*\[serves objective 1\]/)
    expect(p).toMatch(/3\. \[Open end\] .*\[serves objective 2\]/)
    expect(wordingPrompt({ goal: 'g', audience: 'a' }, a.questions, [{ index: 0 }])).not.toContain('Learning objectives')
  })

  it('lists them in the repeats request too', async () => {
    askJson.mockReset()
    askJson.mockResolvedValue({ repeats: [], topics: [] })
    const a = study()
    await reviewRepeats(a.questions, [1, 2], a.learningObjectives)
    const text = (askJson.mock.calls[0][1] as { parts: { text: string }[] }[])[0].parts[0].text
    expect(text).toContain('1. Understand what led them to sign up.')
    expect(text).toContain('[serves objective 2]')
  })
})

describe('Fix for the objectives', () => {
  beforeEach(() => askJson.mockReset())
  const finding = () => rules(study({ learningObjectives: [] }))[0]

  it('writes objectives from the goal and the questions and links every question', async () => {
    askJson.mockResolvedValue({ objectives: ['Understand what led them to sign up.', 'x', 'Identify what keeps them subscribed.'], links: [1, 2, 3] })
    const result = await fixWithAI(study({ learningObjectives: [], questions: [q('a'), q('b'), q('c')] }), [finding()])
    // 'x' is too short to be an objective: the model's objective 3 is now the second, and a question it linked to the dropped one is not linked.
    expect(result).toEqual({ kind: 'objectives', objectives: ['Understand what led them to sign up.', 'Identify what keeps them subscribed.'], links: [1, null, 2] })
  })

  it('does nothing when the AI gave no usable objective', async () => {
    askJson.mockResolvedValue({ objectives: ['no'], links: [] })
    expect(await fixWithAI(study({ learningObjectives: [] }), [finding()])).toBeNull()
  })
})

describe('the chat reads and writes the learning objectives', () => {
  const run = (a: Activity) => {
    let state = { activity: a, past: [] as never[] }
    const runner = createToolRunner(() => state.activity, (action) => void (state = activityReducer(state, action) as typeof state))
    return { call: runner, get activity() { return state.activity } }
  }

  it('shows them to the model, with the one each question serves', () => {
    const text = serializeActivity(study())
    expect(text).toContain('Learning objectives:\n1. Understand what led them to sign up.\n2. Identify what keeps them subscribed.')
    expect(text).toContain('[serves learning objective 2]')
  })

  it('replaces the list, keeping the id (and so the links) of an objective whose words are kept', () => {
    const r = run(study())
    expect(r.call('update_summary', { learning_objectives: ['Understand what led them to sign up.', 'Compare them with people who cancelled.'] })).toMatchObject({ ok: true })
    expect(r.activity.learningObjectives?.map((o) => o.text)).toEqual(['Understand what led them to sign up.', 'Compare them with people who cancelled.'])
    expect(r.activity.learningObjectives?.[0].id).toBe('o1')
    // The question that served the objective that went has no link now; the others keep theirs.
    expect(r.activity.questions.map((x) => x.objectiveId)).toEqual(['o1', 'o1', undefined])
    expect(r.call('update_summary', { learning_objectives: ['no'] })).toMatchObject({ ok: false })
  })

  it('links a new question and relinks or unlinks an existing one by the objective’s number', () => {
    const r = run(study())
    r.call('add_question', { kind: 'open-end', text: 'Tell me about the day you signed up for the service.', objective: 1 })
    expect(r.activity.questions.at(-1)?.objectiveId).toBe('o1')
    r.call('update_question', { number: 1, objective: 2 })
    expect(r.activity.questions[0].objectiveId).toBe('o2')
    r.call('update_question', { number: 1, objective: 0 })
    expect(r.activity.questions[0].objectiveId).toBeUndefined()
    expect(r.call('update_question', { number: 1, objective: 9 })).toMatchObject({ ok: false })
  })
})

describe('the AI reads the questions against the learning objectives', () => {
  beforeEach(() => askJson.mockReset())
  const a = () => study({ goal: 'Understand why subscribers stay.' })

  it('says which objectives no question covers, with a question that would, and leaves out the ones that are covered', async () => {
    // What a model would say for this study: the second objective is never asked about.
    askJson.mockResolvedValue({
      coverage: [
        { objective: 1, covered: true, questions: [1, 2] },
        { objective: 2, covered: false, questions: [], note: 'Ask what keeps them subscribed today: no question asks about it.', question: 'What keeps you subscribed to the service today?' },
        { objective: 9, covered: false, note: 'unknown objective' },
      ],
    })
    const review = await reviewCoverage(a())
    expect(review.gaps).toEqual([{ objectiveId: 'o2', note: 'Ask what keeps them subscribed today: no question asks about it.', question: 'What keeps you subscribed to the service today?' }])
    expect(review.key).toBe(coverageKey(a()))
    const [system, contents] = askJson.mock.calls[0] as [string, { parts: { text: string }[] }[]]
    expect(system).toContain('whatever the question is linked to')
    expect(system).toContain('Be conservative')
    // The note explains why the question is recommended and which objective it connects to; it does not describe the question.
    expect(system).toContain('explains why this question is recommended')
    expect(system).toContain('do not describe or repeat the question itself')
    expect(system).toContain('start with the objective, do not say that no question asks about the topic')
    expect(system).not.toMatch(/moderator/i)
    const text = contents[0].parts[0].text
    expect(text).toContain('1. Understand what led them to sign up.')
    expect(text).toContain('[serves objective 2]')
  })

  it('gives a plain note when the model leaves it out, and treats a reply with no list as unreadable', async () => {
    askJson.mockResolvedValue({ coverage: [{ objective: 2, covered: false }] })
    expect((await reviewCoverage(a())).gaps[0].note).toBe('The objective “Identify what keeps them subscribed” is not addressed yet; this question is recommended to cover it.')
    askJson.mockResolvedValue({ text: 'x' })
    await expect(reviewCoverage(a())).rejects.toBeInstanceOf(SyntaxError)
  })

  it('is what the quality check shows while nothing has changed: a medium finding with the question to add', () => {
    const base = a()
    const review = { key: coverageKey(base), gaps: [{ objectiveId: 'o2', note: 'Ask what keeps them subscribed today.', question: 'What keeps you subscribed today?' }] }
    const f = rules({ ...base, coverageReview: review })
    expect(f.map((x) => x.rule)).toEqual(['QLT-OBJGAP'])
    expect(f[0]).toMatchObject({ target: 'objectives', impact: 'medium', headline: 'Ask what keeps them subscribed today.', fix: 'objectives' })
    expect(f[0].detail).toBe('Learning objective: Identify what keeps them subscribed.')
    // The question to add is shown as a recommendation to create, one item for each topic with no question.
    expect(f[0].addQuestion).toEqual({ text: 'What keeps you subscribed today?' })
  })

  it('overrules the links: nothing is shown when the AI found every objective covered, even if one has no question linked', () => {
    const base = a()
    const unlinked = { ...base, questions: base.questions.map((x) => (x.id === 'c' ? { ...x, objectiveId: undefined } : x)) }
    expect(rules({ ...unlinked, coverageFailedKey: coverageKey(unlinked) }).some((x) => x.rule === 'QLT-OBJGAP')).toBe(true)
    expect(rules({ ...unlinked, coverageReview: { key: coverageKey(unlinked), gaps: [] } }).some((x) => x.rule === 'QLT-OBJGAP')).toBe(false)
  })

  it('stops standing when the questions or objectives change; the link-based finding is back only if no model could read them', () => {
    const base = a()
    const review = { key: coverageKey(base), gaps: [] }
    const edited = { ...base, coverageReview: review, questions: base.questions.map((x) => (x.id === 'c' ? { ...x, text: 'Tell me about something else entirely, please?', objectiveId: undefined } : x)) }
    expect(coverageKey(edited)).not.toBe(review.key)
    expect(rules(edited).some((x) => x.rule === 'QLT-OBJGAP')).toBe(false)
    expect(rules({ ...edited, coverageFailedKey: coverageKey(edited) }).some((x) => x.rule === 'QLT-OBJGAP')).toBe(true)
  })

  it('does not tell the researcher the objectives are for the moderator', () => {
    const f = rules(study({ learningObjectives: [] }))[0]
    expect(f.detail).toContain('quality check')
    expect(f.detail).not.toMatch(/moderator/i)
  })
})

describe('notes on the learning objectives: questions to combine, and questions to add', () => {
  beforeEach(() => askJson.mockReset())
  /** An objective with four questions, two of which ask nearly the same thing, and one with none. */
  const crowded = () => {
    const base = study()
    return {
      ...base,
      questions: [
        q('a', { text: 'What made you sign up for the service?', objectiveId: 'o1' }),
        q('b', { text: 'Why did you decide to sign up?', objectiveId: 'o1' }),
        q('c', { text: 'Who suggested the service to you?', objectiveId: 'o1' }),
        q('d', { text: 'Where did you first hear about the service?', objectiveId: 'o1' }),
      ],
    }
  }
  const reply = {
    coverage: [{ objective: 1, covered: true }, { objective: 2, covered: false, note: 'Ask what keeps them subscribed today.', question: 'What keeps you subscribed to the service today?' }],
    combine: [{ objective: 1, questions: [2, 1], note: 'Combine Questions 1 and 2: both ask why they signed up.', question: 'What made you decide to sign up for the service?' }],
  }

  it('reads the pair to combine in the order the questions come, one pair per objective, and ignores a pair that is not usable', async () => {
    askJson.mockResolvedValue({ ...reply, combine: [...reply.combine, { objective: 1, questions: [3, 4], note: 'second pair for the same objective' }, { objective: 2, questions: [1, 1], note: 'same question twice' }, { objective: 2, questions: [1, 9], note: 'no such question' }] })
    const review = await reviewCoverage(crowded())
    expect(review.combine).toEqual([{ objectiveId: 'o1', questionIds: ['a', 'b'], note: 'Combine Questions 1 and 2: both ask why they signed up.', question: 'What made you decide to sign up for the service?' }])
    const system = askJson.mock.calls[0][0] as string
    expect(system).toContain('more questions than they need')
    expect(system).toContain('four or more')
  })

  it('leaves it out without failing when the model gives no combine list', async () => {
    askJson.mockResolvedValue({ coverage: reply.coverage })
    expect((await reviewCoverage(crowded())).combine).toEqual([])
  })

  it('shows both on the objectives: the pair to combine with the combined question, and the topic with no question with the question to add', async () => {
    askJson.mockResolvedValue(reply)
    const a = crowded()
    const found = rules({ ...a, coverageReview: await reviewCoverage(a) })
    expect(found.map((f) => f.rule).sort()).toEqual(['QLT-OBJCOMBINE', 'QLT-OBJGAP'])
    const combine = found.find((f) => f.rule === 'QLT-OBJCOMBINE')!
    expect(combine).toMatchObject({ target: 'objectives', impact: 'low', summary: 'Combine Questions 1 and 2.', headline: 'Both ask why they signed up.', related: 'o1' })
    expect(combine.detail).toBe('Combined: What made you decide to sign up for the service? Learning objective: Understand what led them to sign up.')
    expect(found.find((f) => f.rule === 'QLT-OBJGAP')?.addQuestion).toEqual({ text: 'What keeps you subscribed to the service today?' })
  })

  it('does not say it twice when the two questions are already reported as overlapping', async () => {
    askJson.mockResolvedValue(reply)
    const a = crowded()
    const review = await reviewCoverage(a)
    const overlapping = { ...a, coverageReview: review, questions: a.questions.map((x) => (x.id === 'b' ? { ...x, repeatOf: { id: 'a', key: 'k', note: 'both ask why they signed up' } } : x)) }
    expect(rules(overlapping).some((f) => f.rule === 'QLT-OBJCOMBINE')).toBe(false)
  })

  it('applies a combine by merging the two questions, the way an overlap is resolved', async () => {
    askJson.mockResolvedValue(reply)
    const a = crowded()
    const withReview = { ...a, coverageReview: await reviewCoverage(a) }
    askJson.mockReset()
    askJson.mockResolvedValue({ action: 'merge', text: 'What made you decide to sign up for the service?' })
    const combine = rules(withReview).find((f) => f.rule === 'QLT-OBJCOMBINE')!
    expect(await fixWithAI(withReview, [combine])).toEqual({ kind: 'merge-questions', keepId: 'a', removeId: 'b', text: 'What made you decide to sign up for the service?', options: undefined })
    // The later question is the one the AI is told about; the earlier one is the overlapping question.
    expect(JSON.stringify(askJson.mock.calls[0][1])).toContain('The overlapping question: Question 1')
  })

  it('applies a recommended question by adding it, linked to its objective, without asking the AI again', async () => {
    askJson.mockResolvedValue(reply)
    const a = crowded()
    const withReview = { ...a, coverageReview: await reviewCoverage(a) }
    askJson.mockReset()
    const gap = rules(withReview).find((f) => f.rule === 'QLT-OBJGAP')!
    const result = await fixWithAI(withReview, [gap])
    expect(askJson).not.toHaveBeenCalled()
    expect(result).toMatchObject({ kind: 'add-question', question: { text: 'What keeps you subscribed to the service today?', kind: 'open-end', objectiveId: 'o2' } })
    expect(result?.kind === 'add-question' && result.question.aiContext.length).toBeGreaterThan(19)
  })
})

describe('one message per recommendation on the learning objectives', () => {
  it('gives each recommendation its own message instead of one that says several things to improve', () => {
    const a = study({ questions: [q('a', { objectiveId: 'o1' }), q('b'), q('c', { objectiveId: 'o1' })] })
    const review = { key: coverageKey(a), gaps: [{ objectiveId: 'o2', note: 'Ask what keeps them subscribed today.', question: 'What keeps you subscribed today?' }], combine: [{ objectiveId: 'o1', questionIds: ['a', 'c'] as [string, string], note: 'Combine Questions 1 and 3.' }] }
    const found = allFindings({ ...a, coverageReview: review }).filter((f) => f.target === 'objectives')
    expect(found.map((f) => f.rule).sort()).toEqual(['QLT-OBJCOMBINE', 'QLT-OBJGAP'])
    const groups = groupByComponent(found)
    expect(groups).toHaveLength(2)
    expect(groups.every((g) => g.findings.length === 1)).toBe(true)
  })

  it('still reads the notes about one part of a question together', () => {
    const a = study({ questions: [q('a', { objectiveId: 'o1', qualityNote: 'Ask it in plainer words.', scopeNote: 'Reword or remove it.' }), q('b', { objectiveId: 'o2' })] })
    const own = allFindings(a).filter((f) => f.target === 'a')
    expect(own.length).toBeGreaterThan(1)
    expect(groupByComponent(own).length).toBeLessThan(own.length)
  })
})

describe('one recommendation to create for each topic with no question', () => {
  it('is one item per objective, each with its own question to add, and none for a topic without one', () => {
    const a = study()
    const review = { key: coverageKey(a), gaps: [{ objectiveId: 'o1', note: 'Ask what led them to sign up.', question: 'What led you to sign up?' }, { objectiveId: 'o2', note: 'Ask what keeps them subscribed.', question: 'What keeps you subscribed?' }, { objectiveId: 'o2', note: 'a repeat of the second' }], combine: [] }
    const gaps = allFindings({ ...a, coverageReview: review }).filter((f) => f.rule === 'QLT-OBJGAP')
    expect(gaps.map((f) => f.addQuestion?.text)).toEqual(['What led you to sign up?', 'What keeps you subscribed?', undefined])
    // The groups the card shows are one for each, never "several things".
    expect(groupByComponent(gaps)).toHaveLength(3)
  })
})

describe('the AI links the questions that serve no objective', () => {
  beforeEach(() => askJson.mockReset())

  it('reads an assignment for each unlinked question, to an objective or to none, and never for a linked one', async () => {
    const a = study({ questions: [q('a', { objectiveId: 'o1' }), q('b'), q('c')] })
    askJson.mockResolvedValue({
      coverage: [{ objective: 1, covered: true }, { objective: 2, covered: true }],
      assign: [{ question: 1, objective: 2 }, { question: 2, objective: 2 }, { question: 3, objective: null }],
    })
    const review = await reviewCoverage(a)
    expect(review.assignments).toEqual([
      { questionId: 'b', objectiveId: 'o2' },
      { questionId: 'c', objectiveId: null },
    ])
  })
})

describe('the combine note says only what the two ask in common', () => {
  it('cuts the closing remark in its usual wordings', () => {
    for (const note of [
      'Both explore reasons for staying versus considering cancellation, and a single question can capture what keeps subscribers from leaving.',
      'Both explore reasons for staying versus considering cancellation, so one question is enough.',
      'Both explore reasons for staying versus considering cancellation; a single question would be sufficient.',
    ])
      expect(reasonOf(note)).toBe('Both explore reasons for staying versus considering cancellation.')
    expect(reasonOf('Combine Questions 3 and 4: both ask what drives the decision.')).toBe('both ask what drives the decision.')
  })

  it('drops the clause that one question is enough, since the button says it', () => {
    const a = study({ questions: [q('a', { objectiveId: 'o1' }), q('b', { objectiveId: 'o1' })] })
    const reviewed = { ...a, coverageReview: { key: coverageKey(a), gaps: [], combine: [{ objectiveId: 'o1', questionIds: ['a', 'b'] as [string, string], note: 'Combine Question 1 and Question 2 as both ask for the primary reasons for subscribing, and a single question is sufficient.', question: 'What were the main reasons you subscribed?' }] } }
    const f = rules(reviewed).find((x) => x.rule === 'QLT-OBJCOMBINE')!
    expect(f.headline).toBe('Both ask for the primary reasons for subscribing.')
    expect(f.detail?.startsWith('Combined: What were the main reasons you subscribed?')).toBe(true)
  })
})
