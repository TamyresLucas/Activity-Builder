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
    // 16px between list items, 24px from a paragraph to a list (Tamy, 2026-12-02).
    expect(out).toMatch(/<ul class="my-2 flex list-disc flex-col gap-4/)
    expect(out).toMatch(/<ol class="my-2 flex list-decimal flex-col gap-4/)
  })
  it('never renders raw HTML or images', () => {
    const out = html('Hi <script>alert(1)</script> <b>x</b>\n\n![a](https://example.com/a.png)')
    expect(out).not.toContain('<script')
    expect(out).not.toContain('<b>')
    expect(out).not.toContain('<img')
  })
  it('keeps a plain reply as a paragraph', () => {
    expect(html('Done. I removed question 4.')).toContain('<p class="whitespace-pre-line text-body-base leading-[28px]">Done. I removed question 4.</p>')
  })
})
