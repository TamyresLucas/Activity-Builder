import { describe, expect, it } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { TooltipProvider } from '@discuss-ds/ui'
import { EditQuestionPanel } from '../components/EditQuestionPanel'
import { seedActivity } from '../data/seed'
import { toRespondentActivity } from '../respondentLink'

// Tamy, 2026-12-21: without Record video, the open end's camera flip setting is disabled (with why), and the respondent link leaves it out.
describe('the camera flip setting needs Record video', () => {
  const a = seedActivity()
  const q = a.questions.find((x) => x.cameraFlip)!
  const flipSwitch = (records: boolean, phones = true) => {
    const html = renderToStaticMarkup(
      createElement(TooltipProvider, null, createElement(EditQuestionPanel, { question: q, method: 'ai-interview', number: 1, onChange: () => undefined, onChangeKind: () => undefined, onClose: () => undefined, video: { records, phones } })),
    )
    const m = html.match(/<button[^>]*role="switch"[^>]*aria-labelledby="flip-[^"]*"[^>]*>/)
    expect(m, 'the switch is shown').not.toBeNull()
    return m![0]
  }

  it('is disabled and off when the study does not record video, even if it was switched on', () => {
    const s = flipSwitch(false)
    expect(s).toMatch(/disabled=""/)
    expect(s).toMatch(/aria-checked="false"/)
  })

  it('is disabled when the study does not allow phones', () => {
    expect(flipSwitch(true, false)).toMatch(/disabled=""/)
  })

  it('can be used, and shows on, when the study records video and allows phones', () => {
    const s = flipSwitch(true)
    expect(s).not.toMatch(/disabled=""/)
    expect(s).toMatch(/aria-checked="true"/)
  })

  it('does not reach the respondent link when the study does not record video', () => {
    const link = toRespondentActivity({ ...a, options: { ...a.options, recordVideo: false } })
    expect(link.questions.find((x) => x.id === q.id)?.cameraFlip).toBeUndefined()
  })
})
