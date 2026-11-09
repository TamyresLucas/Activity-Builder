import { describe, expect, it } from 'vitest'
import { blankActivity } from '../blankActivity'
import { EMPTY_SCRATCH_PLAN, planReady, stepEmpty, stepProblem, type ScratchPlan } from '../scratchPlan'

const plan = (changes: Partial<ScratchPlan>): ScratchPlan => ({ ...EMPTY_SCRATCH_PLAN, ...changes })

describe('create from scratch, in steps', () => {
  it('needs a name and a research method, nothing else', () => {
    expect(stepProblem('start', plan({ name: 'ab' }))).toMatch(/at least 3/)
    expect(stepProblem('start', plan({ name: 'Checkout feedback' }))).toBeUndefined()
    expect(stepProblem('method', plan({}))).toMatch(/research method/)
    expect(planReady(plan({ name: 'Checkout feedback' }))).toBe(false)
    expect(planReady(plan({ name: 'Checkout feedback', researchType: 'usability-testing' }))).toBe(true)
  })

  it('lets the goal, objectives and audience be skipped, and checks them once typed', () => {
    expect(stepEmpty('goal', plan({}))).toBe(true)
    expect(stepProblem('goal', plan({}))).toBeUndefined()
    expect(stepProblem('goal', plan({ goal: 'why' }))).toBeDefined()
    expect(stepEmpty('objectives', plan({}))).toBe(true)
    expect(stepProblem('objectives', plan({ objectives: ['Identify where customers hesitate', ''] }))).toMatch(/at least 2/)
    expect(stepProblem('objectives', plan({ objectives: ['Identify where customers hesitate', 'short'] }))).toMatch(/10 characters/)
    expect(stepProblem('objectives', plan({ objectives: ['Identify where customers hesitate', 'Understand what would make them finish'] }))).toBeUndefined()
    expect(stepEmpty('audience', plan({ audience: 'Online shoppers in the US' }))).toBe(false)
  })

  it('builds the study with what was filled in, as the researcher wrote it', () => {
    const a = blankActivity('Checkout feedback', 'usability-testing', 'P', {
      goal: 'Understand why customers abandon the checkout',
      objectives: ['Identify where customers hesitate', '', 'Understand what would make them finish'],
      audience: 'Adults in the United States who shopped online last month',
      file: { name: 'brief.txt', type: 'TXT', text: 'Our brief' },
    })
    expect(a.goal).toBe('Understand why customers abandon the checkout')
    expect(a.learningObjectives?.map((o) => o.text)).toEqual(['Identify where customers hesitate', 'Understand what would make them finish'])
    expect(a.audienceSelection).toBeDefined()
    expect(a.audienceDescription).toBe('Adults in the United States who shopped online last month')
    expect(a.attachedFiles).toEqual([{ name: 'brief.txt', type: 'TXT', text: 'Our brief' }])
    expect(a.inferred).toBeUndefined()
  })
})
