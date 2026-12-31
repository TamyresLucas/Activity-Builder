import { describe, expect, it } from 'vitest'
import { scrollToShow } from '../fieldAboveKeyboard'

// Tamy, 2026-12-31: on tablets and phones the on-screen keyboard must not cover the text field being written in.
describe('scrolling a text field above the keyboard', () => {
  it('leaves a field that shows where it is', () => {
    expect(scrollToShow({ top: 200, bottom: 260 }, 60, 440)).toBe(0)
  })
  it('scrolls a covered field up until its end shows, with room under it', () => {
    expect(scrollToShow({ top: 500, bottom: 560 }, 60, 440)).toBe(144)
  })
  it('scrolls down to a field that is above what shows', () => {
    expect(scrollToShow({ top: 20, bottom: 60 }, 60, 440)).toBe(-64)
  })
  it('shows the start of a field too tall to fit', () => {
    expect(scrollToShow({ top: 300, bottom: 900 }, 60, 440)).toBe(216)
  })
})
