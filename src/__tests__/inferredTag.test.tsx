import { describe, expect, it } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { InferredTag } from '../components/InferredTag'

const thumbs = (html: string) => ({ up: (html.match(/aria-label="Good choice/g) ?? []).length, down: (html.match(/aria-label="Wrong choice/g) ?? []).length })

describe('the Inferred tag always has a thumbs up and a thumbs down (Tamy, 2026-12-01)', () => {
  it('with both handlers, with one, and with none', () => {
    const noop = () => undefined
    for (const props of [{ onConfirm: noop, onReject: noop }, { onConfirm: noop, onRejectNow: noop }, { onConfirm: noop }, { onReject: noop }, {}])
      expect(thumbs(renderToStaticMarkup(createElement(InferredTag, props))), JSON.stringify(Object.keys(props))).toEqual({ up: 1, down: 1 })
  })
})
