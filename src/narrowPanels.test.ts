import { describe, expect, it } from 'vitest'
import { barTight, MAX_SIDE_PANEL, MIN_OUTLINE, MIN_STUDY, MIN_STUDY_CONTENT, SIDE_PANEL, panelLayout, panelWidths, widestChat } from './narrowPanels'

describe('panelLayout', () => {
  it('keeps the right column beside the study while every column fits', () => {
    expect(panelLayout(1005, SIDE_PANEL)).toEqual({ drawer: false, fullWidth: false })
    expect(panelLayout(1004, SIDE_PANEL).drawer).toBe(true)
  })
  it('counts the chat as wide as it was dragged', () => {
    expect(panelLayout(1280, SIDE_PANEL).drawer).toBe(false)
    expect(panelLayout(1280, 720).drawer).toBe(true)
  })
  it('has more room with the left panel hidden', () => {
    expect(panelLayout(768, 0).drawer).toBe(false)
  })
  it('fills the window on a phone, whatever would fit', () => {
    expect(panelLayout(767, 0)).toEqual({ drawer: true, fullWidth: true })
    expect(panelLayout(768, SIDE_PANEL)).toEqual({ drawer: true, fullWidth: false })
  })
  it('fits the cards beside both panels in a 1280px window, with no sideways scroll', () => {
    expect(1280 - 64 - 2 * SIDE_PANEL - 15).toBeGreaterThanOrEqual(MIN_STUDY_CONTENT)
  })
})

describe('panelWidths', () => {
  const asDragged = { left: 'outline' as const, outline: 560, right: 560, rightShown: true }
  it('keeps the dragged widths while the study has its least room', () => {
    expect(panelWidths(1920, asDragged)).toMatchObject({ outline: 560, right: 560, maxOutline: MAX_SIDE_PANEL, maxRight: MAX_SIDE_PANEL })
  })
  it('narrows the Outline first, then the right column, and never the study', () => {
    const at1280 = panelWidths(1280, asDragged)
    expect(at1280).toMatchObject({ outline: 371, right: 560 })
    expect(1280 - 64 - at1280.outline - at1280.right).toBe(MIN_STUDY)
    expect(panelWidths(1100, asDragged)).toMatchObject({ outline: 328, right: 423, layout: { drawer: false } })
  })
  it('does not turn the right column into a drawer when a panel is dragged', () => {
    expect(panelWidths(1005, asDragged)).toMatchObject({ outline: 328, right: 328, layout: { drawer: false } })
  })
  it('gives the Outline the right column\'s room when that is hidden or a drawer', () => {
    expect(panelWidths(1280, { ...asDragged, rightShown: false }).outline).toBe(560)
    expect(panelWidths(900, asDragged)).toMatchObject({ outline: 551, right: 551, layout: { drawer: true } })
  })
  it('lets the Outline be narrower than its default', () => {
    expect(panelWidths(1280, { ...asDragged, outline: MIN_OUTLINE }).outline).toBe(264)
  })
})

describe('barTight', () => {
  it('moves the toggles out once the name is cut off, on tablet widths only', () => {
    expect(barTight(826, false, 12, 0)).toBe(true)
    expect(barTight(826, false, 0, 0)).toBe(false)
    expect(barTight(1024, false, 12, 0)).toBe(false)
    expect(barTight(767, false, 12, 0)).toBe(false)
  })
  it('brings them back only when their room is free again', () => {
    expect(barTight(840, true, 0, 107)).toBe(true)
    expect(barTight(860, true, 0, 116)).toBe(false)
  })
})

describe('widestChat', () => {
  it('leaves the study its least room', () => {
    expect(widestChat(1440, 720)).toBe(720)
    expect(widestChat(1069, 720)).toBe(720)
    expect(widestChat(1000, 720)).toBe(651)
    expect(widestChat(768, 720)).toBe(419)
    expect(widestChat(600, 720)).toBe(SIDE_PANEL)
  })
})
