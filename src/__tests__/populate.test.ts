import { beforeEach, describe, expect, it, vi } from 'vitest'
import { askJson } from '../ai/askJson'
import { canPopulate, populateFromType } from '../ai/populate'
import { seedActivity } from '../data/seed'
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
  researchType: 'churn',
  questions: [],
  ...over,
})

beforeEach(() => {
  vi.mocked(askJson).mockReset()
})

describe('a blank study is filled from its research type, used as a template', () => {
  it('only when it has no questions and a type that is not Not sure', () => {
    expect(canPopulate(blank())).toBe(true)
    expect(canPopulate(blank({ researchType: 'unknown' }))).toBe(false)
    expect(canPopulate(blank({ researchType: undefined }))).toBe(false)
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
    expect(made[1]).toMatchObject({ text: 'Which of these would bring you back?', kind: 'select-multiple', options: ['Lower price', 'More variety'], objectiveId: 'o2' })
    // The AI was told the type, what it usually asks, the goal, the audience and the objectives.
    const prompt = JSON.stringify(vi.mocked(askJson).mock.calls[0][1])
    expect(prompt).toContain('Churn / Exit Interviews')
    expect(prompt).toContain('Studies of this type usually ask about')
    expect(prompt).toContain('cancelled a meal kit')
    expect(prompt).toContain('Identify what would bring them back.')
  })

  it('uses the template’s own questions, spread across the objectives, when no model answers', async () => {
    vi.mocked(askJson).mockRejectedValue(new Error('daily_limit'))
    const made = await populateFromType(blank())
    expect(made.length).toBeGreaterThanOrEqual(5)
    expect(made[0].text).toMatch(/\?$/)
    expect(made.map((q) => q.objectiveId)).toEqual(made.map((_, i) => (i % 2 ? 'o2' : 'o1')))
    expect(made.every((q) => q.kind === 'open-end' && q.aiContext.length >= 20)).toBe(true)
  })

  it('uses the description the researcher gave to a type they defined', async () => {
    const { addCustomResearchType } = await import('../researchTypes')
    const type = addCustomResearchType('Gift unwrapping', 'Respondents unwrap a gift on camera and say what they feel.')
    vi.mocked(askJson).mockResolvedValue({ questions: [{ text: 'What did you feel as you unwrapped the gift?', kind: 'open-end', objective: 1 }] })
    await populateFromType(blank({ researchType: type.id }))
    expect(JSON.stringify(vi.mocked(askJson).mock.calls[0][1])).toContain('Respondents unwrap a gift on camera')
  })
})
