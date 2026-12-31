import { describe, expect, it } from 'vitest'
import { doubleClickWidth, widestChat } from '../narrowPanels'

describe("double-clicking the chat's edge", () => {
  it('goes back to the default width first, then to the widest', () => {
    expect(doubleClickWidth(600, 720)).toBe(328)
    expect(doubleClickWidth(720, 720)).toBe(328)
    expect(doubleClickWidth(328, 720)).toBe(720)
  })
  it('goes back to the default from a narrower width too', () => {
    expect(doubleClickWidth(264, 560)).toBe(328)
  })
  it('never goes past what the window allows', () => {
    expect(doubleClickWidth(328, widestChat(1000, 720))).toBe(699)
  })
})
