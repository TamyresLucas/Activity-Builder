import { describe, expect, it, vi } from 'vitest'
import type { Proposal } from '../ai/intake'
import { conversationText } from '../ai/useIntake'
import { advanceIntake, type IntakeAi } from '../intake/flow'
import { stepFor, talksToAssistant } from '../intake/converse'
import type { Ask } from '../intake/system'

const noAi = (converse?: IntakeAi['converse']): IntakeAi => ({
  fromDocument: vi.fn(async () => {
    throw new Error('no model')
  }),
  options: vi.fn(async () => {
    throw new Error('no model')
  }),
  full: vi.fn(async () => {
    throw new Error('no model')
  }),
  ...(converse ? { converse } : {}),
})

async function chat(turns: string[], ai: IntakeAi) {
  let previous: Proposal | null = null
  let pending: Ask | null = null
  const log: { asked: string | undefined; intro: string; questions: string[] }[] = []
  for (const text of turns) {
    const r = await advanceIntake({ text, file: null, previous, pending, mode: 'as-written' }, ai)
    previous = r.proposal
    pending = r.pending
    log.push({ asked: r.pending?.kind, intro: r.proposal.intro, questions: r.proposal.clarifications.map((c) => c.question) })
  }
  return { proposal: previous!, log }
}

const RATING = '1. How satisfied are you with delivery?'

describe('a message that talks to the assistant', () => {
  it('is told apart from an answer by rules, before the AI is asked', () => {
    for (const t of ['Can you suggest some goals?', 'what would you ask here?', 'Help me brainstorm the audience', 'I’m not sure what to focus on', 'any ideas for objectives', 'Why subscribers cancel?'])
      expect(talksToAssistant(t), t).toBe(true)
    for (const t of ['5 points', 'US adults who cancelled a meal kit', 'Understand why subscribers cancel', '1. How was it?\n2. Why?\n3. What next?']) expect(talksToAssistant(t), t).toBe(false)
  })

  it('says which step the chat is on', () => {
    expect(stepFor({ modeAsk: true })).toMatch(/improve what they brought/)
    expect(stepFor({ pending: { kind: 'goal', intro: '', clarification: { question: 'What do you want to learn?' } } })).toBe('The answer to: What do you want to learn?')
    expect(stepFor({ hasPlan: true })).toMatch(/study plan/)
    expect(stepFor({ hasPlan: true, methodChosen: true, methods: ['Churn / Exit Interviews', 'Custom'] })).toContain('most relevant first: Churn / Exit Interviews, Custom. Recommend only one of these')
    expect(stepFor({})).toMatch(/What they want to learn/)
  })

  it('gets a reply when the rules cannot use it, and the same question stays', async () => {
    const converse = vi.fn<NonNullable<IntakeAi['converse']>>(async () => ({ intent: 'conversation', reply: 'Most teams use 5 points. Which suits you?' }))
    const { proposal, log } = await chat([RATING, 'hmm, it depends on the team really'], noAi(converse))
    expect(converse).toHaveBeenCalledOnce()
    expect(converse.mock.calls[0][1].step).toContain('The answer to:')
    expect(log.map((l) => l.asked)).toEqual(['scale', 'scale'])
    expect(log[1].intro).toBe('Most teams use 5 points. Which suits you?')
    expect(log[1].questions).toEqual(log[0].questions)
    expect(proposal.questions[0].scale).toBeUndefined()
  })

  it('carries on with a reply that pointed back at the conversation, once the AI makes it stand on its own', async () => {
    const converse = vi.fn<NonNullable<IntakeAi['converse']>>(async () => ({ intent: 'answer', message: '5 points: 1 = Poor, 5 = Excellent' }))
    const { proposal, log } = await chat([RATING, 'the second one you said'], noAi(converse))
    expect(proposal.questions[0].scale?.max).toBe(5)
    expect(log[1].asked).not.toBe('scale')
  })

  it('is not asked again when the hook already read the message as an answer, and with no model the chat says it couldn’t use it', async () => {
    const converse = vi.fn<NonNullable<IntakeAi['converse']>>(async () => ({ intent: 'conversation', reply: 'x' }))
    const first = await advanceIntake({ text: RATING, file: null, previous: null, pending: null, mode: 'as-written' }, noAi(converse))
    const read = await advanceIntake({ text: 'it depends', file: null, previous: first.proposal, pending: first.pending, mode: 'as-written', conversed: true }, noAi(converse))
    expect(converse).not.toHaveBeenCalled()
    expect(read.proposal.intro).toContain('I didn’t quite follow that.')
    const failing = vi.fn<NonNullable<IntakeAi['converse']>>(async () => {
      throw new Error('no model')
    })
    const offline = await advanceIntake({ text: 'it depends', file: null, previous: first.proposal, pending: first.pending, mode: 'as-written' }, noAi(failing))
    expect(offline.proposal.intro).toContain('I didn’t quite follow that.')
  })

  it('sends the AI the recent conversation, with what the assistant asked', () => {
    const text = conversationText([
      { id: '1', role: 'user', text: 'Onboarding', at: new Date() },
      { id: '2', role: 'ai', text: '', at: new Date(), proposal: { intro: 'Thanks.', clarifications: [{ question: 'Why does it matter?' }] } as unknown as Proposal },
      { id: '3', role: 'ai', text: 'Here are three ideas.', at: new Date(), conversation: true, followUp: 'The research method comes next.' },
    ])
    expect(text).toBe('Researcher: Onboarding\nAssistant: Thanks. Why does it matter?\nAssistant: Here are three ideas. The research method comes next.')
  })
})

describe('intake-conversation and an attached file', () => {
  it('gets the file the researcher attached, as its own section after their message', async () => {
    const spy = vi.spyOn(await import('../ai/askJson'), 'askJson').mockResolvedValue({ intent: 'conversation', reply: 'The guide has 12 questions.' } as never)
    const { converseIntake } = await import('../ai/intake')
    const read = await converseIntake('No, just analyze it', { step: 'improve or build as written', plan: '', conversation: '', files: [{ name: 'guide.docx', type: 'DOCX', text: 'Q1. How did you find checkout?' }] })
    expect(read).toEqual({ intent: 'conversation', reply: 'The guide has 12 questions.' })
    const parts = (spy.mock.calls[0][1] as { parts: { text: string }[] }[])[0].parts
    expect(parts[0].text).toContain('Their latest message:\nNo, just analyze it')
    expect(parts[1].text).toBe('\n\nAttached file "guide.docx":\nQ1. How did you find checkout?')
    spy.mockRestore()
  })
})
