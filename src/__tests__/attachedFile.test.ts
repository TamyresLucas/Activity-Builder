import { describe, expect, it } from 'vitest'
import type { Content } from '@google/genai'
import { ATTACHED_FILE_MAX, attachedFileSections, withAttachedFiles, withFile } from '../ai/attachedFile'

describe('the files attached to a study', () => {
  it('adds a second upload alongside the first, and a file with the same name replaces the earlier one', () => {
    const one = withFile(undefined, { name: 'guide.docx', type: 'DOCX', text: 'v1' })
    const two = withFile(one, { name: 'brief.pdf', type: 'PDF', text: 'brief' })
    expect(two.map((f) => f.name)).toEqual(['guide.docx', 'brief.pdf'])
    expect(withFile(two, { name: 'guide.docx', type: 'DOCX', text: 'v2' }).map((f) => `${f.name}:${f.text}`)).toEqual(['brief.pdf:brief', 'guide.docx:v2'])
  })

  it('keeps no file without readable text, and cuts a long text at the limit', () => {
    expect(withFile([], { name: 'scan.pdf', type: 'PDF' })).toEqual([])
    expect(withFile([], { name: 'blank.txt', type: 'TXT', text: '   ' })).toEqual([])
    expect(withFile([], { name: 'long.txt', type: 'TXT', text: 'x'.repeat(ATTACHED_FILE_MAX + 500) })[0].text).toHaveLength(ATTACHED_FILE_MAX)
  })

  it('sends one named section per file within one budget for all of them', () => {
    const files = [{ name: 'a.txt', text: 'a'.repeat(15000) }, { name: 'b.txt', text: 'b'.repeat(15000) }, { name: 'c.txt', text: 'c' }]
    const sections = attachedFileSections(files)
    expect(sections).toHaveLength(2)
    expect(sections[0].startsWith('Attached file "a.txt":\n')).toBe(true)
    expect(sections[1]).toContain('Attached file "b.txt"')
    expect(sections.join('').length).toBeLessThan(ATTACHED_FILE_MAX + 100)
    expect(attachedFileSections([], 100)).toEqual([])
    expect(attachedFileSections(undefined)).toEqual([])
  })

  it('puts the sections before the first user message of a copy of the history, and leaves the history alone', () => {
    const history: Content[] = [{ role: 'user', parts: [{ text: 'Current study: ...' }] }, { role: 'model', parts: [{ text: 'ok' }] }]
    const sent = withAttachedFiles(history, [{ name: 'guide.docx', text: 'Q1.' }])
    expect(sent[0].parts?.[0]?.text).toBe('Attached file "guide.docx":\nQ1.\n\n')
    expect(history[0].parts).toHaveLength(1)
    expect(withAttachedFiles(history, [])).toBe(history)
  })
})
