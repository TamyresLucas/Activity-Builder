import { beforeEach, describe, expect, it, vi } from 'vitest'
import { askJson } from '../ai/askJson'
import { reviewActivity, unaddressedObjectives } from '../ai/review'
import { rejectGoalRewrite } from '../ai/brief'
import { fixByRules, fixWithAI } from '../ai/fix'
import { coverageKey } from '../ai/wording'
import { blankQuestion, seedActivity } from '../data/seed'
import { allFindings } from '../quality/evaluate'
import type { Activity } from '../types'

vi.mock('../ai/askJson', () => ({ askJson: vi.fn() }))

const study = (): Activity => ({
  ...seedActivity(),
  learningObjectives: [
    { id: 'o1', text: 'Understand why subscribers stay.' },
    { id: 'o2', text: 'Learn more about delivery.' },
  ],
  questions: [{ ...blankQuestion('open-end'), id: 'a', text: 'Why do you stay subscribed to the meal kit?', objectiveId: 'o1' }],
})

beforeEach(() => vi.mocked(askJson).mockReset())

describe('question recommendations are rooted in the learning objectives not addressed yet', () => {
  it('lists the objectives no question is linked to, or those the AI found uncovered while its reading stands', () => {
    const a = study()
    expect(unaddressedObjectives(a).map((o) => o.id)).toEqual(['o2'])
    const reviewed = { ...a, coverageReview: { key: coverageKey(a), gaps: [{ objectiveId: 'o1', note: 'n' }] } }
    expect(unaddressedObjectives(reviewed).map((o) => o.id)).toEqual(['o1'])
  })

  it('keeps one clean question for each such objective, with its note, and drops the rest', async () => {
    vi.mocked(askJson).mockResolvedValue({
      issues: [],
      recommendations: [
        { objective: 2, note: 'The objective ‘Learn more about delivery’ is not addressed yet; this question connects to it directly.', text: 'How  does delivery  shape your satisfaction ?', kind: 'open-end', label: 'Delivery' },
        { objective: 1, text: 'A question for an objective that already has one?', kind: 'open-end' },
        { objective: 2, text: 'A second one for the same objective?', kind: 'open-end' },
        { text: 'A question rooted in no objective?', kind: 'open-end' },
      ],
    })
    const { recommendations } = await reviewActivity(study())
    expect(recommendations).toHaveLength(1)
    expect(recommendations[0]).toMatchObject({ text: 'How does delivery shape your satisfaction?', objectiveId: 'o2' })
    expect(recommendations[0].note).toContain('not addressed yet')
  })
})

describe('the AI notes on how a learning objective is written', () => {
  const reviewed = (): Activity => {
    const a = study()
    return { ...a, coverageReview: { key: coverageKey(a), gaps: [], wording: [{ objectiveId: 'o2', note: 'Name what to learn about delivery, not just that you want to learn more.', suggestion: 'Identify how delivery speed and condition shape satisfaction.' }] } }
  }

  it('is a note on the objectives with the rewritten objective as its suggestion', () => {
    const f = allFindings(reviewed()).find((x) => x.rule === 'QLT-OBJWORD')!
    expect(f).toMatchObject({ target: 'objectives', related: 'o2', suggestion: { field: 'objective', value: 'Identify how delivery speed and condition shape satisfaction.' } })
  })

  it('is applied in place, keeping the links', async () => {
    const a = reviewed()
    const f = allFindings(a).find((x) => x.rule === 'QLT-OBJWORD')!
    expect(fixByRules(a, [f])).toBeNull()
    const fix = await fixWithAI(a, [f])
    expect(fix).toEqual({ kind: 'objectives', objectives: ['Understand why subscribers stay.', 'Identify how delivery speed and condition shape satisfaction.'], links: [1] })
    expect(askJson).not.toHaveBeenCalled()
  })
})

describe('a rewrite of the research goal meets the builder’s requirements', () => {
  it('is 150 to 500 characters and passes the checklist’s own patterns', () => {
    const ok = 'Understand why returning customers abandon an online grocery order and which steps of ordering make it hard to finish, so the team can fix the biggest obstacles first and keep more customers ordering with us.'
    expect(rejectGoalRewrite(ok)).toBeNull()
    expect(rejectGoalRewrite('Understand why.')).toContain('characters')
    expect(rejectGoalRewrite(`Prove that customers love us, because ${'we want to be sure '.repeat(8)}`)).toContain('G')
  })
})
