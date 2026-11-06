import { describe, expect, it } from 'vitest'
import { methodSettingLines } from '../researchTypes'

describe('methodSettingLines: what choosing a research method sets by itself', () => {
  it('lists the devices, the respondent limit, the video and the question order for an AI-led interview', () => {
    expect(methodSettingLines('usability-testing', 'ai-interview')).toEqual(['Devices: computer only', 'Respondent limit: 15', 'Video recording: on', 'Question order: as written'])
    expect(methodSettingLines('packaging-testing', 'ai-interview')[0]).toBe('Devices: mobile only')
    expect(methodSettingLines('concept-testing', 'ai-interview')[0]).toBe('Devices: computer and mobile')
  })
  it('says there is no limit when the method has none, and sets nothing for Not sure', () => {
    expect(methodSettingLines('churn-exit-interviews', 'ai-interview')).toContain('No respondent limit')
    expect(methodSettingLines('unknown', 'ai-interview')).toEqual([])
  })
})
