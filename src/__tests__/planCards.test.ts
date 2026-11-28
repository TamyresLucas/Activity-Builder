import { describe, expect, it } from 'vitest'
import { anyPlanCard, planAskPrefix, planCards } from '../intake/planCards'
import type { Proposal } from '../ai/intake'

const plan = (over: Partial<Proposal> = {}) => ({ name: '', goal: '', audience: '', questions: [], ...over }) as Proposal

describe('the Study Plan cards, each shown once the chat has collected it', () => {
  it('shows nothing before there is a plan or anything in it', () => {
    expect(anyPlanCard(planCards(null))).toBe(false)
    expect(anyPlanCard(planCards(plan()))).toBe(false)
  })

  it('shows the research goal alone, before the objectives and the audience', () => {
    const cards = planCards(plan({ goal: 'Learn why customers cancel' }))
    expect(cards).toEqual({ goal: true, objectives: false, audience: false, details: false })
    expect(anyPlanCard(cards)).toBe(true)
  })

  it('holds the goal back while the chat asks about the study’s focus', () => {
    expect(planCards(plan({ goal: 'A guess' }), { question: 'What should the study focus on?' }).goal).toBe(false)
    expect(planCards(plan({ goal: 'Learn why customers cancel' }), { question: 'Who should we interview?' }).goal).toBe(true)
  })

  it('shows the learning objectives once there are at least two', () => {
    expect(planCards(plan({ objectives: ['Reasons to cancel'] })).objectives).toBe(false)
    expect(planCards(plan({ objectives: ['Reasons to cancel', 'What would keep them'] })).objectives).toBe(true)
  })

  it('shows the audience once it is written or chosen from the project’s profiles', () => {
    expect(planCards(plan({ audience: 'Customers who cancelled' })).audience).toBe(true)
    expect(planCards(plan({ audienceSelection: 'all' })).audience).toBe(true)
  })

  it('shows the study details only when there are some', () => {
    expect(planCards(plan({ details: { device: 'any' } })).details).toBe(false)
    expect(planCards(plan({ details: { links: ['https://example.com'] } })).details).toBe(true)
  })
})

describe('Build study clicked before the plan is ready', () => {
  it('sends a message the chat reads as "stop asking and fill in the rest"', async () => {
    const { BUILD_NOW, skipsQuestions } = await import('../intake/skip')
    expect(skipsQuestions(BUILD_NOW)).toBe(true)
  })
})

describe('planAskPrefix (Ask AI on the Study Plan, Tamy 2026-11-28)', () => {
  it('names the picked steps in the plan’s order, or nothing', () => {
    expect(planAskPrefix([])).toBe('')
    expect(planAskPrefix(['objectives', 'goal'])).toBe('the research goal, the learning objectives: ')
    expect(planAskPrefix(['details'])).toBe('the study details: ')
  })
})
