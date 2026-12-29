import { describe, expect, it } from 'vitest'
import { panelLayout, widestChat } from './narrowPanels'

describe('panelLayout', () => {
  it('keeps the right column beside the study while every column fits', () => {
    expect(panelLayout(1187, 419)).toEqual({ drawer: false, fullWidth: false })
    expect(panelLayout(1186, 419).drawer).toBe(true)
  })
  it('counts the chat as wide as it was dragged', () => {
    expect(panelLayout(1440, 419).drawer).toBe(false)
    expect(panelLayout(1440, 720).drawer).toBe(true)
  })
  it('has more room with the left panel hidden', () => {
    expect(panelLayout(768, 0).drawer).toBe(false)
  })
  it('fills the window on a phone', () => {
    expect(panelLayout(767, 0)).toEqual({ drawer: true, fullWidth: true })
    expect(panelLayout(768, 419)).toEqual({ drawer: true, fullWidth: false })
  })
})

describe('widestChat', () => {
  it('leaves the study its least room', () => {
    expect(widestChat(1440, 720)).toBe(720)
    expect(widestChat(1069, 720)).toBe(720)
    expect(widestChat(1000, 720)).toBe(651)
    expect(widestChat(768, 720)).toBe(419)
  })
})
