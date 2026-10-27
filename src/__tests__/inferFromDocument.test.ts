import { beforeEach, describe, expect, it, vi } from 'vitest'

const askJson = vi.fn()
vi.mock('../ai/askJson', () => ({ askJson: (...args: unknown[]) => askJson(...args) }))

import { inferFromDocument } from '../ai/intake'

const file = { name: 'brief.docx', type: 'DOCX', text: 'We run a meal kit service. We want to know why people stay.' }

describe('inferFromDocument: one read for everything still missing', () => {
  beforeEach(() => askJson.mockReset())

  it('asks for the goal, the learning objectives and a name when none is known', async () => {
    askJson.mockResolvedValue({ name: ' Meal kit retention ', goal: 'Learn why subscribers stay.', audience: 'US subscribers' })
    const out = await inferFromDocument(file, '')
    // Whatever it says about an audience is not read: the audience profile is chosen from the project's.
    expect(out).toEqual({ name: 'Meal kit retention', goal: 'Learn why subscribers stay.', objectives: [], links: [] })
    const system = askJson.mock.calls[0][0] as string
    expect(system).toContain('"name": string, "goal": string, "objectives": string[]')
  })

  it('never asks the AI for an audience: it is the researcher\'s choice from the project\'s audience profiles', async () => {
    askJson.mockResolvedValue({ name: 'n', goal: 'g' })
    await inferFromDocument(file, '')
    const system = askJson.mock.calls[0][0] as string
    expect(system).not.toMatch(/audience/i)
  })

  it('asks only for what is missing, hands over what is known, and keeps the known value', async () => {
    askJson.mockResolvedValue({ name: 'Meal kit retention' })
    const out = await inferFromDocument(file, 'for the Q3 review', { goal: 'Learn why subscribers stay.' })
    expect(out.goal).toBe('Learn why subscribers stay.')
    const [system, contents] = askJson.mock.calls[0] as [string, { parts: { text: string }[] }[]]
    expect(system).toContain('"name": string, "objectives": string[]')
    expect(system).not.toContain('"goal": string')
    expect(contents[0].parts[0].text).toContain('Already known (do not repeat it, use it as context): goal: Learn why subscribers stay.')
    expect(contents[0].parts[0].text).toContain('The researcher wrote: for the Q3 review')
  })
})
