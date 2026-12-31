import { describe, expect, it } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { ResizeEdge } from '../components/ResizeEdge'
import { EDGE_GUTTER, STUDY_PADDING, doubleClickWidth, widestChat } from '../narrowPanels'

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

// WCAG 2.5.8 (2026-12-31): the edge's pointer target is 24px wide and covers no scrollbar or control.
describe("the room for a panel's edge", () => {
  const html = (side: 'left' | 'right') =>
    renderToStaticMarkup(createElement(ResizeEdge, { label: 'Resize', side, width: 328, min: 328, max: 560, onResize: () => undefined, onCollapse: () => undefined, reopen: 'Show', onDragging: () => undefined }))
  it('has a 24px target around a 4px line, on both sides', () => {
    for (const side of ['left', 'right'] as const) {
      expect(html(side)).toMatch(/role="separator"[^>]*class="[^"]*\bw-6\b/)
      expect(html(side)).toMatch(/<span aria-hidden="true" class="w-1 /)
    }
  })
  it("comes out of the study's own padding, so the cards stay where they are", () => {
    expect(EDGE_GUTTER.left).toBeLessThanOrEqual(STUDY_PADDING / 2)
    expect(EDGE_GUTTER.right).toBeLessThanOrEqual(STUDY_PADDING / 2)
  })
})
