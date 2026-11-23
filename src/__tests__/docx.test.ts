import { describe, expect, it } from 'vitest'
import { docxXmlText, readIntakeFile } from '../lib'

// A tiny .docx (a zip with word/document.xml) with two paragraphs.
const DOCX = 'UEsDBBQAAAAIADFHSV3HHBc8CgAAAAgAAAATAAAAW0NvbnRlbnRfVHlwZXNdLnhtbLMJqSxILda3AwBQSwMEFAAAAAgAMUdJXZyidHR2AAAAyQAAABEAAAB3b3JkL2RvY3VtZW50LnhtbLMpt0rJTy7NTc0rsbMpt0rKT6kE0QUgoghElNgZ6il45JcrFCeWZBanZaamKCQWpSpU5pcqqCXmFlgrlGdU2tvogxSCyCIwWYBuhpGeQnhGZnKGQko+WGtBUWpaahGqPiAzMUkfSZOjgr6CExaj9WHu1EdyPABQSwECFAMUAAAACAAxR0ldxxwXPAoAAAAIAAAAEwAAAAAAAAAAAAAAgAEAAAAAW0NvbnRlbnRfVHlwZXNdLnhtbFBLAQIUAxQAAAAIADFHSV2conR0dgAAAMkAAAARAAAAAAAAAAAAAACAATsAAAB3b3JkL2RvY3VtZW50LnhtbFBLBQYAAAAAAgACAIAAAADgAAAAAAA='

describe('reading an attached Word file', () => {
  it('gives the AI the text of the document', async () => {
    const file = new File([Uint8Array.from(atob(DOCX), (c) => c.charCodeAt(0))], 'questions.docx')
    const read = await readIntakeFile(file)
    expect(read.text).toBe('1. How satisfied are you & why?\n2. Which do you prefer?\tA / B')
  })

  it('keeps a grid table as tab-separated rows, and reads any other table cell by cell (Tamy, 2026-11-23)', () => {
    const cell = (t: string) => `<w:tc><w:p><w:r><w:t>${t}</w:t></w:r></w:p></w:tc>`
    const row = (...cells: string[]) => `<w:tr>${cells.map(cell).join('')}</w:tr>`
    const grid = `<w:p><w:r><w:t>How satisfied are you with each?</w:t></w:r></w:p><w:tbl>${row('', 'Very', 'Somewhat', 'Not')}${row('Price', '', '', '')}${row('Taste', '☐', '☐', '☐')}</w:tbl>`
    expect(docxXmlText(grid)).toBe('How satisfied are you with each?\n\tVery\tSomewhat\tNot\nPrice\t\t\t\nTaste\t☐\t☐\t☐')
    const guide = `<w:tbl>${row('1.', 'Why did you cancel?', 'Probe for price')}${row('2.', 'What would bring you back?', 'Probe')}${row('3.', 'Anything else?', '')}</w:tbl>`
    expect(docxXmlText(guide)).toBe('1.\nWhy did you cancel?\nProbe for price\n2.\nWhat would bring you back?\nProbe\n3.\nAnything else?')
  })

  it('names a Word file it cannot read instead of pretending', async () => {
    const read = await readIntakeFile(new File(['not a zip'], 'broken.docx'))
    expect(read.text).toBeUndefined()
    expect(read.inline).toBeUndefined()
  })
})
