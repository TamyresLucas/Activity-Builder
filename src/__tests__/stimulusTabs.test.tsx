import { afterAll, describe, expect, it } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MAX_IMAGE_BYTES, MAX_VIDEO_BYTES, StimulusSection, StimulusUpload, refusal } from '../components/StimulusSection'
import { enableAllFeatures, restoreFeatures } from '../features'

const nothing = () => undefined
const upload = (kind: 'image' | 'video') => renderToStaticMarkup(createElement(StimulusUpload, { kind, onFile: nothing, onLink: nothing }))

// Tamy, 2026-12-31: a tab for images and one for videos, each with its own upload area.
describe("a stimulus's Image and Video tabs", () => {
  it('starts on Image', () => {
    const html = renderToStaticMarkup(createElement(StimulusSection, { stimulus: undefined, onChange: nothing }))
    expect(html).toMatch(/role="tab"[^>]*aria-selected="true"[^>]*>(<[^>]*>)*Image/)
    expect(html).toContain('Upload an image or GIF')
    expect(html).not.toContain('Upload a video')
  })
  it('says and takes only what belongs in each', () => {
    expect(upload('image')).toContain('accept="image/png,image/jpeg,image/gif"')
    expect(upload('image')).toContain('PNG, JPEG or GIF up to 20 MB')
    expect(upload('video')).toContain('accept="video/mp4,video/quicktime,video/webm"')
    expect(upload('video')).toContain('MP4, MOV or WebM up to 200 MB')
  })
  it('refuses a dropped file of another kind or over the limit, saying why', () => {
    const file = (type: string, size = 10) => ({ name: 'a.file', type, size })
    expect(refusal(file('image/png'), 'image')).toBeNull()
    expect(refusal(file('video/mp4'), 'video')).toBeNull()
    expect(refusal(file('video/mp4'), 'image')).toBe('a.file is a video. Add it in the Video tab.')
    expect(refusal(file('image/gif'), 'video')).toBe('a.file is an image. Add it in the Image tab.')
    expect(refusal(file('application/pdf'), 'video')).toBe('a.file isn’t an MP4, MOV or WebM file.')
    expect(refusal(file('image/png', MAX_IMAGE_BYTES + 1), 'image')).toContain('up to 20 MB')
    expect(refusal(file('video/mp4', MAX_VIDEO_BYTES + 1), 'video')).toContain('up to 200 MB')
  })
})

// Tamy, 2026-12-31: Add a YouTube link isn't part of the feature release.
describe('adding a YouTube link', () => {
  afterAll(restoreFeatures)
  it('is hidden', () => {
    expect(upload('video')).not.toContain('Add a YouTube link')
  })
  it('comes back in the Video tab with its switch', () => {
    enableAllFeatures()
    expect(upload('video')).toContain('Add a YouTube link')
    expect(upload('image')).not.toContain('Add a YouTube link')
  })
})
