import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { ChatMarkdown } from '../components/ChatMarkdown'

const html = (text: string) => renderToStaticMarkup(<ChatMarkdown text={text} />)

describe('chat replies with structure (Tamy, 2026-12-02)', () => {
  it('shows headings, bullets, numbered steps and bold', () => {
    const out = html('I checked your study.\n\n### Questions\n\n- **Question 3** repeats question 1\n- Question 7 is blank\n\n### Next steps\n\n1. Remove question 7\n2. Merge 1 and 3')
    expect(out).toContain('<ul')
    expect(out).toContain('<ol')
    expect(out).toContain('<strong class="font-semibold">Question 3</strong>')
    expect(out).toMatch(/<p class="mt-2 text-body-base font-semibold[^"]*">Questions<\/p>/)
  })
  it('never renders raw HTML or images', () => {
    const out = html('Hi <script>alert(1)</script> <b>x</b>\n\n![a](https://example.com/a.png)')
    expect(out).not.toContain('<script')
    expect(out).not.toContain('<b>')
    expect(out).not.toContain('<img')
  })
  it('keeps a plain reply as a paragraph', () => {
    expect(html('Done. I removed question 4.')).toContain('<p class="whitespace-pre-line">Done. I removed question 4.</p>')
  })
})
