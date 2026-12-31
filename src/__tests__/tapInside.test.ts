import { describe, expect, it, vi } from 'vitest'
import type { MouseEvent } from 'react'
import { tapInside } from '../components/CardAskAi'

/** A click in the card, on an underlined mistake or not. */
const click = (isTrusted: boolean, onMark: boolean, inside = true) =>
  ({ isTrusted, target: { closest: () => (onMark ? {} : null) }, currentTarget: { contains: () => inside } }) as unknown as MouseEvent
const taps = (e: MouseEvent) => {
  const onTap = vi.fn()
  tapInside(onTap).onClickCapture(e)
  return onTap.mock.calls.length
}

describe('a tap inside a card', () => {
  it('counts on anything in it, an underlined mistake included', () => {
    expect(taps(click(true, false))).toBe(1)
    expect(taps(click(true, true))).toBe(1)
  })
  it("doesn't count outside it, as in its menus", () => {
    expect(taps(click(true, false, false))).toBe(0)
  })
  it("doesn't count when hovering a mistake opens its card with a click of the app's own", () => {
    expect(taps(click(false, true))).toBe(0)
  })
  it('counts the click the app passes on to the card after a real one on a mistake', () => {
    expect(taps(click(false, false))).toBe(1)
  })
})
