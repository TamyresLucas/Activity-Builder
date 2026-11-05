import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../ai/askJson', () => ({ askJson: vi.fn() }))
import { askJson } from '../ai/askJson'
import { CANNOT_CONFIRM, CHECK_PLATFORM_TOOL, checkPlatform } from '../ai/platformFacts'
import { AGENT_TOOLS } from '../intake/agent'
import { toolDeclarationsFor } from '../ai/tools'

beforeEach(() => vi.mocked(askJson).mockReset())

describe('check_platform', () => {
  it('asks platform-facts with the question as the user turn, and passes on its answer', async () => {
    vi.mocked(askJson).mockResolvedValue({ status: 'not_supported', answer: 'Every participant gets every question.' })
    expect(await checkPlatform('Can I show 2 of the 6 URLs to each respondent?')).toEqual({ status: 'not_supported', answer: 'Every participant gets every question.' })
    const [, contents, , tier, managed] = vi.mocked(askJson).mock.calls[0]
    expect(contents).toEqual([{ role: 'user', parts: [{ text: 'Question: Can I show 2 of the 6 URLs to each respondent?' }] }])
    expect(tier).toBe('light')
    expect(managed).toMatchObject({ slug: 'platform-facts' })
  })

  it('says it cannot confirm when the model fails, answers in another shape, or there is no question', async () => {
    vi.mocked(askJson).mockRejectedValue(new Error('busy'))
    expect(await checkPlatform('Is there skip logic?')).toEqual(CANNOT_CONFIRM)
    vi.mocked(askJson).mockResolvedValue({ status: 'maybe', answer: 'x' })
    expect(await checkPlatform('Is there skip logic?')).toEqual(CANNOT_CONFIRM)
    vi.mocked(askJson).mockResolvedValue({ status: 'supported', answer: '' })
    expect(await checkPlatform('Is there skip logic?')).toEqual(CANNOT_CONFIRM)
    expect(await checkPlatform('  ')).toEqual(CANNOT_CONFIRM)
  })

  it('is a tool of both chats', () => {
    expect(AGENT_TOOLS).toContain(CHECK_PLATFORM_TOOL)
    expect(toolDeclarationsFor('ai-interview').map((t) => t.name)).toContain('check_platform')
  })
})
