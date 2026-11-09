import { describe, expect, it, vi, beforeEach } from 'vitest'

vi.mock('../ai/askJson', () => ({ askJson: vi.fn() }))
import { askJson } from '../ai/askJson'
import { inferFromDocument, NAME_SYSTEM, nameStudy, otherNamesLine, STUDY_NAME_RULE } from '../ai/intake'
import { nameFromGoal } from '../intake/system'
import { analyzeImport } from '../scratchImport'

const asked = vi.mocked(askJson)
const userText = (call: number) => ((asked.mock.calls[call][1] as { parts: { text: string }[] }[])[0].parts[0].text)

describe('the rules name a study from its goal (Topic + angle, 2 to 6 words)', () => {
  it('leaves out the label, the opening verb and the reason, and never ends on a small word', () => {
    expect(nameFromGoal('Understand why customers abandon the checkout on mobile, so we can decide what to fix first.')).toBe('Customers abandon the checkout on mobile')
    expect(nameFromGoal('Research goal: Understand why customers abandon the checkout on mobile.')).toBe('Customers abandon the checkout on mobile')
    expect(nameFromGoal('Learn how parents choose snacks for their kids so that we can plan the new range')).toBe('Parents choose snacks for their kids')
    expect(nameFromGoal('Explore what shoppers think of the new packaging to decide on the launch')).toBe('Shoppers think of the new packaging')
    expect(nameFromGoal('Understand how families decide what to cook each week')).toBe('Families decide what to cook')
    expect(nameFromGoal('Why?')).toBe('New research study')
  })
})

describe('the AI names a study by one rule, told the project’s other studies', () => {
  beforeEach(() => asked.mockReset())

  it('uses the same naming rule in study-naming and document-read', () => {
    expect(NAME_SYSTEM).toContain(STUDY_NAME_RULE)
    expect(STUDY_NAME_RULE).toMatch(/2 to 6 words/)
    expect(STUDY_NAME_RULE).toMatch(/dates/)
    expect(STUDY_NAME_RULE).toMatch(/not "Mobile checkout churn"/)
  })

  it('lists the other study names for study-naming and document-read, and nothing when there are none', async () => {
    asked.mockResolvedValue({ name: 'Mobile checkout drop-off' })
    await nameStudy({ goal: 'Understand checkout drop-off', otherStudyNames: ['Decision Drivers', 'Subscriber Study'] })
    expect(userText(0)).toContain('Other studies in this project (give this one a different name): Decision Drivers | Subscriber Study')
    await inferFromDocument({ name: 'g.txt', type: 'TXT', text: 'A guide' }, '', { otherStudyNames: ['Decision Drivers'] })
    expect(userText(1)).toContain('Other studies in this project (give this one a different name): Decision Drivers')
    expect(otherNamesLine([])).toBe('')
  })

  it('passes the project’s study names from Analyze to the document reading', async () => {
    const fromDocument = vi.fn(async () => ({ name: 'Mobile checkout drop-off', goal: '', audience: '', objectives: [], links: [] }))
    const read = await analyzeImport({ name: 'g.txt', type: 'TXT', text: '1. What made you stop before paying?' }, { fromDocument, researchType: async () => ({ type: 'unknown' as const }) }, ['Decision Drivers'])
    expect((fromDocument.mock.calls[0] as unknown[])[2]).toMatchObject({ otherStudyNames: ['Decision Drivers'] })
    expect(read.name).toBe('Mobile checkout drop-off')
  })
})
