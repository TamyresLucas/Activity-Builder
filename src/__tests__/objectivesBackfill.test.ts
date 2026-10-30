import { beforeEach, describe, expect, it, vi } from 'vitest'

const askJson = vi.fn()
vi.mock('../ai/askJson', () => ({ askJson: (...args: unknown[]) => askJson(...args) }))
vi.mock('../ai/cooldown', () => ({ pauseAfter: vi.fn(), waitForReviews: async () => {} }))

import { backfillObjectives, needsObjectives, objectivesActions, objectivesFromLines, writeObjectives, type WrittenObjectives } from '../ai/objectives'
import { blankQuestion, seedActivityFor } from '../data/seed'
import { MAX_OBJECTIVES, OBJECTIVE_COUNT_RULE } from '../types'
import { activityReducer, type ActivityAction } from '../state/activityReducer'
import type { Activity, Question } from '../types'

const q = (id: string, text: string, over: Partial<Question> = {}): Question => ({ ...blankQuestion('open-end'), id, text, ...over })
/** A study built before objectives existed, in either mode. */
const old = (id: string, handling: Activity['handling']): Activity => ({ ...seedActivityFor('ai-interview'), id, handling, learningObjectives: undefined, inferredBrief: handling === 'review' ? ['goal'] : undefined, questions: [q(`${id}1`, 'What made you sign up for the service?'), q(`${id}2`, 'What keeps you subscribed today?')] })
const WRITTEN: WrittenObjectives = { objectives: ['Understand what led them to sign up.', 'Identify what keeps them subscribed.'], links: [1, 2] }

/** Plays the app: studies kept by id, actions applied with the real reducer. */
const world = (studies: Activity[]) => {
  const kept = new Map(studies.map((a) => [a.id, a]))
  const applied: [string, ActivityAction[]][] = []
  return {
    kept,
    applied,
    list: () => [...kept.values()],
    apply: (id: string, actions: ActivityAction[]) => {
      applied.push([id, actions])
      kept.set(id, actions.reduce((a, action) => activityReducer({ activity: a, past: [] }, action).activity, kept.get(id)!))
    },
  }
}

beforeEach(() => askJson.mockReset())

describe('writing the objectives for a study that has none', () => {
  it('sends the goal, the audience profile and the questions, and links each question', async () => {
    askJson.mockResolvedValue({ objectives: ['Understand what led them to sign up.', 'Identify what keeps them subscribed.'], links: [1, 2] })
    const a = old('s', 'review')
    expect(await writeObjectives(a)).toEqual(WRITTEN)
    const text = (askJson.mock.calls[0][1] as { parts: { text: string }[] }[])[0].parts[0].text
    expect(text).toContain(`Research goal: ${a.goal}`)
    expect(text).toContain('Audience profile:')
    expect(text).toContain('1. What made you sign up for the service?')
    expect(askJson.mock.calls[0][0] as string).toContain('AI assistant that sets the study up')
  })

  it('is null when the AI gave nothing usable', async () => {
    askJson.mockResolvedValue({ objectives: ['no'], links: [] })
    expect(await writeObjectives(old('s', 'review'))).toBeNull()
  })
})

describe('what is done to a study', () => {
  it('writes the objectives tagged Inferred, keeps the other tags, and links the questions', () => {
    const a = old('s', 'review')
    const next = objectivesActions(a, WRITTEN).reduce((x, action) => activityReducer({ activity: x, past: [] }, action).activity, a)
    expect(next.learningObjectives?.map((o) => o.text)).toEqual(WRITTEN.objectives)
    expect(next.inferredBrief).toEqual(['goal', 'objectives'])
    expect(next.questions.map((x) => x.objectiveId)).toEqual([next.learningObjectives![0].id, next.learningObjectives![1].id])
  })

  it('tags a Manual study Inferred too, and leaves a question the AI did not link unlinked', () => {
    const a = old('m', 'as-written')
    const next = objectivesActions(a, { ...WRITTEN, links: [1, null] }).reduce((x, action) => activityReducer({ activity: x, past: [] }, action).activity, a)
    expect(next.inferredBrief).toEqual(['objectives'])
    expect(next.questions.map((x) => x.objectiveId)).toEqual([next.learningObjectives![0].id, undefined])
  })
})

describe('giving every study its objectives', () => {
  it('writes them for each study without, in either mode, and leaves the rest alone', async () => {
    const withObjectives = { ...old('done', 'review'), learningObjectives: [{ id: 'o', text: 'Understand why they stay.' }, { id: 'p', text: 'Learn what would make them switch.' }] }
    const empty = { ...old('empty', 'review'), questions: [] }
    const w = world([old('auto', 'review'), old('manual', 'as-written'), withObjectives, empty])
    const write = vi.fn(async () => WRITTEN)
    expect(await backfillObjectives({ list: w.list, apply: w.apply, write, tried: new Set() })).toBe(2)
    expect(write).toHaveBeenCalledTimes(2)
    expect(w.applied.map(([id]) => id)).toEqual(['auto', 'manual'])
    expect(w.kept.get('auto')?.learningObjectives).toHaveLength(2)
    expect(w.kept.get('manual')?.learningObjectives).toHaveLength(2)
    expect(w.kept.get('done')).toBe(withObjectives)
    expect(w.kept.get('empty')?.learningObjectives).toBeUndefined()
    expect([...w.kept.values()].filter(needsObjectives)).toEqual([])
  })

  it('gives a study with a single objective a second one, and never rewords the one the researcher wrote', async () => {
    const own = { id: 'o', text: 'Understand why they stay.' }
    const one = { ...old('one', 'as-written'), learningObjectives: [own] }
    const reworded = { objectives: ['Find out why they remain.', 'Learn what would make them switch.'], links: [1, 2] }
    const kept = { objectives: [own.text, 'Learn what would make them switch.'], links: [1, 2] }
    const w = world([one])
    expect(await backfillObjectives({ list: w.list, apply: w.apply, write: async () => reworded, tried: new Set() })).toBe(0)
    expect(w.kept.get('one')?.learningObjectives).toEqual([own])
    expect(await backfillObjectives({ list: w.list, apply: w.apply, write: async () => kept, tried: new Set() })).toBe(1)
    expect(w.kept.get('one')?.learningObjectives?.map((o) => o.text)).toEqual(kept.objectives)
    expect(w.kept.get('one')?.learningObjectives?.[0].id).toBe('o')
  })

  it('reads each study once: a second pass asks for nothing, and an unusable answer is not asked again', async () => {
    const w = world([old('a', 'review'), old('b', 'review')])
    const tried = new Set<string>()
    const write = vi.fn(async (a: Activity) => (a.id === 'a' ? WRITTEN : null))
    await backfillObjectives({ list: w.list, apply: w.apply, write, tried })
    await backfillObjectives({ list: w.list, apply: w.apply, write, tried })
    expect(write).toHaveBeenCalledTimes(2)
    expect(w.kept.get('b')?.learningObjectives).toBeUndefined()
  })

  it('stops when the service is out of requests, and tries that study again on the next pass', async () => {
    const w = world([old('a', 'review'), old('b', 'review')])
    const tried = new Set<string>()
    const limited = vi.fn(async () => {
      throw new Error('daily_limit')
    })
    console.error = () => {}
    expect(await backfillObjectives({ list: w.list, apply: w.apply, write: limited, tried })).toBe(0)
    // The second study was never asked: the same service answers for all of them.
    expect(limited).toHaveBeenCalledTimes(1)
    const write = vi.fn(async () => WRITTEN)
    expect(await backfillObjectives({ list: w.list, apply: w.apply, write, tried })).toBe(2)
  })

  it('goes on to the next study after a failure that is not about the service', async () => {
    const w = world([old('a', 'review'), old('b', 'review')])
    console.error = () => {}
    const write = vi.fn(async (a: Activity) => {
      if (a.id === 'a') throw new Error('unreadable')
      return WRITTEN
    })
    expect(await backfillObjectives({ list: w.list, apply: w.apply, write, tried: new Set() })).toBe(1)
    expect(w.kept.get('b')?.learningObjectives).toHaveLength(2)
  })

  it('leaves a study alone when the researcher changed its questions or wrote objectives while the AI was reading, and tries it again later for the first', async () => {
    const w = world([old('a', 'review'), old('b', 'review')])
    const tried = new Set<string>()
    const write = vi.fn(async (a: Activity) => {
      // Meanwhile: a's question is reworded, and b gets objectives of its own.
      if (a.id === 'a') w.kept.set('a', { ...a, questions: a.questions.map((x) => ({ ...x, text: 'Something else entirely, said differently?' })) })
      else w.kept.set('b', { ...a, learningObjectives: [{ id: 'mine', text: 'Understand why they stay.' }] })
      return WRITTEN
    })
    expect(await backfillObjectives({ list: w.list, apply: w.apply, write, tried })).toBe(0)
    expect(w.applied).toEqual([])
    expect(tried.has('a')).toBe(false)
    expect(tried.has('b')).toBe(true)
  })
})

describe('the lines a researcher writes become the objectives', () => {
  const had = [{ id: 'a', text: 'Understand why they sign up.' }, { id: 'b', text: 'Identify what keeps them.' }, { id: 'c', text: 'Learn why they cancel.' }]
  let n = 0
  const make = () => `new${++n}`

  it('keeps every objective whose line is unchanged, wherever it moved', () => {
    expect(objectivesFromLines(['Learn why they cancel.', 'Understand why they sign up.', 'Identify what keeps them.'], had, make).map((o) => o.id)).toEqual(['c', 'a', 'b'])
  })

  it('keeps the objective of a line reworded in place, so its questions stay linked', () => {
    const next = objectivesFromLines(['Understand why they sign up.', 'Identify what keeps them, and what they would miss.', 'Learn why they cancel.'], had, make)
    expect(next.map((o) => o.id)).toEqual(['a', 'b', 'c'])
    expect(next[1].text).toBe('Identify what keeps them, and what they would miss.')
  })

  it('makes a new objective for an added line and drops the one whose line was removed', () => {
    const next = objectivesFromLines(['Understand why they sign up.', 'Learn why they cancel.', 'Compare them with people who never subscribed.'], had, make)
    expect(next.map((o) => o.id)).toEqual(['a', 'c', 'new1'])
  })

  it('does not hand a removed objective’s id to an unrelated new line at its position', () => {
    // b's line is gone and a different line took its place: that is a reword by position, and it is the only way to tell; one that moved elsewhere unchanged is not.
    const moved = objectivesFromLines(['Understand why they sign up.', 'Learn why they cancel.', 'Identify what keeps them.'], had, make)
    expect(moved.map((o) => o.id)).toEqual(['a', 'c', 'b'])
  })
})

describe('the rules the AI follows when it defines the learning objectives', () => {
  const many = Array.from({ length: 8 }, (_, i) => `Understand how topic number ${i + 1} shapes their choices.`)

  it('is told to define at least two and no more than five, grouping related topics', async () => {
    expect(MAX_OBJECTIVES).toBe(5)
    expect(OBJECTIVE_COUNT_RULE).toContain('at least two and no more than 5')
    expect(OBJECTIVE_COUNT_RULE).toContain('group related ones under one objective')
    askJson.mockResolvedValue({ objectives: ['Understand why they sign up.'], links: [1, 1] })
    await writeObjectives(old('s', 'review'))
    expect(askJson.mock.calls[0][0] as string).toContain(OBJECTIVE_COUNT_RULE)
  })

  it('keeps no more than five when the AI gives more, in the order it gave them', async () => {
    askJson.mockResolvedValue({ objectives: many, links: [1, 8] })
    const written = await writeObjectives(old('s', 'review'))
    expect(written?.objectives).toEqual(many.slice(0, 5))
    // A question it linked to an objective that was cut is not linked.
    expect(written?.links).toEqual([1, null])
  })

  it('defines nothing rather than nothing usable: no objective or a single one is null, two are enough', async () => {
    askJson.mockResolvedValue({ objectives: [], links: [] })
    expect(await writeObjectives(old('s', 'review'))).toBeNull()
    askJson.mockResolvedValue({ objectives: ['Understand why they sign up.'], links: [1, 1] })
    expect(await writeObjectives(old('s', 'review'))).toBeNull()
    askJson.mockResolvedValue({ objectives: ['Understand why they sign up.', 'Learn what makes them stay.'], links: [1, 2] })
    expect((await writeObjectives(old('s', 'review')))?.objectives).toHaveLength(2)
  })
})
