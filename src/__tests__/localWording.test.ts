import { describe, expect, it } from 'vitest'
import { localWordingReview, OFF_TOPIC, SAME_OPTION, SAME_QUESTION } from '../ai/localWording'
import type { Embedder } from '../semantic'

/** An embedder with chosen directions: each text maps to a unit vector in a few dimensions, so what is "close" is decided by the test. */
const unit = (...v: number[]) => {
  const n = Math.hypot(...v)
  return v.map((x) => x / n)
}
const at = (angle: number) => unit(Math.cos(angle), Math.sin(angle), 0)
const embedder = (vectors: Record<string, number[]>): Embedder => async (texts) => texts.map((t) => vectors[t.trim()] ?? unit(0, 0, 1))
/** The angle that gives a cosine of `c` with the direction at angle 0. */
const withCosine = (c: number) => at(Math.acos(c))

const ctx = { goal: 'Understand why subscribers cancel', audience: 'US adults who cancelled' }
const q = (text: string, options: string[] = [], kind: 'open-end' | 'select-one' = 'open-end') => ({ id: text, text, options, kind })

describe('the thresholds', () => {
  it('are ordered as the measurements were', () => {
    expect(SAME_QUESTION).toBeGreaterThan(0.65)
    expect(SAME_OPTION).toBeGreaterThan(0.55)
    expect(OFF_TOPIC).toBeLessThan(0.1)
  })
})

describe('a question that repeats an earlier one', () => {
  const vectors = { 'What is the main reason you subscribed?': at(0), 'Which of these matter most to you when deciding?': withCosine(0.75), 'How often is your delivery late?': withCosine(0.5), 'Why did you cancel?': at(0.2), [ctx.goal]: at(0.2), [ctx.audience]: at(0.2) }

  it('is noted when its meaning is close to the earlier one', async () => {
    const earlier = [q('Which of these matter most to you when deciding?')]
    const review = await localWordingReview(ctx, q('What is the main reason you subscribed?'), earlier, embedder(vectors))
    expect(review?.repeatOf).toMatchObject({ id: 'Which of these matter most to you when deciding?', note: expect.stringContaining('same information') })
  })

  it('is not noted for a question that only shares the topic', async () => {
    const review = await localWordingReview(ctx, q('What is the main reason you subscribed?'), [q('How often is your delivery late?')], embedder(vectors))
    expect(review?.repeatOf).toBeUndefined()
  })

  it('names the closest of several earlier questions', async () => {
    const review = await localWordingReview(ctx, q('What is the main reason you subscribed?'), [q('How often is your delivery late?'), q('Which of these matter most to you when deciding?')], embedder(vectors))
    expect(review?.repeatOf?.id).toBe('Which of these matter most to you when deciding?')
  })
})

describe('answer options that mean the same', () => {
  it('notes the later one of a close pair, and no other', async () => {
    const vectors = { Price: at(0), Cost: withCosine(0.8), Quality: at(1.5), 'Which matters most?': at(0.3), [ctx.goal]: at(0.3), [ctx.audience]: at(0.3) }
    const review = await localWordingReview(ctx, q('Which matters most?', ['Price', 'Cost', 'Quality'], 'select-one'), [], embedder(vectors))
    expect(review?.options).toEqual([{ index: 1, option: 'Cost', note: '‘Cost’ means nearly the same as ‘Price’: merge them into one, or reword so each is distinct.', kind: 'confusing' }])
  })

  it('reads no options for an open question', async () => {
    const review = await localWordingReview(ctx, q('Tell me about your last order', ['Price', 'Cost']), [], embedder({}))
    expect(review?.options).toEqual([])
  })
})

describe('a question that has nothing to do with the study', () => {
  const goal = unit(0, 1, 0)
  const audience = unit(1, 0, 0)
  const vectors = (question: number[]) => ({ [ctx.goal]: goal, [ctx.audience]: audience, 'What is your favourite football team?': question, 'What is your age group?': question })

  it('is noted when it is far from both the goal and the audience', async () => {
    const review = await localWordingReview(ctx, q('What is your favourite football team?'), [], embedder(vectors(unit(0, 0, 1))))
    expect(review?.scope?.note).toContain('unrelated to your research goal and your audience profile')
  })

  it('is not noted when it is close to the goal or to the audience', async () => {
    expect((await localWordingReview(ctx, q('What is your favourite football team?'), [], embedder(vectors(unit(0, 0.5, 0.5)))))?.scope).toBeUndefined()
    expect((await localWordingReview(ctx, q('What is your favourite football team?'), [], embedder(vectors(unit(0.5, 0, 0.5)))))?.scope).toBeUndefined()
  })

  it('keeps a screening question, which scores low but not zero against the audience', async () => {
    // A cosine of 0.12 with the audience and 0 with the goal, like “What is your age group?” measured with the real model.
    const screening = unit(0.12, 0, Math.sqrt(1 - 0.12 * 0.12))
    expect((await localWordingReview(ctx, q('What is your age group?'), [], embedder(vectors(screening))))?.scope).toBeUndefined()
  })

  it('is not judged when it is too short, or when there is no goal and no audience to compare with', async () => {
    expect((await localWordingReview(ctx, q('Football team?'), [], embedder({ 'Football team?': unit(0, 0, 1), [ctx.goal]: goal, [ctx.audience]: audience })))?.scope).toBeUndefined()
    expect((await localWordingReview({ goal: '', audience: '' }, q('What is your favourite football team?'), [], embedder(vectors(unit(0, 0, 1)))))?.scope).toBeUndefined()
  })
})

describe('when the model cannot be loaded', () => {
  it('says nothing', async () => {
    expect(await localWordingReview(ctx, q('What is the main reason you subscribed?'), [], async () => null)).toBeNull()
  })
})
