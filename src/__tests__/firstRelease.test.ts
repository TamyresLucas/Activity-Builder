import { describe, expect, it } from 'vitest'
import type { Proposal } from '../ai/intake'
import type { ChatMessage } from '../ai/useGeminiChat'
import { READ_CONFIRM } from '../intake/agent'
import { replyPlanCards } from '../intake/replyCards'
import { previewClose } from '../intake/improvements'
import { readReviewReply, reviewDoneText, reviewFindings, reviewListText } from '../reviewInChat'

const plan = (over: Partial<Proposal> = {}) => ({ name: '', goal: '', audience: '', questions: [], clarifications: [], ...over }) as Proposal
const ai = (id: string, proposal: Proposal) => ({ id, role: 'ai' as const, proposal })

describe('first release: the plan as cards in the replies, no Study Plan panel (Tamy, 2026-12-15)', () => {
  it('shows each part in the reply that writes it, and again only when it changes', () => {
    const goal = 'Learn why customers cancel, to decide what to fix first'
    const cards = replyPlanCards([
      ai('a', plan({ goal })),
      { id: 'u', role: 'user' },
      ai('b', plan({ goal, audience: 'Customers who cancelled', objectives: ['Reasons', 'What would keep them'] })),
      ai('c', plan({ goal, audience: 'Customers who cancelled', objectives: ['Reasons', 'What would keep them'] })),
      ai('d', plan({ goal: `${goal} this quarter`, audience: 'Customers who cancelled', objectives: ['Reasons', 'What would keep them'] })),
    ])
    expect(cards.get('a')).toEqual(['goal'])
    expect(cards.get('b')).toEqual(['audience', 'objectives'])
    expect(cards.has('c')).toBe(false)
    expect(cards.get('d')).toEqual(['goal'])
  })

  it('shows nothing in the read-back of a file, nor before the goal, nor while the first goal pick is open', () => {
    const goal = 'Learn why customers cancel'
    expect(replyPlanCards([ai('a', plan({ goal, clarifications: [{ question: `${READ_CONFIRM} Is there anything else?` }] }))]).size).toBe(0)
    expect(replyPlanCards([ai('a', plan({ audience: 'Customers' }))]).size).toBe(0)
    expect(replyPlanCards([ai('a', plan({ goal, clarifications: [{ question: 'What decision?', about: 'purpose', choices: [{ label: 'Pricing' }] }] }))]).size).toBe(0)
  })

  it('says to click Improve my questions or Build study, not to use a switch', () => {
    expect(previewClose(true)).toBe('Click Improve my questions to make these changes, or Build study to keep your wording.')
    expect(previewClose(false)).not.toMatch(/turn (it )?off|leave it on/i)
  })
})

const review: ChatMessage = {
  id: 'r',
  role: 'ai',
  at: new Date(),
  text: 'I found …:',
  blocks: [
    { type: 'brief', items: [{ field: 'goal', note: 'Say which decision the findings serve' }] },
    { type: 'issues', items: [{ number: 3, kind: 'open-end', text: 'Do you like it?', tone: 'quality', note: 'Ask it as an open question.' }, { number: 1, kind: 'open-end', text: 'Hi', tone: 'quality', note: 'Remove this question.', remove: true }] },
    { type: 'recommendations', items: [{ id: 'rec-0', text: 'What would make you stay?', kind: 'open-end', note: 'No question covers retention.' }] },
  ],
}

describe('first release: the study review answered in the chat (Tamy, 2026-12-15)', () => {
  const findings = reviewFindings(review)

  it('lists the recommendations in the stepper’s order, numbered, with how to answer', () => {
    expect(findings.map((f) => f.id)).toEqual(['brief:goal', 'issue:1', 'issue:3', 'rec:rec-0'])
    const text = reviewListText(findings)
    expect(text).toMatch(/^1\. \*\*Research goal:\*\* Say which decision the findings serve\./)
    expect(text).toContain('2. **Question 1:** Remove this question.')
    expect(text).toContain('4. **Question to add:** Add “What would make you stay?”. No question covers retention.')
    expect(text).toContain('“all”, their numbers')
  })

  it('applies all, some, all but some, or none', () => {
    expect(readReviewReply('all', findings)?.answers).toEqual({ 'brief:goal': 'improve', 'issue:1': 'improve', 'issue:3': 'improve', 'rec:rec-0': 'accept' })
    expect(readReviewReply('Apply 1 and 4', findings)?.answers).toEqual({ 'brief:goal': 'improve', 'issue:1': 'dismiss', 'issue:3': 'dismiss', 'rec:rec-0': 'accept' })
    expect(readReviewReply('all except 2', findings)?.choice).toEqual({ kind: 'some', numbers: [1, 3, 4] })
    expect(readReviewReply('1, 2, 3, 4', findings)?.choice).toEqual({ kind: 'all' })
    expect(readReviewReply("Don't apply", findings)?.choice).toEqual({ kind: 'asWritten' })
    expect(readReviewReply('none', findings)?.answers['issue:3']).toBe('dismiss')
  })

  it('leaves anything else to the assistant', () => {
    expect(readReviewReply('make 2 shorter', findings)).toBeNull()
    expect(readReviewReply('why number 3?', findings)).toBeNull()
    expect(readReviewReply('apply 7', findings)).toBeNull()
  })

  it('says what it applied', () => {
    expect(reviewDoneText({ kind: 'all' }, 4)).toBe('Done: I applied all 4 recommendations.')
    expect(reviewDoneText({ kind: 'some', numbers: [1, 4] }, 4)).toBe('Done: I applied 1 and 4 and left 2 and 3 as they were.')
    expect(reviewDoneText({ kind: 'asWritten' }, 4)).toMatch(/didn’t apply any/)
  })
})

describe('asking for a review by typing it (first release has no Review study button)', () => {
  it('takes a bare "review" and close variants as a review request', async () => {
    const { isReviewRequest } = await import('../ai/reviewMode')
    for (const t of ['review', 'Review', 'review.', 'review please', 'please review', 'run a review', 'review it', 'review my study']) expect(isReviewRequest(t), t).toBe(true)
    for (const t of ['reviewer', 'preview', 'reviews from customers matter']) expect(isReviewRequest(t), t).toBe(false)
  })
})

describe('a brief typed as one paragraph with labels (Tamy, 2026-12-15: the whole message became the research goal)', () => {
  const brief = 'Goal: learn why meal kit customers order less after their first few deliveries. Audience: US adults who subscribed in the last 6 months and skipped 2+ weeks. Objectives: reasons for skipping, what would bring them back. My questions: 1. Why did you skip? 2. What would make you order again?'
  it('reads only the goal under its label', async () => {
    const { statedBrief, readMessage } = await import('../intake/system')
    const stated = statedBrief(brief)
    expect(stated.goal).toBe('learn why meal kit customers order less after their first few deliveries.')
    expect(stated.audience).toBe('US adults who subscribed in the last 6 months and skipped 2+ weeks.')
    expect(readMessage(brief).draft.goal).toBe('learn why meal kit customers order less after their first few deliveries.')
  })
  it('keeps a goal on its own line whole', async () => {
    const { statedBrief } = await import('../intake/system')
    expect(statedBrief('Research goal: understand how the brand name: Acme affects trust\nAudience: shoppers').goal).toBe('understand how the brand name: Acme affects trust')
  })
})
