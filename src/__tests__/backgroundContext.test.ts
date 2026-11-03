import { describe, expect, it } from 'vitest'
import { activityReducer } from '../state/activityReducer'
import { BACKGROUND_MAX_CHARS, backgroundLine, backgroundText, withBackground } from '../background'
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
    const a = { ...seedActivity(), backgroundContext: undefined, backgroundFiles: undefined }
    expect(serializeActivity(a)).not.toContain('Background context')
    expect(serializeActivity({ ...a, backgroundContext: 'We sell meal kits.' })).toContain('We sell meal kits.')
  })
  it('an AI interview always has inferred background from its brief, and editing it makes it the researcher’s own', () => {
    const a = withBackground({ ...seedActivity(), backgroundContext: undefined, inferred: undefined })
    expect(a.backgroundContext).toContain('This study is about')
    expect(a.inferred).toContain('background')
    expect(withBackground({ ...a, backgroundContext: '' }).backgroundContext).toBe('')
    expect(activityReducer({ activity: a, past: [] }, { type: 'UPDATE_META', updates: { backgroundContext: 'Mine' } }).activity.inferred ?? []).not.toContain('background')
  })
  it('the guided setup only names AI interviews', () => {
    expect(methodNamedIn('make it self-paced')).toBeNull()
    expect(methodNamedIn('an AI interview please')).toBe('ai-interview')
  })
  it('an inferred background follows the goal, the audience and the objectives when they change, and stops once the researcher edits it', () => {
    const a = withBackground({ ...seedActivity(), backgroundContext: undefined, inferred: undefined })
    const state = { activity: a, past: [] }
    const goal = activityReducer(state, { type: 'UPDATE_META', updates: { goal: 'Understand why readers abandon the cart at checkout.' } })
    expect(goal.activity.backgroundContext).toContain('Understand why readers abandon the cart at checkout.')
    expect(goal.activity.inferred).toContain('background')
    const who = activityReducer(goal, { type: 'UPDATE_META', updates: { audienceDescription: 'US adults who bought books online.' } })
    expect(who.activity.backgroundContext).toContain('US adults who bought books online.')
    const objectives = activityReducer(who, { type: 'UPDATE_META', updates: { learningObjectives: [{ id: 'o1', text: 'Understand how shipping costs affect the decision.' }] } })
    expect(objectives.activity.backgroundContext).toContain('It aims to: Understand how shipping costs affect the decision.')
    const mine = activityReducer(objectives, { type: 'UPDATE_META', updates: { backgroundContext: 'My own notes.' } })
    expect(mine.activity.inferred ?? []).not.toContain('background')
    const later = activityReducer(mine, { type: 'UPDATE_META', updates: { goal: 'A different goal about something else entirely.' } })
    expect(later.activity.backgroundContext).toBe('My own notes.')
  })
})
