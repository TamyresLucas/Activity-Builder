import { describe, expect, it } from 'vitest'
import { blankActivity } from '../blankActivity'
import { analyzeImport, type ImportAi } from '../scratchImport'
import { detailsProblems, EMPTY_SCRATCH_PLAN, planReady, stepProblem, type ScratchPlan } from '../scratchPlan'

const plan = (changes: Partial<ScratchPlan>): ScratchPlan => ({ ...EMPTY_SCRATCH_PLAN, ...changes })

const GUIDE = `Research goal: Understand why customers abandon the checkout on mobile.

1. Tell me about the last time you shopped on your phone.
2. What made you stop before paying?
3. How satisfied are you with our checkout? (1-5)`

describe('create from scratch, in steps', () => {
  it('can skip the import, needs a name in the details and a research method in the last step', () => {
    expect(stepProblem('import', plan({}))).toBeUndefined()
    expect(detailsProblems(plan({ name: 'ab' })).name).toMatch(/at least 3/)
    expect(detailsProblems(plan({ name: 'Checkout feedback' }))).toEqual({})
    expect(stepProblem('method', plan({ name: 'Checkout feedback' }))).toMatch(/research method/)
    expect(planReady(plan({ name: 'Checkout feedback', researchType: 'usability-testing' }))).toBe(true)
  })

  it('checks the goal and objectives only once typed', () => {
    const ok = { name: 'Checkout feedback', researchType: 'usability-testing' as const }
    expect(detailsProblems(plan({ ...ok, goal: 'why' })).goal).toBeDefined()
    expect(detailsProblems(plan({ ...ok, objectives: ['Identify where customers hesitate', ''] })).objectives).toMatch(/at least 2/)
    expect(detailsProblems(plan({ ...ok, objectives: ['Identify where customers hesitate', 'Understand what would make them finish'] }))).toEqual({})
  })

  it('builds the study with what was filled in and the questions from the file, as written', () => {
    const a = blankActivity('Checkout feedback', 'usability-testing', 'P', {
      goal: 'Understand why customers abandon the checkout',
      objectives: ['Identify where customers hesitate', '', 'Understand what would make them finish'],
      audience: 'Adults in the United States who shopped online last month',
      file: { name: 'brief.txt', type: 'TXT', text: 'Our brief' },
      questions: [{ text: 'What made you stop before paying?', kind: 'open-end' }],
    })
    expect(a.goal).toBe('Understand why customers abandon the checkout')
    expect(a.learningObjectives?.map((o) => o.text)).toEqual(['Identify where customers hesitate', 'Understand what would make them finish'])
    expect(a.audienceDescription).toBe('Adults in the United States who shopped online last month')
    expect(a.attachedFiles).toEqual([{ name: 'brief.txt', type: 'TXT', text: 'Our brief' }])
    expect(a.questions.map((q) => q.text)).toEqual(['What made you stop before paying?'])
    expect(a.questions[0].inferred).toBeUndefined()
    expect(a.inferred).toBeUndefined()
  })
})

describe('analyzing an imported file', () => {
  const file = { name: 'guide.txt', type: 'TXT', text: GUIDE }

  it('reads the questions by rules and fills what the file leaves open with the AI', async () => {
    const ai: ImportAi = {
      fromDocument: async () => ({ name: 'Mobile checkout drop-off', goal: 'ignored: the file states it', audience: 'Mobile shoppers in the United States', objectives: ['Identify where shoppers stop', 'Understand what would make them pay'], links: [] }),
      researchType: async () => ({ type: 'usability-testing' }),
    }
    const read = await analyzeImport(file, ai)
    expect(read.questions).toHaveLength(3)
    expect(read.questions[2].kind).toBe('rating')
    expect(read.goal).toMatch(/abandon the checkout on mobile/)
    expect(read.name).toBe('Mobile checkout drop-off')
    expect(read.audience).toBe('Mobile shoppers in the United States')
    expect(read.objectives).toHaveLength(2)
    expect(read.researchType).toBe('usability-testing')
    expect(read.rulesOnly).toBe(false)
  })

  it('falls back to the rules when no model answers', async () => {
    const fail = async () => {
      throw new Error('no model')
    }
    const read = await analyzeImport(file, { fromDocument: fail, researchType: fail })
    expect(read.rulesOnly).toBe(true)
    expect(read.questions).toHaveLength(3)
    expect(read.goal).toBe('Understand why customers abandon the checkout on mobile.')
    expect(read.name).not.toMatch(/goal/i)
  })
})
