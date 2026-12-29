import { describe, expect, it } from 'vitest'
import { doubleClickWidth, widestChat } from '../narrowPanels'

describe("double-clicking the chat's edge", () => {
  it('goes back to the default width first, then to the widest', () => {
    expect(doubleClickWidth(600, 720)).toBe(419)
    expect(doubleClickWidth(720, 720)).toBe(419)
    expect(doubleClickWidth(419, 720)).toBe(720)
  })
  it('never goes past what the window allows', () => {
    expect(doubleClickWidth(419, widestChat(1000, 720))).toBe(651)
  })
})
