import { describe, expect, it } from 'vitest'
import { seedActivity } from '../data/seed'
import { toRespondentActivity } from '../respondentLink'
import { METHODS } from '../methods'
import { templateLeadIn } from '../ai/videoLeadIn'

describe('the Decision Drivers sample (Tamy, 2026-12-18)', () => {
  const a = seedActivity()
  const link = toRespondentActivity(a)

  it('has every question type an AI interview offers', () => {
    expect(new Set(a.questions.map((q) => q.kind))).toEqual(new Set(METHODS['ai-interview'].kinds))
  })

  it('shows an image on one question and a video on another, and both reach the respondent link', () => {
    for (const kind of ['image', 'video'] as const) {
      const withIt = a.questions.filter((q) => q.stimulus?.kind === kind)
      expect(withIt).toHaveLength(1)
      expect(link.questions.find((q) => q.id === withIt[0].id)?.stimulus?.url).toBe(withIt[0].stimulus!.url)
    }
    expect(a.questions.find((q) => q.stimulus?.kind === 'video')!.stimulus!.url).toMatch(/^https?:\/\/.+\/samples\/meal-kit-ad\.webm$/)
  })

  it('introduces its video with the lead-in template (Tamy, 2026-12-22)', () => {
    expect(a.questions.find((q) => q.stimulus?.kind === 'video')!.stimulus!.caption).toBe(templateLeadIn(8))
  })

  it('has an open end with the back camera, carried in the link (the study records video and allows phones)', () => {
    const flip = a.questions.filter((q) => q.cameraFlip)
    expect(flip.map((q) => q.kind)).toEqual(['open-end'])
    expect(link.questions.find((q) => q.id === flip[0].id)?.cameraFlip).toBe(true)
  })
})
