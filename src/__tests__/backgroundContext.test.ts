import { describe, expect, it } from 'vitest'
import { BACKGROUND_MAX_CHARS, backgroundLine, backgroundText } from '../background'
import { serializeActivity } from '../ai/tools'
import { seedActivity } from '../data/seed'
import { methodNamedIn } from '../ai/useIntake'

describe('background context', () => {
  it('is empty without text or documents', () => {
    expect(backgroundText({})).toBe('')
    expect(backgroundLine({})).toEqual([])
  })
  it('joins the typed text and the text of each document, and caps the length', () => {
    const text = backgroundText({ backgroundContext: ' We sell meal kits. ', backgroundFiles: [{ name: 'brief.pdf', type: 'PDF', text: 'Market notes' }, { name: 'scan.pdf', type: 'PDF' }] })
    expect(text).toBe('We sell meal kits.\n\nbrief.pdf:\nMarket notes')
    expect(backgroundText({ backgroundContext: 'x'.repeat(BACKGROUND_MAX_CHARS + 50) }).length).toBeLessThanOrEqual(BACKGROUND_MAX_CHARS + 1)
  })
  it('reaches the assistant only when there is some', () => {
    const a = seedActivity()
    expect(serializeActivity(a)).not.toContain('Background context')
    expect(serializeActivity({ ...a, backgroundContext: 'We sell meal kits.' })).toContain('We sell meal kits.')
  })
  it('the guided setup only names AI interviews', () => {
    expect(methodNamedIn('make it self-paced')).toBeNull()
    expect(methodNamedIn('an AI interview please')).toBe('ai-interview')
  })
})
