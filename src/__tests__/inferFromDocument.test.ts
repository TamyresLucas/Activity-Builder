import { beforeEach, describe, expect, it, vi } from 'vitest'

const askJson = vi.fn()
vi.mock('../ai/askJson', () => ({ askJson: (...args: unknown[]) => askJson(...args) }))

import { inferFromDocument } from '../ai/intake'

const file = { name: 'brief.docx', type: 'DOCX', text: 'We run a meal kit service. We want to know why people stay.' }

describe('inferFromDocument: one read for everything still missing', () => {
  beforeEach(() => askJson.mockReset())

  it('asks for the goal, the audience and a name when none is known', async () => {
    askJson.mockResolvedValue({ name: ' Meal kit retention ', goal: 'Learn why subscribers stay.', audience: 'US subscribers' })
    const out = await inferFromDocument(file, '')
    expect(out).toEqual({ name: 'Meal kit retention', goal: 'Learn why subscribers stay.', audience: 'US subscribers' })
    const system = askJson.mock.calls[0][0] as string
    expect(system).toContain('"name": string, "goal": string, "audience": string')
  })

  it('asks only for what is missing, hands over what is known, and keeps the known value', async () => {
    askJson.mockResolvedValue({ name: 'Meal kit retention', audience: 'US subscribers' })
    const out = await inferFromDocument(file, 'for the Q3 review', { goal: 'Learn why subscribers stay.' })
    expect(out.goal).toBe('Learn why subscribers stay.')
    const [system, contents] = askJson.mock.calls[0] as [string, { parts: { text: string }[] }[]]
    expect(system).toContain('"name": string, "audience": string')
    expect(system).not.toContain('"goal": string')
    expect(contents[0].parts[0].text).toContain('Already known (do not repeat it, use it as context): goal: Learn why subscribers stay.')
    expect(contents[0].parts[0].text).toContain('The researcher wrote: for the Q3 review')
  })
})
