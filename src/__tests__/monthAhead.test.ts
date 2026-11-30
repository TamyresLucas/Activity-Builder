import { describe, expect, it } from 'vitest'
import { monthAhead } from '../components/ActivitySettingsPanel'

describe('monthAhead (Set end date, Tamy 2026-11-30)', () => {
  it('is the same day next month, at the end of the day', () => {
    const d = monthAhead(new Date(2026, 10, 30, 9, 15))
    expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes()]).toEqual([2026, 11, 30, 23, 59])
  })
  it('uses the last day of a shorter month and crosses the year', () => {
    const feb = monthAhead(new Date(2027, 0, 31))
    expect([feb.getMonth(), feb.getDate()]).toEqual([1, 28])
    const jan = monthAhead(new Date(2026, 11, 15))
    expect([jan.getFullYear(), jan.getMonth(), jan.getDate()]).toEqual([2027, 0, 15])
  })
})
