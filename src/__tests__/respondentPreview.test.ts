import { describe, expect, it } from 'vitest'
import { MAX_STIMULUS_CHARS } from '../respondentLink'
import { stimuliLeftOut } from '../respondentPreview'
import { seedActivity } from '../data/seed'

describe('stimuli sent to the preview', () => {
  it('sends the images too big for the link and the videos, not the ones the link carries', async () => {
    const a = seedActivity()
    const [q1, q2, q3] = a.questions
    const big = `data:image/jpeg;base64,${'A'.repeat(MAX_STIMULUS_CHARS + 1)}`
    const small = 'data:image/png;base64,AAA'
    const video = URL.createObjectURL(new Blob(['frames'], { type: 'video/mp4' }))
    const activity = {
      ...a,
      questions: [
        { ...q1, stimulus: { name: 'big.jpg', size: '2MB', kind: 'image' as const, url: big } },
        { ...q2, stimulus: { name: 'small.png', size: '1KB', kind: 'image' as const, url: small } },
        { ...q3, stimulus: { name: 'clip.mp4', size: '5MB', kind: 'video' as const, url: video } },
        ...a.questions.slice(3),
      ],
    }
    const sent = await stimuliLeftOut(activity)
    expect(Object.keys(sent).sort()).toEqual([q1.id, q3.id].sort())
    expect(sent[q1.id]).toBe(big)
    expect(sent[q3.id]).toBeInstanceOf(Blob)
  })
})
