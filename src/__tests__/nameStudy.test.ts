import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../ai/askJson', () => ({ askJson: vi.fn() }))
import { askJson } from '../ai/askJson'
import { nameStudy } from '../ai/intake'
import { nameFromGoal, ruleNamed } from '../intake/system'

beforeEach(() => {
  vi.mocked(askJson).mockReset()
})

const goal = 'Understand how satisfied students are with the new campus facilities.'

describe('nameStudy (model answers written by hand)', () => {
  it('uses the AI name, without quotes or a final stop', async () => {
    vi.mocked(askJson).mockResolvedValue({ name: '"Campus facilities satisfaction."' })
    expect(await nameStudy({ goal })).toBe('Campus facilities satisfaction')
  })
  it('a name too short or missing is no name', async () => {
    vi.mocked(askJson).mockResolvedValue({ name: 'A' })
    expect(await nameStudy({ goal })).toBe('')
    vi.mocked(askJson).mockResolvedValue({})
    expect(await nameStudy({ goal })).toBe('')
  })
  it('sends the goal, objectives and questions', async () => {
    vi.mocked(askJson).mockResolvedValue({ name: 'Campus facilities satisfaction' })
    await nameStudy({ goal, objectives: ['Understand satisfaction with each facility'], questions: ['How satisfied are you with the library?'] })
    const sent = JSON.stringify(vi.mocked(askJson).mock.calls[0][1])
    expect(sent).toContain('library')
    expect(sent).toContain('Understand satisfaction')
  })
})

describe('ruleNamed', () => {
  it('is true for no name and for the rules’ name from the goal', () => {
    expect(ruleNamed({ name: '', goal })).toBe(true)
    expect(ruleNamed({ name: 'New research activity', goal })).toBe(true)
    expect(ruleNamed({ name: nameFromGoal(goal), goal })).toBe(true)
  })
  it('is false for a name someone gave', () => {
    expect(ruleNamed({ name: 'Campus pulse', goal })).toBe(false)
  })
})
