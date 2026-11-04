import { describe, expect, it } from 'vitest'
import { PROMPTS } from '../ai/promptRegistry'
import { problemsWith, promptFingerprint, replyFieldsOf } from '../ai/promptChecks'

const code = 'Write for {{{audience}}}.\n{{#extra}}More: {{{extra}}}{{/extra}}\nReply with JSON only: {"name": the name, "reason": why}.'

describe('checks on a prompt edited in Braintrust', () => {
  it('finds nothing wrong with the code\'s own text, or with a rewording that keeps the values and the reply fields', () => {
    expect(problemsWith(code, code)).toEqual([])
    expect(problemsWith(code, 'Be brief for {{{audience}}}. Answer as {"reason": r, "name": n}.')).toEqual([])
  })

  it('catches a value the code does not give, braces left in the text and a dropped reply field', () => {
    expect(problemsWith(code, 'For {{{market}}}: {"name": n, "reason": r}')).toEqual([expect.stringContaining('market')])
    expect(problemsWith(code, 'Use {{audience}} as {"name": n, "reason": r}').join(' ')).toContain('braces')
    expect(problemsWith(code, 'For {{{audience}}}: {"name": n}')).toEqual(['no longer mentions reply fields the app reads: reason'])
  })

  it('also warns about a reply field the parser reads beyond the code\'s template', () => {
    expect(problemsWith(code, 'For {{{audience}}}: {"name": n, "reason": r}', ['inferred'])).toEqual(['no longer mentions reply fields the app reads: inferred'])
    expect(problemsWith(code, 'For {{{audience}}}: {"name": n, "reason": r, "inferred": []}', ['inferred'])).toEqual([])
    expect(PROMPTS.find((p) => p.slug === 'new-activity-intake')?.alsoReads).toEqual(['inferred', 'as_written'])
    expect(PROMPTS.find((p) => p.slug === 'document-read')?.alsoReads).toEqual(['inferred'])
  })

  it('reads the reply fields a template spells out, once each', () => {
    expect(replyFieldsOf(code)).toEqual(['name', 'reason'])
    expect(replyFieldsOf('Just text.')).toEqual([])
    expect(replyFieldsOf('Example: {"Price": 5, "cost": 3}')).toEqual(['cost'])
  })

  it('fingerprints the text, model and effort, and nothing else', () => {
    const a = promptFingerprint({ template: 'x', model: 'm', reasoningEffort: 'low' })
    expect(a).toBe(promptFingerprint({ template: 'x', model: 'm', reasoningEffort: 'low' }))
    expect(promptFingerprint({ template: 'x', model: 'm', reasoningEffort: null })).not.toBe(a)
    expect(promptFingerprint({ template: 'y', model: 'm', reasoningEffort: 'low' })).not.toBe(a)
  })

  it('finds nothing wrong with any prompt as the code has it', () => {
    for (const p of PROMPTS) expect(problemsWith(p.template, p.template), p.slug).toEqual([])
  })

  it('knows the reply fields of the JSON prompts (so a dropped field can be seen)', () => {
    const withFields = PROMPTS.filter((p) => p.json && replyFieldsOf(p.template).length)
    expect(withFields.length).toBeGreaterThan(10)
  })
})
