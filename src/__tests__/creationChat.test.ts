import { describe, expect, it } from 'vitest'
import { creationChatTitle, fromStored, reconstructCreationChat, toStored, withCreationChat } from '../state/creationChat'
import { issuesSeedActivity, seedActivities } from '../data/seed'
import type { Activity } from '../types'

const all = [...seedActivities(), issuesSeedActivity()]

describe('the conversation that led to a study', () => {
  it('is written for every study that was not made in the New study chat, from what it says', () => {
    for (const a of all) {
      const chat = reconstructCreationChat(a)
      expect(chat.map((m) => m.role), a.name).toEqual(['user', 'ai', 'user', 'ai', 'user', 'ai'])
      // What the researcher described, the goal and audience the AI understood, the method they picked, the settings they confirmed.
      expect(chat[0].text).toContain(a.goal.trim())
      expect(chat[1].proposal).toEqual({ goal: a.goal, audience: a.audienceDescription, ...(a.audienceSelection ? { audienceSelection: a.audienceSelection } : {}), ...(a.learningObjectives?.length ? { objectives: a.learningObjectives.map((o) => o.text) } : {}) })
      expect(chat[2].text).toBe({ 'ai-interview': 'AI-led interview', 'live-interview': 'Live interview', 'self-paced': 'Self-paced activity' }[a.method])
      expect(chat[3].text).toContain('please confirm the settings')
      expect(chat[4].text).toContain('Translate from')
      expect(new Set(chat.map((m) => m.id)).size, 'unique ids').toBe(chat.length)
    }
  })

  it('asks about recording only for the method that records on video', () => {
    const ai = reconstructCreationChat(all.find((a) => a.method === 'ai-interview')!)
    const self = reconstructCreationChat(all.find((a) => a.method === 'self-paced')!)
    expect(ai[4].text).toMatch(/Record audio/)
    expect(self[4].text).not.toMatch(/Record audio/)
  })

  it('has times in order, ending before the study was last saved', () => {
    for (const a of all) {
      const times = reconstructCreationChat(a).map((m) => Date.parse(m.at))
      expect([...times].sort((x, y) => x - y)).toEqual(times)
      expect(times[times.length - 1]).toBeLessThanOrEqual(Date.parse(a.updatedAt))
    }
  })

  it('is given to every study, and the real one of a study made in the chat is kept', () => {
    for (const a of all) expect(withCreationChat(a).creationChat?.length, a.name).toBeGreaterThanOrEqual(5)
    const real = [{ id: 'm1', role: 'user' as const, text: 'I want to understand churn', at: '2026-10-16T10:00:00.000Z' }, { id: 'm2', role: 'ai' as const, text: 'I have created your study.', at: '2026-10-16T10:01:00.000Z' }]
    const made: Activity = { ...all[0], creationChat: real }
    expect(withCreationChat(made).creationChat).toBe(real)
  })

  it('always ends with the assistant: one saved ending with the researcher gets the assistant’s message about what it built', () => {
    for (const a of all) expect(withCreationChat(a).creationChat?.slice(-1)[0].role, a.name).toBe('ai')
    const endsWithUser = [{ id: 'm1', role: 'user' as const, text: 'I want to understand churn', at: '2026-10-16T10:00:00.000Z' }, { id: 'm2', role: 'user' as const, text: '* Default language: English', at: '2026-10-16T10:01:00.000Z' }]
    const fixed = withCreationChat({ ...all[0], creationChat: endsWithUser }).creationChat!
    expect(fixed.slice(0, 2)).toEqual(endsWithUser)
    expect(fixed).toHaveLength(3)
    expect(fixed[2].role).toBe('ai')
    expect(fixed[2].text).toContain('I have created your')
  })

  it('survives being saved: dates come back as dates, and the cards of the goal and audience with them', () => {
    const chat = reconstructCreationChat(all[0])
    const back = fromStored(chat)
    expect(back[0].at).toBeInstanceOf(Date)
    expect(back[1].proposal).toEqual(chat[1].proposal)
    expect(back[1].after).toBe(chat[1].after)
    expect(toStored(back)).toEqual(chat.map((m) => ({ file: undefined, ...m })))
    expect(JSON.parse(JSON.stringify(toStored(back)))).toEqual(JSON.parse(JSON.stringify(chat)))
  })

  it('shows Auto mode in the Decision Drivers sample: the questions, the goal and audience the AI inferred, the method, and no settings asked', () => {
    const drivers = seedActivities().find((a) => a.id === 'ai-interview')!
    const chat = drivers.creationChat!
    expect(chat.map((m) => m.role)).toEqual(['user', 'ai', 'user', 'ai', 'ai'])
    // The researcher's message has their own wording, also for the question Auto improved.
    for (const q of drivers.questions) expect(chat[0].text).toContain(drivers.improvements?.[`q:${q.id}:text`]?.original ?? q.text)
    expect(chat[0].text).not.toMatch(/goal|audience/i)
    // Auto mode doesn't show or ask to confirm the goal and audience it inferred: the chat goes straight to the method.
    expect(chat[1].proposal).toBeUndefined()
    expect(chat.map((m) => m.text)).not.toContain('Continue to method selection')
    expect(chat.slice(0, 4).map((m) => m.text).join('\n')).not.toMatch(/Translate from|please confirm the settings/)
    expect(chat[2].text).toBe('AI-led interview')
    expect(chat[3].text).toContain('project’s settings')
    // On landing in the builder, the AI says what it created from the first input and what it filled in.
    expect(chat[4].text).toContain('I have created your Decision Drivers study from your message, with 8 questions.')
    expect(chat[4].text).toMatch(/research goal and the audience profile, written from what you gave me/)
    // Studies are English only (2026-11-17): the summary says nothing about the language.
    expect(chat[4].text).not.toContain('Translate from')
    expect(chat[4].text).toContain('Recording: audio only, from your project’s settings.')
    expect(new Set(chat.map((m) => m.id)).size).toBe(chat.length)
    // The other samples (and the one with issues) keep the conversation reconstructed for them.
    expect(seedActivities().filter((a) => a.id !== 'ai-interview').every((a) => !a.creationChat)).toBe(true)
    expect(issuesSeedActivity().creationChat).toBeUndefined()
  })
})

describe('the name of that conversation', () => {
  const title = (goal: string) => creationChatTitle({ goal, name: 'Decision Drivers', method: 'ai-interview' })

  it('is a short sentence-case phrase about the research, not the study’s name', () => {
    for (const a of all) {
      const t = creationChatTitle(a)
      expect(t, a.name).not.toBe(a.name)
      expect(t.split(' ').length, t).toBeLessThanOrEqual(9)
      expect(t, t).toMatch(/^[A-Z].*[^.!?,;:\s]$/)
    }
    expect(creationChatTitle(all[0])).toBe('Why subscribers choose to remain subscribed')
  })

  it('cuts a long goal at a natural break and never ends on a dangling word', () => {
    expect(title('Understand how new parents decide between brands of baby formula, and what would make them switch.')).toBe('How new parents decide between brands of baby formula')
    expect(title('I want to understand why people cancel their gym membership after the first three months of the year')).not.toMatch(/\b(?:the|of|after|to|a)$/i)
  })

  it('falls back to what the conversation is for when there is no goal', () => {
    expect(title('')).toBe('AI-led interview setup')
  })
})

describe('what Auto mode inferred in the Decision Drivers sample', () => {
  const drivers = seedActivities().find((a) => a.id === 'ai-interview')!

  it('is tagged Inferred: the goal, the learning objectives (never the audience profile, which is chosen) and each question’s label, type, follow-ups and Context for AI', () => {
    expect(drivers.inferred).toEqual(['goal', 'objectives', 'background'])
    for (const q of drivers.questions) expect(q.inferred, q.label).toEqual(expect.arrayContaining(['label', 'kind', 'followUps']))
    expect(drivers.questions.filter((q) => q.aiContext).every((q) => q.inferred?.includes('aiContext'))).toBe(true)
    expect(issuesSeedActivity().inferred).toBeUndefined()
  })

  it('loses a goal or objectives tag once the researcher rewrites that text, and only that one', async () => {
    const { activityReducer } = await import('../state/activityReducer')
    const state = { activity: drivers, past: [] }
    const goal = activityReducer(state, { type: 'UPDATE_META', updates: { goal: 'A new goal' } })
    expect(goal.activity.inferred).toEqual(['objectives', 'background'])
    const same = activityReducer(state, { type: 'UPDATE_META', updates: { goal: drivers.goal } })
    expect(same.activity.inferred).toEqual(['goal', 'objectives', 'background'])
    // Choosing another audience profile never touches the tags: the audience is not inferred.
    const both = activityReducer(goal, { type: 'UPDATE_META', updates: { audienceDescription: 'New audience' } })
    expect(both.activity.inferred).toEqual(['objectives', 'background'])
    // Rewriting the learning objectives makes them the researcher's own too, and a question points only at an objective that is still there.
    const all = activityReducer(both, { type: 'UPDATE_META', updates: { learningObjectives: [{ id: 'new', text: 'Understand something else entirely.' }] } })
    expect(all.activity.inferred).toEqual(['background'])
    expect(all.activity.questions.every((q) => q.objectiveId === undefined)).toBe(true)
  })
})
