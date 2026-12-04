import { describe, expect, it } from 'vitest'
import { fileCardLabel } from '../ai/attachedFile'

describe('fileCardLabel', () => {
  it('shows a file by its name', () => {
    expect(fileCardLabel({ name: 'Brief.pdf', text: 'Meal kits' })).toBe('Brief.pdf')
  })
  it('shows pasted text by how it begins, on one line', () => {
    expect(fileCardLabel({ name: 'Pasted text', text: '  Why did\n\nyou cancel?  ' })).toBe('Why did you cancel?')
  })
  it('cuts a long paste with an ellipsis', () => {
    expect(fileCardLabel({ name: 'Pasted text', text: 'a'.repeat(100) }, 10)).toBe(`${'a'.repeat(10)}…`)
  })
  it('keeps the name when the paste has no text', () => {
    expect(fileCardLabel({ name: 'Pasted text' })).toBe('Pasted text')
  })
})
