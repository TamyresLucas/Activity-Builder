import { afterAll, describe, expect, it } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { StimulusSection } from '../components/StimulusSection'
import { enableAllFeatures, restoreFeatures } from '../features'

// Tamy, 2026-12-31: Add a YouTube link isn't part of the feature release.
describe('adding a YouTube link', () => {
  const html = () => renderToStaticMarkup(createElement(StimulusSection, { stimulus: undefined, onChange: () => undefined }))
  afterAll(restoreFeatures)
  it('is hidden, and a file can still be uploaded', () => {
    expect(html()).not.toContain('Add a YouTube link')
    expect(html()).toContain('Upload an image, GIF or video')
  })
  it('comes back with its switch', () => {
    enableAllFeatures()
    expect(html()).toContain('Add a YouTube link')
  })
})
