import { describe, expect, it } from 'vitest'
import { createToolRunner } from '../ai/tools'
import { blankQuestion, seedActivityFor } from '../data/seed'
import { activityReducer, type ActivityAction, type ActivityState } from '../state/activityReducer'
import { DEFAULT_VIDEO_MINUTES, VIDEO_LENGTHS, videoMinutesOf } from '../types'

describe('the maximum video length of a video upload question', () => {
  const setup = () => {
    let state: ActivityState = { activity: { ...seedActivityFor('self-paced'), questions: [{ ...blankQuestion('upload-video'), id: 'v', text: 'Show us your delivery.' }, { ...blankQuestion('open-end'), id: 'o', text: 'Tell us more about it.' }] }, past: [] }
    const dispatch = (a: ActivityAction) => {
      state = activityReducer(state, a)
    }
    return { run: createToolRunner(() => state.activity, dispatch), get: () => state.activity, dispatch }
  }

  it('is 3 minutes until the researcher picks another of the choices', () => {
    expect(DEFAULT_VIDEO_MINUTES).toBe(3)
    expect(VIDEO_LENGTHS).toContain(DEFAULT_VIDEO_MINUTES)
    expect(videoMinutesOf(blankQuestion('upload-video'))).toBe(3)
    expect(videoMinutesOf({ videoMinutes: 5 })).toBe(5)
  })
  it('is set from the edit panel and kept when the question is duplicated', () => {
    const { dispatch, get } = setup()
    dispatch({ type: 'UPDATE_QUESTION', id: 'v', updates: { videoMinutes: 10 } })
    expect(get().questions[0].videoMinutes).toBe(10)
    dispatch({ type: 'DUPLICATE_QUESTION', id: 'v' })
    expect(get().questions[1].videoMinutes).toBe(10)
  })
  it('can be set in the chat for a video question, with one of the choices', () => {
    const { run, get } = setup()
    expect(run('update_question', { number: 1, video_minutes: 2 }).ok).toBe(true)
    expect(get().questions[0].videoMinutes).toBe(2)
  })
  it('is refused in the chat for another type of question, or a length that is not offered', () => {
    const { run, get } = setup()
    expect(run('update_question', { number: 2, video_minutes: 2 }).ok).toBe(false)
    expect(run('update_question', { number: 1, video_minutes: 4 }).ok).toBe(false)
    expect(get().questions[0].videoMinutes).toBeUndefined()
  })
  it('ignores the 0s the model sends for a video length or a time it has nothing to change', () => {
    const { run, get } = setup()
    const before = get().questions[1].minutes
    expect(run('update_question', { number: 2, text: 'A reworded question for the test.', video_minutes: 0, minutes: 0 }).ok).toBe(true)
    expect(get().questions[1].minutes).toBe(before)
    const context = get().questions[1].aiContext
    expect(run('update_question', { number: 2, ai_context: '' }).ok).toBe(true)
    expect(get().questions[1].aiContext).toBe(context)
  })
})
