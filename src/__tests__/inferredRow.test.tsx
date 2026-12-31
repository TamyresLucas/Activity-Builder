import { afterEach, describe, expect, it, vi } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { TooltipProvider } from '@discuss-ds/ui'
import { QuestionItem } from '../components/QuestionItem'
import { enableAllFeatures, restoreFeatures } from '../features'
import { blankQuestion } from '../data/seed'

// The window's width can't be read when rendering to text.
vi.mock('../narrowPanels', async (original) => ({ ...(await original<typeof import('../narrowPanels')>()), useWindowWidth: () => 375 }))

const nothing = () => undefined
const card = (kind: 'open-end' | 'select-one') => {
  const question = { ...blankQuestion(kind), text: 'What do you cook on weekdays?', followUps: 3, inferred: ['text' as const] }
  return renderToStaticMarkup(
    createElement(TooltipProvider, null, createElement(QuestionItem, { question, method: 'ai-interview', index: 0, count: 2, active: false, askAiPressed: false, dispatch: nothing, onSelect: nothing, onToggleAskAi: nothing } as unknown as Parameters<typeof QuestionItem>[0])),
  )
}
/** What the row at the bottom of the card holds, in order. */
const row = (html: string) => html.split('data-inferred-row')[1] ?? ''

// Tamy, 2026-12-31: the Inferred tag is at the bottom of the card, at the right of the follow-ups when they show, and wraps with them.
describe("a question's Inferred tag", () => {
  afterEach(restoreFeatures)
  it('comes after the follow-ups, in a row that wraps', () => {
    enableAllFeatures()
    const html = card('open-end')
    expect(html).toMatch(/data-inferred-row="" class="[^"]*flex-wrap/)
    expect(row(html).indexOf('3 follow-ups')).toBeGreaterThan(-1)
    expect(row(html).indexOf('>Inferred<')).toBeGreaterThan(row(html).indexOf('3 follow-ups'))
    expect(html.split('>Inferred<')).toHaveLength(2)
  })
  it('shows alone on a question with no follow-ups', () => {
    enableAllFeatures()
    expect(row(card('select-one'))).toContain('>Inferred<')
  })
  it('is off in the first release', () => {
    expect(card('open-end')).not.toContain('>Inferred<')
  })
})
