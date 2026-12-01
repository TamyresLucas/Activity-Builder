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

// A rewording (Tamy, 2026-12-01): the current text crossed out in the secondary foreground, the recommended one in the foreground; once applied, only the recommended one.
describe('a rewording step', () => {
  const step: StepperItem = { id: 'issue:4', label: 'Question 4', title: 'Remove the duplicate options.', rewording: { current: 'Old wording', recommended: 'New wording' }, choices }
  const render = (picked: Record<string, string>) =>
    renderToStaticMarkup(createElement(ChatStepper, { title: 'Review your questions', items: [step], onDone: () => undefined, onPick: () => undefined, picked }))
  it('shows the current text crossed out above the recommended one until Apply', () => {
    const html = render({})
    expect(html).toContain('text-secondary-foreground line-through">Old wording')
    expect(html).toContain('text-surface-foreground">New wording')
    expect(html.indexOf('Old wording')).toBeLessThan(html.indexOf('New wording'))
  })
  it('shows only the recommended text once applied', () => {
    const html = render({ 'issue:4': 'improve' })
    expect(html).not.toContain('Old wording')
    expect(html).toContain('New wording')
    expect(html).toContain('Applied')
  })
})

// Dismissed shows like Applied (Tamy, 2026-12-01): one line button with an X and "Dismissed", no Apply or Dismiss left to click.
describe('a dismissed step', () => {
  it('shows Dismissed in place of the answers', () => {
    const step: StepperItem = { id: 'issue:4', label: 'Question 4', title: 'Remove the duplicate options.', choices }
    const html = renderToStaticMarkup(createElement(ChatStepper, { title: 'Review your questions', items: [step], onDone: () => undefined, onPick: () => undefined, picked: { 'issue:4': 'dismiss' } }))
    expect(html).toContain('Dismissed')
    expect(html).toContain('aria-disabled="true"')
    expect(html).not.toMatch(/>Apply</)
    expect(html).not.toMatch(/>Dismiss</)
  })
})
