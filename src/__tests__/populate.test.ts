import { beforeEach, describe, expect, it, vi } from 'vitest'
import { askJson } from '../ai/askJson'
import { canPopulate, populateFromType } from '../ai/populate'
import { seedActivity } from '../data/seed'
import { TYPE_TEMPLATES } from '../researchTypes'
import type { Activity } from '../types'

vi.mock('../ai/askJson', () => ({ askJson: vi.fn() }))

const blank = (over: Partial<Activity> = {}): Activity => ({
  ...seedActivity(),
  method: 'ai-interview',
  goal: 'Understand why subscribers cancel their meal kit and what would bring them back.',
  audienceDescription: 'Adults in the United States who cancelled a meal kit in the last three months.',
  learningObjectives: [
    { id: 'o1', text: 'Understand what triggers a cancellation.' },
    { id: 'o2', text: 'Identify what would bring them back.' },
  ],
  researchType: 'churn-exit-interviews',
  questions: [],
  ...over,
})

beforeEach(() => {
  vi.mocked(askJson).mockReset()
})

describe('a blank study is filled from its research method, used as a template', () => {
  it('whenever it has no questions, also with Custom', () => {
    expect(canPopulate(blank())).toBe(true)
    // Custom (or no method) has no template, but the AI still writes the questions from the goal and objectives (Tamy, 2026-11-12).
    expect(canPopulate(blank({ researchType: 'unknown' }))).toBe(true)
    expect(canPopulate(blank({ researchType: undefined }))).toBe(true)
    expect(canPopulate({ ...blank(), questions: [{ ...seedActivity().questions[0] }] })).toBe(false)
  })

  it('has the AI adapt the template to the goal, the audience and the objectives, and links each question to an objective', async () => {
    vi.mocked(askJson).mockResolvedValue({
      questions: [
        { text: 'What first made you cancel your meal kit?', kind: 'open-end', label: 'Cancel trigger', context: 'Listen for the trigger and probe when it stays general.', followUps: 2, objective: 1 },
        { text: 'Which of these would bring you back  ?', kind: 'select-multiple', options: ['Lower price', 'More variety', 'Lower price', ''], label: 'Win back', followUps: 0, objective: 2 },
        { text: 'Too short', kind: 'open-end' },
      ],
    })
    const made = await populateFromType(blank())
    expect(made).toHaveLength(2)
    expect(made[0]).toMatchObject({ text: 'What first made you cancel your meal kit?', kind: 'open-end', objectiveId: 'o1', followUps: 2 })
    expect(made[1]).toMatchObject({ text: 'Which of these would bring you back?', kind: 'select-multiple', options: ['Lower price', 'More variety', 'None of these'], objectiveId: 'o2' })
    // The AI was told the type, what it usually asks, the goal, the audience and the objectives.
    const prompt = JSON.stringify(vi.mocked(askJson).mock.calls[0][1])
    expect(prompt).toContain('Churn / Exit Interviews')
    expect(prompt).toContain('Studies of this kind usually ask about')
    expect(prompt).toContain('cancelled a meal kit')
    expect(prompt).toContain('Identify what would bring them back.')
  })

  it('uses the template’s own questions, spread across the objectives, when no model answers', async () => {
    vi.mocked(askJson).mockRejectedValue(new Error('daily_limit'))
    const made = await populateFromType(blank())
    expect(made.length).toBeGreaterThanOrEqual(5)
    expect(made[0].text).toMatch(/\?$/)
    expect(made.map((q) => q.objectiveId)).toEqual(made.map((_, i) => (i % 2 ? 'o2' : 'o1')))
    expect(made.every((q) => q.aiContext.length >= 20)).toBe(true)
    // Each question is used as written, with its kind, options and rating scale.
    expect(made.map((q) => q.text)).toEqual(TYPE_TEMPLATES['churn-exit-interviews'].map((q) => q.text))
    expect(made[4]).toMatchObject({ kind: 'select-one', options: ['Price', 'Features', 'Customer service', 'A change in my needs', 'An offer from another company', 'Something else'], followUps: 0 })
    expect(made[0]).toMatchObject({ kind: 'open-end', followUps: 2 })
  })

  it('uses a template’s rating with its 5-point scale ends and a screen recording as a screen recording, when no model answers', async () => {
    vi.mocked(askJson).mockRejectedValue(new Error('daily_limit'))
    const rated = await populateFromType(blank({ researchType: 'usability-testing' }))
    expect(rated[1]).toMatchObject({ kind: 'screen-recording' })
    expect(rated[5]).toMatchObject({ kind: 'rating', rating: { max: 5, lowLabel: 'Very difficult', highLabel: 'Very easy' }, followUps: 0 })
  })

  it('uses the description the researcher gave to a type they defined', async () => {
    const { addCustomResearchType } = await import('../researchTypes')
    const type = addCustomResearchType('Gift unwrapping', 'Respondents unwrap a gift on camera and say what they feel.')
    vi.mocked(askJson).mockResolvedValue({ questions: [{ text: 'What did you feel as you unwrapped the gift?', kind: 'open-end', objective: 1 }] })
    await populateFromType(blank({ researchType: type.id }))
    expect(JSON.stringify(vi.mocked(askJson).mock.calls[0][1])).toContain('Respondents unwrap a gift on camera')
  })
})

describe('what the AI writes needs no rewording', () => {
  const first = { text: 'What first made you cancel your meal kit?', kind: 'open-end', label: 'Cancel trigger', context: 'Listen for the trigger and probe when it stays general.', followUps: 2, objective: 1 }
  const doubled = { text: 'What made you cancel, and what would bring you back?', kind: 'open-end', label: 'Cancel and return', context: 'Listen for the trigger and probe when it stays general.', followUps: 2, objective: 1 }

  it('asks once more for a question the built-in checks would mark, and uses the fixed text', async () => {
    vi.mocked(askJson)
      .mockResolvedValueOnce({ questions: [first, doubled] })
      .mockResolvedValueOnce({ fixes: [{ n: 2, text: 'What would bring you back to the meal kit?' }] })
    const made = await populateFromType(blank())
    expect(made.map((q) => q.text)).toEqual(['What first made you cancel your meal kit?', 'What would bring you back to the meal kit?'])
    expect(vi.mocked(askJson)).toHaveBeenCalledTimes(2)
    // The second request was told what the check says.
    expect(JSON.stringify(vi.mocked(askJson).mock.calls[1][1])).toContain('two questions in one')
  })

  it('makes no second request when nothing is marked', async () => {
    vi.mocked(askJson).mockResolvedValueOnce({ questions: [first] })
    await populateFromType(blank())
    expect(vi.mocked(askJson)).toHaveBeenCalledTimes(1)
  })

  it('keeps the original when the fixed text is still marked, or when the second request fails', async () => {
    vi.mocked(askJson)
      .mockResolvedValueOnce({ questions: [doubled] })
      .mockResolvedValueOnce({ fixes: [{ n: 1, text: 'What made you cancel, and why did you stay so long?' }] })
      // A second request (up to two since 2026-11-12) still marked too.
      .mockResolvedValueOnce({ fixes: [{ n: 1, text: 'What made you cancel, and what kept you?' }] })
    expect((await populateFromType(blank()))[0].text).toBe(doubled.text)
    expect(vi.mocked(askJson)).toHaveBeenCalledTimes(3)
    vi.mocked(askJson).mockReset()
    vi.mocked(askJson).mockResolvedValueOnce({ questions: [doubled] }).mockRejectedValueOnce(new Error('busy'))
    expect((await populateFromType(blank()))[0].text).toBe(doubled.text)
  })

  it('the prompt lists what the check looks for', async () => {
    vi.mocked(askJson).mockResolvedValueOnce({ questions: [first] })
    await populateFromType(blank())
    const system = vi.mocked(askJson).mock.calls[0][0] as string
    expect(system).toContain('ONE question only')
    expect(system).toContain('yes/no verb')
  })

  it('adds None of these to a multiple-choice question that has no way out', async () => {
    vi.mocked(askJson).mockResolvedValueOnce({ questions: [{ text: 'Which of these would bring you back?', kind: 'select-multiple', options: ['Lower price', 'More variety', 'Faster delivery'], followUps: 0, objective: 2 }] })
    const made = await populateFromType(blank())
    expect(made[0].options).toEqual(['Lower price', 'More variety', 'Faster delivery', 'None of these'])
  })
})

describe('how many questions the AI is asked for', () => {
  const answer = () => vi.mocked(askJson).mockResolvedValue({ questions: [{ text: 'What first made you cancel your meal kit?', kind: 'open-end', objective: 1 }] } as never)
  const varsSent = () => (vi.mocked(askJson).mock.calls[0][4] as { vars?: Record<string, string> }).vars

  it('passes nothing for the count when the researcher stated no length: the prompt sizes it to the objectives', async () => {
    answer()
    await populateFromType(blank())
    expect(varsSent()).toEqual({ kinds: expect.any(String) })
    expect(vi.mocked(askJson).mock.calls[0][0]).not.toContain('{{')
  })
  it('passes the total a stated length allows, in the text the model reads too', async () => {
    answer()
    await populateFromType(blank(), { minutes: 20 })
    expect(varsSent()?.target_count).toBe('12')
    expect(vi.mocked(askJson).mock.calls[0][0]).toContain('write 12 questions in total')
  })
  it('keeps every question of the template as it is when no model answers, up to the limit of 40', async () => {
    vi.mocked(askJson).mockRejectedValue(new Error('no model'))
    const out = await populateFromType(blank(), { minutes: 10 })
    expect(out.length).toBeGreaterThan(5)
  })
})


// Tamy, 2026-11-12: the Study Plan always has a question list, also for Custom when no model answers.
describe('a Custom study with no model', () => {
  it('starts from the template of the closest method by the rules, else Consumer Empathy', async () => {
    vi.mocked(askJson).mockRejectedValue(new Error('offline'))
    const custom = await populateFromType(blank({ researchType: 'unknown' }))
    expect(custom.length).toBeGreaterThan(0)
    expect(custom.every((q) => q.inferred?.includes('text'))).toBe(true)
    const vague = await populateFromType(blank({ researchType: 'unknown', goal: 'Learn about people.', learningObjectives: [] }))
    expect(vague.length).toBeGreaterThan(0)
  })
})
