import { describe, expect, it, vi } from 'vitest'
import { blankActivity } from '../blankActivity'
import { analyzeImport, type ImportAi } from '../scratchImport'
import { detailsProblems, EMPTY_SCRATCH_PLAN, planReady, type ScratchPlan } from '../scratchPlan'

const plan = (changes: Partial<ScratchPlan>): ScratchPlan => ({ ...EMPTY_SCRATCH_PLAN, ...changes })

const GUIDE = `Research goal: Understand why customers abandon the checkout on mobile.

1. Tell me about the last time you shopped on your phone.
2. What made you stop before paying?
3. How satisfied are you with our checkout? (1-5)`

describe('create from scratch, in steps', () => {
  it('needs only a name and goal; the audience is optional and checked only once typed', () => {
    const goal = 'Understand why customers abandon the checkout'
    expect(detailsProblems(plan({ name: 'ab', goal })).name).toMatch(/at least 3/)
    expect(Object.keys(detailsProblems(plan({ name: 'Checkout feedback' })))).toEqual(['goal'])
    expect(detailsProblems(plan({ name: 'Checkout feedback', goal: 'why' })).goal).toBeDefined()
    expect(detailsProblems(plan({ name: 'Checkout feedback', goal }))).toEqual({})
    expect(detailsProblems(plan({ name: 'Checkout feedback', goal, audience: 'US' })).audience).toMatch(/leave it empty/)
    expect(planReady(plan({ name: 'Checkout feedback', goal }))).toBe(true)
    expect(planReady(plan({ name: 'Checkout feedback' }))).toBe(false)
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
    // Imported from a file: the welcome and goodbye come from the template, not the file, so they are tagged Inferred (2026-11-20).
    expect(a.inferred).toEqual(['welcome', 'goodbye'])
    expect(a.importedFrom).toBeTruthy()
  })
})

describe('analyzing an imported file', () => {
  const file = { name: 'guide.txt', type: 'TXT', text: GUIDE }

  it('reads the questions by rules and fills what the file leaves open with the AI', async () => {
    const ai: ImportAi = {
      fromDocument: async () => ({ name: 'Mobile checkout drop-off', goal: 'ignored: the file states it', audience: 'Mobile shoppers in the United States', objectives: ['Identify where shoppers stop', 'Understand what would make them pay'], links: [] }),
    }
    const read = await analyzeImport(file, ai)
    expect(read.questions).toHaveLength(3)
    expect(read.questions[2].kind).toBe('rating')
    expect(read.goal).toMatch(/abandon the checkout on mobile/)
    expect(read.name).toBe('Mobile checkout drop-off')
    expect(read.audience).toBe('Mobile shoppers in the United States')
    expect(read.objectives).toHaveLength(2)
    expect(read).not.toHaveProperty('researchType')
    expect(read.rulesOnly).toBe(false)
  })

  it('falls back to the rules when no model answers', async () => {
    const fail = async () => {
      throw new Error('no model')
    }
    const read = await analyzeImport(file, { fromDocument: fail })
    expect(read.rulesOnly).toBe(true)
    expect(read.questions).toHaveLength(3)
    expect(read.goal).toBe('Understand why customers abandon the checkout on mobile.')
    expect(read.name).not.toMatch(/goal/i)
  })
})

describe('a file whose goal is not labelled (Tamy, 2026-11-12)', () => {
  const NOTES = `We run Harbor Bean, a small chain of 6 coffee shops in Portland. We launched a mobile order-ahead app 3 months ago, but only about 1 in 10 of our regulars use it. I want to understand why regulars aren't using the app and what would get them to try it, so we can decide whether to keep investing in it.

Who: regular customers who visit at least once a week.

Some questions I had in mind:
1. Do you like our app?
2. How often do you visit and do you order ahead?
3. Don't you think ordering ahead saves time?
4. What would make you use the app more and what do you dislike about it?
5. Rate the app`
  const file = { name: 'notes.txt', type: 'TXT', text: NOTES }

  it('has the AI write the goal instead of taking the whole paragraph', async () => {
    const fromDocument = vi.fn(async () => ({ name: 'Order-ahead app adoption barriers', goal: 'Understand why regulars are not using the order-ahead app and what would get them to try it.', audience: '', objectives: [], links: [] }))
    const read = await analyzeImport(file, { fromDocument })
    expect(read.goal).toBe('Understand why regulars are not using the order-ahead app and what would get them to try it.')
    expect((fromDocument.mock.calls[0] as unknown[])[2]).toMatchObject({ goal: '' })
    expect(read.audience).toBe('Regular customers who visit at least once a week')
    expect(read.questions).toHaveLength(5)
  })

  it('leaves out the audience line and the words that introduce the questions when no model answers', async () => {
    const read = await analyzeImport(file, { fromDocument: async () => { throw new Error('no model') } })
    expect(read.goal).not.toMatch(/Who:|questions I had in mind/i)
    expect(read.goal).toMatch(/keep investing in it\.$/)
  })
})

// Lev's guide (2026-12-08): the goal under its own heading, the welcome and the "Objective:" notes are the researcher's, kept as written.
describe('importing a discussion guide with sections and numbered headings', () => {
  const text = `Snacks and chips
Research goal
We want to understand how chip buyers feel about a lower-fat version of their favourite chips.
Welcome message
Hi! Thanks for taking the time to chat with us. The conversation takes about 30 minutes.
Discussion guide
Q1. Your snacks
Tell me which snacks you usually eat these days.
Objective: Understand which snacks are part of their day-to-day.
Q2. How you feel
How do you feel when you eat chips?
Objective: Understand the emotion around chips.`
  const file = { name: 'guide.docx', type: 'DOCX', text }

  it('keeps the stated goal, the welcome and each question’s guidance', async () => {
    const fromDocument = vi.fn(async () => ({ name: 'Chips', goal: 'Something the AI wrote.', audience: 'Chip buyers', objectives: [], links: [] }))
    const read = await analyzeImport(file, { fromDocument })
    expect(read.goal).toBe('We want to understand how chip buyers feel about a lower-fat version of their favourite chips.')
    expect(read.written).not.toContain('goal')
    expect(read.welcome).toBe('Hi! Thanks for taking the time to chat with us. The conversation takes about 30 minutes.')
    expect(read.questions.map((q) => q.context)).toEqual(['Understand which snacks are part of their day-to-day.', 'Understand the emotion around chips.'])
    const study = blankActivity('Chips', 'in-depth-interview' as never, 'Project', { goal: read.goal, questions: read.questions, file: { ...file, kind: 'document' } as never, inferred: read.written, welcome: read.welcome })
    expect(study.welcome).toBe(read.welcome)
    expect(study.inferred).not.toContain('welcome')
    expect(study.inferred).toContain('goodbye')
    expect(study.questions.map((q) => q.aiContext)).toEqual(['Understand which snacks are part of their day-to-day.', 'Understand the emotion around chips.'])
  })
})
