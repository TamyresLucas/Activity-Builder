import { describe, expect, it } from 'vitest'
import { render, varsOf } from '../../server/template'
import { PROMPTS, promptBySlug, promptVars } from '../ai/promptRegistry'
import { FIX_SYSTEM } from '../ai/fix'
import { INTAKE_SYSTEM, REVIEW_RULES, clarifySystemFor, rankSystemFor, typeSystemFor } from '../ai/intake'
import { POPULATE_SYSTEM } from '../ai/populate'
import { INTAKE_AGENT_TEMPLATE } from '../ai/intakeAgent'
import { reviewSystemFor } from '../ai/review'
import { systemInstructionFor } from '../ai/tools'
import { translateSystem } from '../translate/engine'

const t = (slug: string) => promptBySlug(slug)!.template

describe('the prompt template', () => {
  it('fills values and keeps a section only when its value is set', () => {
    expect(render('A {{{x}}} B', { x: 'one' })).toBe('A one B')
    expect(render('A\n{{#s}}\nshown {{{x}}}\n{{/s}}\nB', { s: true, x: 'one' })).toBe('A\nshown one\nB')
    expect(render('A\n{{#s}}\nshown\n{{/s}}\nB', { s: false })).toBe('A\nB')
    expect(render('A{{^s}} none{{/s}}', { s: '' })).toBe('A none')
    expect(render('{{#a}}[{{#b}}x{{/b}}{{^b}}y{{/b}}]{{/a}}', { a: true, b: '' })).toBe('[y]')
  })

  it('leaves the tags of values that are not given when asked to', () => {
    expect(render('{{{a}}} {{{b}}} {{#c}}z{{/c}}', { a: '1' }, true)).toBe('1 {{{b}}} {{#c}}z{{/c}}')
  })

  it('lists the values a template takes', () => {
    expect(varsOf('{{{a}}} {{#b}}{{{c}}}{{/b}} {{^d}}x{{/d}}').sort()).toEqual(['a', 'b', 'c', 'd'])
  })
})

describe('the prompt registry', () => {
  it('has one prompt for each slug, with text', () => {
    expect(new Set(PROMPTS.map((p) => p.slug)).size).toBe(PROMPTS.length)
    for (const p of PROMPTS) {
      expect(p.slug, p.slug).toMatch(/^[a-z0-9-]+$/)
      expect(p.template.length, p.slug).toBeGreaterThan(100)
      expect(p.description.length, p.slug).toBeGreaterThan(20)
    }
  })

  it('has no braces left that Braintrust would read as its own tags', () => {
    for (const p of PROMPTS) {
      const stripped = p.template.replace(/\{\{\{[\w.-]+\}\}\}|\{\{[#^/][\w.-]+\}\}/g, '')
      expect(stripped, p.slug).not.toMatch(/\{\{|\}\}/)
    }
  })

  it('takes only values the code gives', () => {
    const known: Record<string, string[]> = {
      'chat-assistant': ['method_label', 'kinds', 'screen_recording', 'follow_up_kinds', 'max_follow_ups', 'no_moderator', 'per_question_time', 'languages', 'default_name', 'others', 'others_get', 'others_them', 'shown'],
      'new-activity-intake': ['kinds', 'review', 'types'],
      'intake-clarify': ['asked'],
      'intake-agent': ['kinds', 'improve'],
      'research-type-ranking': ['types'],
      'research-type-choice': ['types'],
      'document-read': ['shape_object', 'name', 'goal', 'audience', 'objectives'],
      fix: ['shape'],
      'questions-from-type': ['kinds', 'target_count'],
      'chat-quality-review': ['method', 'max_recommendations', 'kinds'],
      'translation-fallback': ['from_name', 'to_name'],
      'platform-facts': [],
    }
    for (const p of PROMPTS) expect(promptVars(p).sort(), p.slug).toEqual((known[p.slug] ?? []).slice().sort())
  })

  it('renders the same text the code sends', () => {
    expect(render(t('new-activity-intake'), { types: 'T', review: false, kinds: 'K' })).toBe(INTAKE_SYSTEM.replace('{{TYPES}}', 'T').replace('{{KINDS}}', 'K'))
    expect(render(t('new-activity-intake'), { types: 'T', review: true, kinds: 'K' })).toBe(INTAKE_SYSTEM.replace('{{TYPES}}', 'T').replace('{{KINDS}}', 'K') + REVIEW_RULES)
    expect(render(t('intake-clarify'), { asked: '2' })).toBe(clarifySystemFor('2'))
    expect(t('intake-agent')).toBe(INTAKE_AGENT_TEMPLATE)
    expect(render(t('intake-agent'), { kinds: 'open-end', improve: true })).toContain('They asked you to improve what they brought')
    expect(render(t('intake-agent'), { kinds: 'open-end', improve: false })).toContain('Keep their wording')
    expect(render(t('research-type-ranking'), { types: 'a (A), b (B)' })).toBe(rankSystemFor('a (A), b (B)'))
    expect(render(t('research-type-choice'), { types: 'a (A), b (B)' })).toBe(typeSystemFor('a (A), b (B)'))
    expect(render(t('fix'), { shape: 'Shape: {}' })).toBe(`${FIX_SYSTEM}\nShape: {}`)
    // With no total given the "target_count" section is left out; with one, its text is in.
    expect(render(t('questions-from-type'), { kinds: 'open-end, rating' })).toBe(render(POPULATE_SYSTEM(['open-end', 'rating']), {}))
    expect(render(t('questions-from-type'), { kinds: 'open-end, rating', target_count: '12' })).toContain('write 12 questions in total')
    expect(render(t('chat-quality-review'), { method: 'AI-led interview', max_recommendations: 3, kinds: 'open-end' })).toBe(reviewSystemFor('AI-led interview', 3, 'open-end'))
    expect(render(t('translation-fallback'), { from_name: 'English', to_name: 'Spanish' })).toBe(translateSystem('en', 'es'))
  })

  it('renders the chat instruction for every method and language case', () => {
    for (const lang of [undefined, { defaultName: 'English', others: ['Spanish'], shown: 'Spanish' }, { defaultName: 'English', others: ['Spanish', 'French'], shown: null }]) {
      const text = systemInstructionFor('ai-interview', lang)
      expect(text).not.toMatch(/\{\{|\}\}/)
      expect(text.endsWith('\n')).toBe(false)
    }
  })

  it('reads a document for only the fields that are wanted', () => {
    const text = render(t('document-read'), { shape_object: '{"name": string, "goal": string}', name: true, goal: true, audience: false, objectives: false }).trimEnd()
    expect(text).toMatch(/^You read a document a market researcher attached and say what the research is about\. Reply with JSON only: \{"name": string, "goal": string\}\.\n- "name": .*\n- "goal": /)
    expect(text).not.toMatch(/"audience"|"links"/)
    const full = render(t('document-read'), { shape_object: '{}', name: true, goal: true, audience: true, objectives: true }).trimEnd()
    expect(full).toMatch(/\n- "links": for each numbered question under "Questions:" in order, the number of the learning objective it serves \(its position in "objectives"\), or null when it fits none\.$/)
  })
})
