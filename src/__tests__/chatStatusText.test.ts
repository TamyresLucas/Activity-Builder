import { describe, expect, it } from 'vitest'
import { describeToolCalls } from '../ai/tools'

describe('the chat status line says what a tool call is doing (Tamy, 2026-12-01)', () => {
  it('names the change and its question', () => {
    expect(describeToolCalls([{ name: 'update_question', args: { number: 4 } }])).toBe('Updating question 4…')
    expect(describeToolCalls([{ name: 'change_question_type', args: { number: 2 } }])).toBe('Changing question 2’s type…')
    expect(describeToolCalls([{ name: 'delete_question', args: { numbers: [3, 5] } }])).toBe('Deleting 2 questions…')
    expect(describeToolCalls([{ name: 'check_platform', args: { question: 'Can I add a video?' } }])).toBe('Checking what AI Interviews can do…')
  })
  it('counts several calls', () => {
    expect(describeToolCalls([{ name: 'add_question' }, { name: 'add_question' }])).toBe('Adding 2 questions…')
    expect(describeToolCalls([{ name: 'add_question' }, { name: 'update_question', args: { number: 1 } }])).toBe('Making 2 changes to your study…')
  })
})
