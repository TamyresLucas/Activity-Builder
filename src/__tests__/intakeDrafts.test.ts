import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { IntakeSnapshot } from '../ai/useIntake'
import { draftChat, removeDraftChat, resetDraftChats, saveDraftChat } from '../intakeDrafts'

const chat = (text: string) => ({ messages: [{ id: '1', role: 'user', text, at: new Date('2026-12-04T12:00:00Z') }], opened: true }) as unknown as IntakeSnapshot

describe('the chats of studies still in the New study chat', () => {
  let store: Record<string, string>
  beforeEach(() => {
    store = {}
    vi.stubGlobal('localStorage', { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => (store[k] = v) })
    resetDraftChats()
  })

  it('are kept by study and are there after a reload', () => {
    saveDraftChat('a', chat('Why do customers order less?'))
    saveDraftChat('b', chat('Onboarding'))
    resetDraftChats()
    expect(draftChat('a')?.messages[0].text).toBe('Why do customers order less?')
    expect(draftChat('b')?.messages[0].text).toBe('Onboarding')
  })

  it('are dropped once the study is built or deleted', () => {
    saveDraftChat('a', chat('x'))
    removeDraftChat('a')
    resetDraftChats()
    expect(draftChat('a')).toBeUndefined()
  })

  it('stay for the visit when they are too big to save', () => {
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => { throw new Error('quota') } })
    resetDraftChats()
    saveDraftChat('a', chat('x'))
    expect(draftChat('a')?.messages[0].text).toBe('x')
  })
})
