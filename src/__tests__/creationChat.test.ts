import { describe, expect, it } from 'vitest'
import { fromStored, reconstructCreationChat, toStored, withCreationChat } from '../state/creationChat'
import { issuesSeedActivity, seedActivities } from '../data/seed'
import type { Activity } from '../types'

const all = [...seedActivities(), issuesSeedActivity()]

describe('the conversation that led to an activity', () => {
  it('is written for every activity that was not made in the New activity chat, from what it says', () => {
    for (const a of all) {
      const chat = reconstructCreationChat(a)
      expect(chat.map((m) => m.role), a.name).toEqual(['user', 'ai', 'user', 'ai', 'user'])
      // What the researcher described, the goal and audience the AI understood, the method they picked, the settings they confirmed.
      expect(chat[0].text).toContain(a.goal.trim())
      expect(chat[1].proposal).toEqual({ goal: a.goal, audience: a.audienceDescription })
      expect(chat[2].text).toBe({ 'ai-interview': 'AI Interview', 'live-interview': 'Live Interview', 'self-paced': 'Self-Paced' }[a.method])
      expect(chat[3].text).toContain('please confirm the settings')
      expect(chat[4].text).toContain('Default language')
      expect(new Set(chat.map((m) => m.id)).size, 'unique ids').toBe(chat.length)
    }
  })

  it('asks about recording only for the method that records on video', () => {
    const ai = reconstructCreationChat(all.find((a) => a.method === 'ai-interview')!)
    const self = reconstructCreationChat(all.find((a) => a.method === 'self-paced')!)
    expect(ai[4].text).toMatch(/Record audio/)
    expect(self[4].text).not.toMatch(/Record audio/)
  })

  it('has times in order, ending before the activity was last saved', () => {
    for (const a of all) {
      const times = reconstructCreationChat(a).map((m) => Date.parse(m.at))
      expect([...times].sort((x, y) => x - y)).toEqual(times)
      expect(times[times.length - 1]).toBeLessThanOrEqual(Date.parse(a.updatedAt))
    }
  })

  it('is given to every activity, and the real one of an activity made in the chat is kept', () => {
    for (const a of all) expect(withCreationChat(a).creationChat?.length, a.name).toBe(5)
    const real = [{ id: 'm1', role: 'user' as const, text: 'I want to understand churn', at: '2026-10-16T10:00:00.000Z' }]
    const made: Activity = { ...all[0], creationChat: real }
    expect(withCreationChat(made).creationChat).toBe(real)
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
})
