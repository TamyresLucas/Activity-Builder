import { describe, expect, it, vi } from 'vitest'
import type { Proposal } from '../ai/intake'
import { advanceIntake, type IntakeAi } from '../intake/flow'
import { asksWhy, leavesItToTheAi } from '../intake/reply'
import type { Ask } from '../intake/system'

const noAi = (): IntakeAi => ({
  fromDocument: vi.fn(async () => {
    throw new Error('the AI must not be called')
  }),
  options: vi.fn(async () => {
    throw new Error('the AI must not be called')
  }),
  full: vi.fn(async () => {
    throw new Error('the AI must not be called')
  }),
})

/** Plays the turns of a chat; each message answers what the system asked last. */
async function chat(turns: string[], ai: IntakeAi = noAi()) {
  let previous: Proposal | null = null
  let pending: Ask | null = null
  const log: { asked: string | undefined; intro: string }[] = []
  for (const text of turns) {
    const r = await advanceIntake({ text, file: null, previous, pending, mode: 'as-written' }, ai)
    previous = r.proposal
    pending = r.pending
    log.push({ asked: r.pending?.kind, intro: r.proposal.intro })
  }
  return { proposal: previous!, log }
}

const RATING = '1. How satisfied are you with delivery?'

describe('what the researcher says besides the plain answer', () => {
  it('knows a question about what is being asked, and a leave-it-to-you', () => {
    for (const t of ['what is a scale?', 'What do you mean?', 'why do you need this', 'I don’t understand', 'can you explain that']) expect(asksWhy(t), t).toBe(true)
    for (const t of ['5 points', 'Understand why subscribers cancel', 'Why do subscribers cancel?']) expect(asksWhy(t), t).toBe(false)
    // "Not sure" leaves it to the AI too (Tamy, 2026-11-16): a standard choice is made, not the question asked again.
    for (const t of ['skip', 'You decide', 'your choice.', 'up to you', 'not sure']) expect(leavesItToTheAi(t), t).toBe(true)
    for (const t of ['5 points', 'skip the second one', 'the blue one']) expect(leavesItToTheAi(t), t).toBe(false)
  })

  it('explains what a scale is and asks again, instead of "I couldn’t use that"', async () => {
    const { log } = await chat([RATING, 'what is a scale?', '5 points: 1 = Poor, 5 = Excellent'])
    expect(log.map((l) => l.asked)).toEqual(['scale', 'scale', 'goal'])
    expect(log[1].intro).toContain('A rating question needs a scale so respondents know what the numbers mean')
    expect(log[1].intro).not.toContain('I didn’t quite follow that')
  })

  it('does not take a question about the goal for the goal', async () => {
    const { proposal, log } = await chat([RATING, '5 points', 'what is a research goal?'])
    expect(log[2].asked).toBe('goal')
    expect(proposal.goal).toBe('')
    expect(log[2].intro).toContain('The research goal says what you want to learn and why it matters')
  })

  it('uses a standard 5-point scale when the researcher leaves it to the AI', async () => {
    const { proposal, log } = await chat([RATING, 'you decide'])
    expect(proposal.questions[0].scale?.max).toBe(5)
    expect(log[1].asked).not.toBe('scale')
    expect(log[1].intro).toContain('I used a 5-point scale')
  })

  it('makes a change to an earlier answer while another question waits, and keeps asking', async () => {
    const { proposal, log } = await chat([RATING, '5 points', 'Understand why subscribers stay with the service.', 'change the goal to Learn why subscribers cancel in the first month'])
    expect(proposal.goal).toBe('Learn why subscribers cancel in the first month')
    expect(log[3].intro).toContain('Done.')
    expect(log[3].asked).toBe('audience')
  })

  it('takes an audience that comes with the goal, and learning objectives listed in the same answer', async () => {
    const { proposal, log } = await chat([RATING, '5 points', 'We want to know why people cancel. Audience: US adults who cancelled in the last 3 months.'])
    expect(proposal.audience).toContain('US adults')
    expect(log[2].asked).not.toBe('audience')
  })

  it('still repeats the question, with a note, when the reply is none of these', async () => {
    const { log } = await chat([RATING, 'the blue one', '3 points'])
    expect(log.map((l) => l.asked)).toEqual(['scale', 'scale', 'goal'])
    expect(log[1].intro).toContain('I didn’t quite follow that')
  })
})
