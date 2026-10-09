import { describe, expect, it } from 'vitest'
import { readIntakeFile } from '../lib'

// A tiny .docx (a zip with word/document.xml) with two paragraphs.
const DOCX = 'UEsDBBQAAAAIADFHSV3HHBc8CgAAAAgAAAATAAAAW0NvbnRlbnRfVHlwZXNdLnhtbLMJqSxILda3AwBQSwMEFAAAAAgAMUdJXZyidHR2AAAAyQAAABEAAAB3b3JkL2RvY3VtZW50LnhtbLMpt0rJTy7NTc0rsbMpt0rKT6kE0QUgoghElNgZ6il45JcrFCeWZBanZaamKCQWpSpU5pcqqCXmFlgrlGdU2tvogxSCyCIwWYBuhpGeQnhGZnKGQko+WGtBUWpaahGqPiAzMUkfSZOjgr6CExaj9WHu1EdyPABQSwECFAMUAAAACAAxR0ldxxwXPAoAAAAIAAAAEwAAAAAAAAAAAAAAgAEAAAAAW0NvbnRlbnRfVHlwZXNdLnhtbFBLAQIUAxQAAAAIADFHSV2conR0dgAAAMkAAAARAAAAAAAAAAAAAACAATsAAAB3b3JkL2RvY3VtZW50LnhtbFBLBQYAAAAAAgACAIAAAADgAAAAAAA='

describe('reading an attached Word file', () => {
  it('gives the AI the text of the document', async () => {
    const file = new File([Uint8Array.from(atob(DOCX), (c) => c.charCodeAt(0))], 'questions.docx')
    const read = await readIntakeFile(file)
    expect(read.text).toBe('1. How satisfied are you & why?\n2. Which do you prefer?\tA / B')
  })

  it('names a Word file it cannot read instead of pretending', async () => {
    const read = await readIntakeFile(new File(['not a zip'], 'broken.docx'))
    expect(read.text).toBeUndefined()
    expect(read.inline).toBeUndefined()
  })
})
