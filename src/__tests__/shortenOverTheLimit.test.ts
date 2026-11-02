import { describe, expect, it } from 'vitest'
import { blankQuestion, seedActivityFor } from '../data/seed'
import { estimateMinutes, minimumMinutes } from '../methods'
import { planShorten, questionsOverTheLimit } from '../shorten'
import type { Activity, Question } from '../types'

const study = (questions: Question[]): Activity => ({ ...seedActivityFor('ai-interview'), questions })
const open = (id: string, objectiveId?: string): Question => ({ ...blankQuestion('open-end'), id, text: `Question ${id}`, followUps: 0, objectiveId })

describe('Shorten the interview when the questions alone are too many', () => {
  it('removes nothing when the questions fit', () => {
    const a = study(Array.from({ length: 18 }, (_, i) => open(`q${i}`)))
    expect(questionsOverTheLimit(a)).toEqual([])
  })
  it('removes the last questions until the time without probes fits, since lowering probes cannot help', () => {
    const a = study(Array.from({ length: 22 }, (_, i) => open(`q${i}`)))
    expect(estimateMinutes(a)).toBeGreaterThan(30)
    const removed = questionsOverTheLimit(a)
    expect(removed).toEqual(['q21', 'q20', 'q19', 'q18'])
    expect(minimumMinutes({ ...a, questions: a.questions.filter((q) => !removed.includes(q.id)) })).toBeLessThanOrEqual(30)
  })
  it('keeps the only question of a learning objective while another can go', () => {
    const questions = Array.from({ length: 20 }, (_, i) => open(`q${i}`, 'o1'))
    questions[19] = open('q19', 'o2')
    const removed = questionsOverTheLimit(study(questions))
    expect(removed).toEqual(['q18', 'q17'])
    expect(removed).not.toContain('q19')
  })
  it('is what the plan does when there is nothing else to remove or combine, in place of lowering probes', () => {
    const plan = planShorten(study(Array.from({ length: 22 }, (_, i) => open(`q${i}`))), [])
    expect(plan.lowerProbes).toBe(false)
    expect(plan.remove).toEqual(['q21', 'q20', 'q19', 'q18'])
    expect(planShorten(study(Array.from({ length: 5 }, (_, i) => open(`q${i}`))), []).lowerProbes).toBe(true)
  })
})
