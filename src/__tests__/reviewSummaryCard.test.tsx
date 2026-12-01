import { describe, expect, it } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { ChatStepper, type StepperItem } from '../components/ChatStepper'

const choices = [
  { value: 'improve', title: 'Apply', doneTitle: 'Applied' },
  { value: 'dismiss', title: 'Dismiss' },
]
const items: StepperItem[] = [
  { id: 'brief:goal', label: 'Research goal', title: 'State the decision', choices },
  { id: 'issue:4', label: 'Question 4', title: 'Ask one thing', choices },
  { id: 'issue:6', label: 'Question 6', title: 'Ask one thing', choices },
]
const card = (resolved: Record<string, string>) =>
  renderToStaticMarkup(createElement(ChatStepper, { title: 'Study review', summaryCard: true, items, resolved, onDone: () => undefined }))

// The finished review (Tamy, 2026-12-01): a collapsible "Study review" card in the Summary card label's style, listing only what changed.
describe('the finished review card', () => {
  it('lists only the steps that were applied', () => {
    const html = card({ 'brief:goal': 'improve', 'issue:4': 'dismiss' })
    expect(html).toContain('Study review')
    expect(html).toContain('text-ui-label text-surface-foreground">Study review')
    expect(html).toContain('Research goal')
    expect(html).toContain('Applied')
    expect(html).not.toContain('Question 4')
    expect(html).not.toContain('Question 6')
    expect(html).not.toContain('No change')
    expect(html).toContain('aria-expanded="true"')
  })

  it('says so when nothing changed', () => {
    const html = card({ 'issue:4': 'dismiss' })
    expect(html).toContain('No changes made')
    expect(html).not.toContain('aria-expanded')
    expect(html).not.toContain('Question 4')
  })
})
