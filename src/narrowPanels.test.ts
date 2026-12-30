import { describe, expect, it } from 'vitest'
import { MIN_STUDY_CONTENT, SIDE_PANEL, panelLayout, widestChat } from './narrowPanels'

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

describe('widestChat', () => {
  it('leaves the study its least room', () => {
    expect(widestChat(1440, 720)).toBe(720)
    expect(widestChat(1069, 720)).toBe(720)
    expect(widestChat(1000, 720)).toBe(651)
    expect(widestChat(768, 720)).toBe(419)
    expect(widestChat(600, 720)).toBe(SIDE_PANEL)
  })
})
