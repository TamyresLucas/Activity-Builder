import { describe, expect, it } from 'vitest'
import { buildActivity, type Proposal } from '../ai/intake'
import { planForAgent, runAgentTool, type AgentState } from '../intake/agent'
import { emptyDraft } from '../intake/system'
import { blankQuestion, seedActivityFor } from '../data/seed'
import { evaluate } from '../quality/evaluate'
import { studyDetailLines, type Question } from '../types'
import { restore } from '../state/useActivity'

// Tamy, 2026-11-16: Zolin's items 3 and 4 (study details in their own fields, a URL on screen recording questions), 3- or 5-point scales only, and the Description element.
const start = (): AgentState => ({ draft: emptyDraft(), ask: null, asked: 0 })
const PLAN = { goal: 'Understand why shoppers abandon the checkout on desktop.', audience: 'US adults who shopped online in the last month', objectives: ['Identify where shoppers get stuck in the checkout', 'Understand what makes shoppers leave before paying'] }

describe('rating scales in the setup chat', () => {
  it('takes 3 or 5 points and refuses 7 or 10', () => {
    for (const points of [7, 10]) {
      const r = runAgentTool(start(), 'add_questions', { written_by: 'assistant', questions: [{ text: 'How easy was it to pay for your order today?', kind: 'rating', scale_points: points }] })
      expect(r.result.ok).toBe(false)
      expect(String(r.result.error)).toContain('3, 5')
    }
    expect(runAgentTool(start(), 'add_questions', { written_by: 'assistant', questions: [{ text: 'How easy was it to pay for your order today?', kind: 'rating', scale_points: 5 }] }).result.ok).toBe(true)
  })
})

describe('study details', () => {
  it('are written with update_plan, kept apart from the goal, and shown to the assistant', () => {
    const s = runAgentTool(start(), 'update_plan', { ...PLAN, links: ['https://example.com/checkout'], task_minutes: 10, device: 'desktop', material: ['Fresh in five'] }).state
    expect(s.draft.goal).toBe(PLAN.goal)
    expect(s.draft.details).toEqual({ links: ['https://example.com/checkout'], taskMinutes: 10, device: 'desktop', material: ['Fresh in five'] })
    expect(planForAgent(s.draft)).toContain('Study details: Links: https://example.com/checkout')
    // A later call changes only the field it gives.
    const next = runAgentTool(s, 'update_plan', { stimuli: 3 }).state
    expect(next.draft.details).toMatchObject({ links: ['https://example.com/checkout'], stimuli: 3 })
  })

  it('go with the built study, and a mobile study is set to mobile', () => {
    const proposal = { name: 'Pack test', goal: PLAN.goal, audience: PLAN.audience, objectives: PLAN.objectives, questions: [], settings: {}, intro: '', outro: '', clarifications: [], details: { device: 'mobile' as const, stimuli: 2 } } satisfies Proposal
    const built = buildActivity(proposal, 'ai-interview', 'Project')
    expect(built.studyDetails).toEqual({ device: 'mobile', stimuli: 2 })
    expect(built.options).toMatchObject({ mobile: true, computer: false })
    expect(studyDetailLines(built.studyDetails)).toEqual(['Images or videos shown: 2', 'Device: mobile'])
  })
})

describe('where each link goes (Tamy, 2026-12-04: "AI needs to identify where links should go")', () => {
  const LINKS = [
    { url: 'https://example.com/checkout', goes_to: 'question' },
    { url: 'https://example.com/reward', goes_to: 'goodbye', label: 'Claim your gift card' },
  ]

  it('splits the links the assistant gives into question links and goodbye links, and shows both to it', () => {
    const s = runAgentTool(start(), 'update_plan', { ...PLAN, links: LINKS }).state
    expect(s.draft.details?.links).toEqual(['https://example.com/checkout'])
    expect(s.draft.details?.goodbyeLinks).toEqual([{ url: 'https://example.com/reward', label: 'Claim your gift card' }])
    expect(planForAgent(s.draft)).toContain('Links in the goodbye message: Claim your gift card: https://example.com/reward')
    // Every link is given each time: a goodbye link given alone replaces the question link too.
    expect(runAgentTool(s, 'update_plan', { links: [LINKS[1]] }).state.draft.details?.links).toBeUndefined()
  })

  it('puts a goodbye link in the goodbye message, once, after what it is for', () => {
    const s = runAgentTool(start(), 'update_plan', { ...PLAN, links: LINKS }).state
    const proposal = { name: 'Checkout', goal: PLAN.goal, audience: PLAN.audience, objectives: PLAN.objectives, questions: [], settings: {}, intro: '', outro: '', clarifications: [], details: s.draft.details } satisfies Proposal
    const built = buildActivity(proposal, 'ai-interview', 'Project')
    expect(built.goodbye).toMatch(/\n\nClaim your gift card: https:\/\/example\.com\/reward$/)
    expect(built.goodbye).not.toContain('https://example.com/checkout')
    expect(built.backgroundContext ?? '').not.toContain('https://')
    const own = buildActivity({ ...proposal, goodbye: 'Thanks! Get your reward at https://example.com/reward' }, 'ai-interview', 'Project')
    expect(own.goodbye).toBe('Thanks! Get your reward at https://example.com/reward')
  })
})

describe('a link on a screen recording question', () => {
  it('is kept in its own field, and only on screen recording', () => {
    const s = runAgentTool(start(), 'add_questions', {
      written_by: 'assistant',
      questions: [
        { text: 'Please share your screen while you buy a coffee on our site.', kind: 'screen-recording', url: 'https://example.com/shop' },
        { text: 'What, if anything, made the checkout hard to finish?', kind: 'open-end', url: 'https://example.com/shop' },
      ],
    }).state
    expect(s.draft.questions[0].url).toBe('https://example.com/shop')
    expect(s.draft.questions[1].url).toBeUndefined()
    const built = buildActivity({ name: 'Shop', goal: PLAN.goal, audience: PLAN.audience, objectives: PLAN.objectives, questions: s.draft.questions, settings: {}, intro: '', outro: '', clarifications: [] }, 'ai-interview', 'Project')
    expect(built.questions[0].url).toBe('https://example.com/shop')
  })
})

describe('a Description element saved before descriptions were removed (Tamy, 2026-12-14)', () => {
  it('opens as an open-end question with the same text and stimulus', () => {
    const base = seedActivityFor('ai-interview')
    const stimulus = { name: 'concept.png', size: '1 KB', kind: 'image' as const, caption: 'Look at this concept' }
    const old = { ...blankQuestion('open-end'), kind: 'description', text: 'You will now see a new snack concept.', stimulus } as unknown as Question
    const restored = restore({ ...base, questions: [old, ...base.questions] })
    expect(restored.questions[0]).toMatchObject({ kind: 'open-end', text: 'You will now see a new snack concept.', stimulus: { name: 'concept.png' } })
    expect(restored.questions).toHaveLength(base.questions.length + 1)
  })
})

describe('empty fields the researcher has not filled yet (Tamy, 2026-11-16)', () => {
  const base = () => ({ ...seedActivityFor('ai-interview'), dismissed: [] })
  it('an empty question text or empty answer options show nothing on the card and are not errors', () => {
    const empty = { ...blankQuestion('select-one'), text: '' }
    const report = evaluate({ ...base(), questions: [empty] })
    expect(report.byTarget[empty.id]).toBeUndefined()
    expect(report.errors).toBe(0)
  })
  it('a choice question with fewer than two options is still called out', () => {
    const q = { ...blankQuestion('select-one'), text: 'Which of these plans did you choose last month?', options: ['Basic'] }
    const report = evaluate({ ...base(), questions: [q] })
    expect(report.byTarget[q.id]?.some((f) => f.rule === 'ERR-3')).toBe(true)
  })
})
