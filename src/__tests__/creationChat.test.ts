import { describe, expect, it } from 'vitest'
import { creationChatTitle, fromStored, reconstructCreationChat, toStored, withCreationChat } from '../state/creationChat'
import { issuesSeedActivity, seedActivities } from '../data/seed'
import type { Activity } from '../types'

const all = [...seedActivities(), issuesSeedActivity()]

describe('the conversation that led to a study', () => {
  it('is written for every study that was not made in the New study chat, in today’s flow (Tamy, 2026-12-01)', () => {
    for (const a of all) {
      const chat = reconstructCreationChat(a)
      expect(chat.map((m) => m.role), a.name).toEqual(['ai', 'user', 'ai', 'user', 'ai'])
      // The chat's opening, what the researcher described, the AI's reply with the last question, Build study, what it built.
      expect(chat[0].text).toContain('Before I build it, I need to understand three things')
      // The goal reads as typed: "Understand why…" is "I want to understand why…".
      expect(chat[1].text).toContain(a.goal.trim().split(' ').slice(1).join(' '))
      expect(chat[2].text).toContain('Is there anything else I should know')
      expect(chat[3].text).toBe('Build study')
      expect(chat[4].text).toContain('I’ve created your')
      // The study type was picked with its button, so the chat never asks for it, and there is no settings step.
      const all_ = chat.map((m) => m.text).join('\n')
      expect(all_).not.toMatch(/confirm the settings|Translate from|^Thanks|Here’s the bigger picture/m)
      for (const label of ['AI interview', 'Live interview', 'Self-paced study']) expect(chat.map((m) => m.text)).not.toContain(label)
      expect(new Set(chat.map((m) => m.id)).size, 'unique ids').toBe(chat.length)
    }
  })

  it('has times in order, ending before the study was last saved', () => {
    for (const a of all) {
      const times = reconstructCreationChat(a).map((m) => Date.parse(m.at))
      expect([...times].sort((x, y) => x - y)).toEqual(times)
      expect(times[times.length - 1]).toBeLessThanOrEqual(Date.parse(a.updatedAt))
    }
  })

  it('is given to every study, and the real one of a study made in the chat is kept', () => {
    // An imported study (Subscriber Study) has only the recap of its import.
    for (const a of all) expect(withCreationChat(a).creationChat?.length, a.name).toBeGreaterThanOrEqual(a.importedFrom ? 1 : 5)
    const real = [{ id: 'm1', role: 'user' as const, text: 'I want to understand churn', at: '2026-10-16T10:00:00.000Z' }, { id: 'm2', role: 'ai' as const, text: 'I’ve created your study.', at: '2026-10-16T10:01:00.000Z' }]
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
    expect(fixed[2].text).toContain('I’ve created your')
  })

  it('survives being saved: dates come back as dates', () => {
    const chat = reconstructCreationChat(all[0])
    const back = fromStored(chat)
    expect(back[0].at).toBeInstanceOf(Date)
    expect(toStored(back)).toEqual(chat.map((m) => ({ file: undefined, ...m })))
    expect(JSON.parse(JSON.stringify(toStored(back)))).toEqual(JSON.parse(JSON.stringify(chat)))
  })

  it('shows the Decision Drivers sample made in today’s New study chat: opened with New AI Interview, questions brought, Build study clicked (Tamy, 2026-12-01)', () => {
    const drivers = seedActivities().find((a) => a.id === 'ai-interview')!
    const chat = drivers.creationChat!
    expect(chat.map((m) => m.role)).toEqual(['ai', 'user', 'ai', 'user', 'ai'])
    expect(chat[0].text).toContain('Before I build it, I need to understand three things')
    // The researcher's message has their own wording, also for the question Auto improved, and says why.
    for (const q of drivers.questions) expect(chat[1].text).toContain(drivers.improvements?.[`q:${q.id}:text`]?.original ?? q.text)
    expect(chat[1].text).toMatch(/instead of switching to a competitor/)
    // The reply says how the AI read them, in the chat voice, then the last question; no method or settings asked, no "Thanks".
    expect(chat[2].text).toMatch(/^I’ve read your 8 questions\./)
    expect(chat[2].text).toContain('Is there anything else I should know, like the brand or the context?')
    expect(chat.map((m) => m.text)).not.toContain('AI interview')
    expect(chat.map((m) => m.text).join('\n')).not.toMatch(/confirm the settings|^Thanks/m)
    expect(chat[3].text).toBe('Build study')
    // On landing in the builder, the AI says what it created from the first input and what it filled in.
    expect(chat[4].text).toContain('I’ve created your Decision Drivers study from your message, with 8 questions.')
    expect(chat[4].text).toMatch(/research goal and the audience profile, written from what you gave me/)
    expect(chat[4].text).not.toContain('Translate from')
    expect(chat[4].text).toContain('Recording: audio and video, from your project’s settings.')
    expect(new Set(chat.map((m) => m.id)).size).toBe(chat.length)
    // The other samples get the conversation reconstructed for them.
    expect(seedActivities().filter((a) => a.id !== 'ai-interview').every((a) => !a.creationChat)).toBe(true)
  })

  it('shows the Subscriber Study as imported with Upload your discussion guide: only the recap an import writes (Tamy, 2026-12-01)', () => {
    const subscriber = issuesSeedActivity()
    expect(subscriber.importedFrom).toBe('Subscriber study discussion guide.docx')
    const chat = subscriber.creationChat!
    expect(chat.map((m) => m.role)).toEqual(['ai'])
    expect(chat[0].text).toMatch(/^I imported 21 questions from Subscriber study discussion guide\.docx as written\./)
    // The file had no research goal, audience profile or learning objectives, which a study needs: the AI wrote them, said so, and they are tagged Inferred.
    expect(chat[0].text).toContain('The file didn’t state the research goal, audience profile and learning objectives, so I wrote them from what it says.')
    expect(subscriber.inferred).toEqual(['goal', 'audience', 'objectives', 'welcome', 'goodbye', 'background'])
    // The AI wrote its welcome and goodbye too, as a real import does: the recap says so and they are tagged Inferred (Tamy, 2026-12-01).
    expect(chat[0].text).toContain('I also wrote the welcome and goodbye messages')
    expect(chat[0].text).toMatch(/Tell me anything you’d change\.$/)
    expect(withCreationChat(subscriber).creationChat).toEqual(chat)
  })

  it('is written again for a saved copy whose conversation is still the one the app wrote, and kept once the researcher added to it', async () => {
    const { restore } = await import('../state/useActivity')
    const subscriber = seedActivities().find((a) => a.method === 'self-paced')!
    const old = [
      { id: `creation-${subscriber.id}-0`, role: 'user' as const, text: subscriber.goal, at: '2026-11-20T10:00:00.000Z' },
      { id: `creation-${subscriber.id}-1`, role: 'user' as const, text: 'AI interview', at: '2026-11-20T10:01:00.000Z' },
      { id: `creation-${subscriber.id}-2`, role: 'ai' as const, text: 'Thanks. I have everything I need.', at: '2026-11-20T10:02:00.000Z' },
    ]
    const redone = restore({ ...subscriber, creationChat: old }).creationChat!
    expect(redone.map((m) => m.text)).not.toContain('AI interview')
    expect(redone[3].text).toBe('Build study')
    const drivers = seedActivities().find((a) => a.id === 'ai-interview')!
    // Compared without the times: two builds of a sample a few milliseconds apart carry different ones.
    const shape = (chat: typeof old | undefined) => chat?.map((m) => [m.id, m.role, m.text])
    expect(shape(restore({ ...drivers, creationChat: old.map((m) => ({ ...m, id: m.id.replace(subscriber.id, drivers.id) })) }).creationChat)).toEqual(shape(drivers.creationChat))
    // The Subscriber Study, saved with an old reconstructed conversation, gets the recap of its import, and says it was imported.
    const issues = issuesSeedActivity()
    const fromFile = restore({ ...issues, importedFrom: undefined, creationChat: old.map((m) => ({ ...m, id: m.id.replace(subscriber.id, issues.id) })) })
    expect(fromFile.creationChat?.map((m) => [m.id, m.role, m.text])).toEqual(issues.creationChat?.map((m) => [m.id, m.role, m.text]))
    expect(fromFile.importedFrom).toBe(issues.importedFrom)
    expect(fromFile.inferred).toEqual(issues.inferred)
    // Once it has the new conversation, a tag the researcher confirmed (taken off the list) stays off on the next load.
    expect(restore({ ...fromFile, inferred: ['goal'] }).inferred).toEqual(['goal'])
    const added = [...old, { id: 'chat-1', role: 'user' as const, text: 'Add a question about price', at: '2026-11-21T10:00:00.000Z' }, { id: 'chat-2', role: 'ai' as const, text: 'I added question 9.', at: '2026-11-21T10:00:05.000Z' }]
    expect(restore({ ...subscriber, creationChat: added }).creationChat).toEqual(added)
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
    expect(title('')).toBe('AI interview setup')
  })
})

describe('what Auto mode inferred in the Decision Drivers sample', () => {
  const drivers = seedActivities().find((a) => a.id === 'ai-interview')!

  it('is tagged Inferred: the goal, the learning objectives (never the audience profile, which is chosen) and each question’s label, type, follow-ups and Context for AI', () => {
    expect(drivers.inferred).toEqual(['goal', 'objectives', 'background'])
    for (const q of drivers.questions) expect(q.inferred, q.label).toEqual(expect.arrayContaining(['label', 'kind', 'followUps']))
    expect(drivers.questions.filter((q) => q.aiContext).every((q) => q.inferred?.includes('aiContext'))).toBe(true)
    // An imported study tags what the file lacked and the AI wrote, the audience profile included (it is written on import, not chosen; Tamy, 2026-12-01).
    expect(issuesSeedActivity().inferred).toEqual(['goal', 'audience', 'objectives', 'welcome', 'goodbye', 'background'])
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
