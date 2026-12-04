import { describe, expect, it } from 'vitest'
import { contentKey, untouchedSinceBuild } from '../builtContent'
import { seedActivity } from '../data/seed'

const study = () => structuredClone(seedActivity())

describe('Review study on a study the AI built', () => {
  it('waits while the study is as the AI built it', () => {
    const a = study()
    a.builtContent = contentKey(a)
    expect(untouchedSinceBuild(a)).toBe(true)
  })

  it('is offered once the researcher changes a question', () => {
    const a = study()
    a.builtContent = contentKey(a)
    a.questions[0].text = `${a.questions[0].text} Tell me more.`
    expect(untouchedSinceBuild(a)).toBe(false)
  })

  it('ignores notes and reviews the app writes by itself', () => {
    const a = study()
    a.builtContent = contentKey(a)
    a.questions[0].reviewNote = 'A note'
    expect(untouchedSinceBuild(a)).toBe(true)
  })

  it('is always offered on a study made another way', () => {
    expect(untouchedSinceBuild(study())).toBe(false)
  })
})
