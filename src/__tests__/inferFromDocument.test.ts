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
    expect(out).toEqual({ name: 'Meal kit retention', goal: 'Learn why subscribers stay.', audience: 'US subscribers', objectives: [], links: [] })
    const system = askJson.mock.calls[0][0] as string
    expect(system).toContain('"name": string, "goal": string, "audience": string')
  })

  it('tells the AI the project market (the United States) for an audience the document does not place', async () => {
    askJson.mockResolvedValue({ name: 'n', goal: 'g', audience: 'US adults who subscribe to a meal kit' })
    await inferFromDocument(file, '')
    const system = askJson.mock.calls[0][0] as string
    expect(system).toContain('The project\'s market is the United States')
    expect(system).toContain('never replace a country it names')
    // Not asked for when the audience is already known: nothing to place.
    askJson.mockClear()
    askJson.mockResolvedValue({ name: 'n' })
    await inferFromDocument(file, '', { goal: 'Learn why subscribers stay.', audience: 'Adults in Canada who subscribe.' })
    expect(askJson.mock.calls[0][0] as string).not.toContain('The project\'s market')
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
