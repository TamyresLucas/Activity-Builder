import { describe, expect, it, vi } from 'vitest'
import { blankActivity } from '../blankActivity'
import { analyzeImport, draftObjectives, MAX_METHOD_PICKS, rankMethods, type ImportAi } from '../scratchImport'
import { detailsProblems, EMPTY_SCRATCH_PLAN, planReady, stepProblem, type ScratchPlan } from '../scratchPlan'

const plan = (changes: Partial<ScratchPlan>): ScratchPlan => ({ ...EMPTY_SCRATCH_PLAN, ...changes })

const GUIDE = `Research goal: Understand why customers abandon the checkout on mobile.

1. Tell me about the last time you shopped on your phone.
2. What made you stop before paying?
3. How satisfied are you with our checkout? (1-5)`

describe('create from scratch, in steps', () => {
  it('can skip the import, needs a name, goal and audience in the details and a research method in the last step', () => {
    const brief = { goal: 'Understand why customers abandon the checkout', audience: 'Online shoppers in the United States' }
    expect(stepProblem('import', plan({}))).toBeUndefined()
    expect(detailsProblems(plan({ name: 'ab', ...brief })).name).toMatch(/at least 3/)
    expect(detailsProblems(plan({ name: 'Checkout feedback' }))).toMatchObject({ goal: expect.any(String), audience: expect.any(String) })
    expect(detailsProblems(plan({ name: 'Checkout feedback', ...brief }))).toEqual({})
    expect(stepProblem('method', plan({ name: 'Checkout feedback' }))).toMatch(/research method/)
    expect(planReady(plan({ name: 'Checkout feedback', goal: 'Understand why customers abandon the checkout', audience: 'Online shoppers in the United States', researchType: 'usability-testing' }))).toBe(true)
    expect(planReady(plan({ name: 'Checkout feedback', researchType: 'usability-testing' }))).toBe(false)
  })

  it('checks the goal and objectives only once typed', () => {
    const ok = { name: 'Checkout feedback', researchType: 'usability-testing' as const }
    expect(detailsProblems(plan({ ...ok, goal: 'why' })).goal).toBeDefined()
    expect(stepProblem('objectives', plan({ ...ok }))).toBeUndefined()
    expect(stepProblem('objectives', plan({ ...ok, objectives: ['Identify where customers hesitate', ''] }))).toMatch(/at least 2/)
    expect(stepProblem('objectives', plan({ ...ok, objectives: ['Identify where customers hesitate', 'Understand what would make them finish'] }))).toBeUndefined()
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

describe('drafting the learning objectives from the confirmed goal and audience', () => {
  it('sends the goal and audience as already known with the file, and keeps only the objectives', async () => {
    const fromDocument = vi.fn(async () => ({ name: 'ignored', goal: '', audience: '', objectives: ['Identify where shoppers stop', 'Understand what would make them pay'], links: [] }))
    const drafted = await draftObjectives({ goal: 'Understand checkout drop-off', audience: 'US mobile shoppers', file: { name: 'g.txt', type: 'TXT', text: 'A guide' } }, { fromDocument })
    expect((fromDocument.mock.calls[0] as unknown[])[0]).toMatchObject({ name: 'g.txt' })
    expect((fromDocument.mock.calls[0] as unknown[])[2]).toMatchObject({ goal: 'Understand checkout drop-off', audience: 'US mobile shoppers' })
    expect(drafted).toEqual({ objectives: ['Identify where shoppers stop', 'Understand what would make them pay'], rulesOnly: false })
  })

  it('reads the goal and audience themselves when there is no file, and starts empty when no model answers', async () => {
    const fromDocument = vi.fn(async () => ({ name: '', goal: '', audience: '', objectives: ['Identify a', 'Understand b'], links: [] }))
    await draftObjectives({ goal: 'Understand checkout drop-off', audience: 'US mobile shoppers' }, { fromDocument })
    expect(((fromDocument.mock.calls[0] as unknown[])[0] as { text: string }).text).toContain('Understand checkout drop-off')
    const failed = await draftObjectives({ goal: 'g', audience: 'a' }, { fromDocument: async () => { throw new Error('no model') } })
    expect(failed).toEqual({ objectives: [], rulesOnly: true })
  })
})

describe('the research methods offered in the last step', () => {
  const confirmed = { name: 'Mobile checkout abandonment reasons', goal: 'Understand why customers abandon the checkout on mobile', audience: 'US mobile shoppers', objectives: ['Identify where shoppers stop', 'Understand what would make them pay'], questions: [{ text: 'What made you stop before paying?', kind: 'open-end' as const }] }

  it('offers at most three, the AI’s order first with its reason, from everything the researcher confirmed', async () => {
    const rank = vi.fn(async () => ({ order: ['usability-testing', 'website-digital-journeys', 'prototype-testing', 'concept-testing'] as const, reason: 'You want to watch shoppers check out.' }))
    const picks = await rankMethods(confirmed, { rank: rank as never })
    expect(picks.ids).toEqual(['usability-testing', 'website-digital-journeys', 'prototype-testing'])
    expect(picks.ids.length).toBeLessThanOrEqual(MAX_METHOD_PICKS)
    expect(picks).toMatchObject({ reason: 'You want to watch shoppers check out.', recommended: true, rulesOnly: false })
    const brief = (rank.mock.calls[0] as unknown[])[0] as string
    for (const part of ['Mobile checkout abandonment reasons', 'US mobile shoppers', 'Identify where shoppers stop', 'What made you stop before paying?']) expect(brief).toContain(part)
  })

  it('ends with Custom when fewer than three fit, and ranks by rules when no model answers', async () => {
    const one = await rankMethods({ ...confirmed, goal: 'Learn about zzz', objectives: [], questions: [], name: 'Zzz' }, { rank: async () => ({ order: ['concept-testing'] }) })
    expect(one.ids[0]).toBe('concept-testing')
    expect(one.ids.at(-1)).toBe('unknown')
    expect(one.ids.length).toBeLessThanOrEqual(MAX_METHOD_PICKS)
    const none = await rankMethods({ ...confirmed, name: 'Zzz', goal: 'Zzz qqq', audience: 'Zzz', objectives: [], questions: [] }, { rank: async () => ({ order: [] }) })
    expect(none).toMatchObject({ ids: ['unknown'], recommended: false })
    const rules = await rankMethods(confirmed, { rank: async () => { throw new Error('no model') } })
    expect(rules.rulesOnly).toBe(true)
    expect(rules.ids.length).toBeGreaterThan(0)
    expect(rules.ids.length).toBeLessThanOrEqual(MAX_METHOD_PICKS)
  })
})
