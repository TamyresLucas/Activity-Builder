import { afterEach, describe, expect, it, vi } from 'vitest'
import { templateLeadIn, writeVideoLeadIn } from '../ai/videoLeadIn'
import { activityReducer } from '../state/activityReducer'
import type { Activity } from '../types'
import { DEFAULT_CAPTION } from '../lib'

const reply = (body: unknown, ok = true) => vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify(body), { status: ok ? 200 : 503 }))

describe('video lead-in', () => {
  afterEach(() => vi.restoreAllMocks())

  it('says short only for a video of 3 minutes or less', () => {
    expect(templateLeadIn(19)).toBe('Watch this short video, then answer the question that follows.')
    expect(templateLeadIn(600)).toBe('Watch this video, then answer the question that follows.')
    expect(templateLeadIn()).toBe('Watch this video, then answer the question that follows.')
    // A video file from the chat starts with the same sentence.
    expect(DEFAULT_CAPTION.video).toBe(templateLeadIn())
  })

  it('takes the AI sentence and sends the title and the question under its slug', async () => {
    const f = reply({ text: JSON.stringify({ leadIn: '“Watch this short video about the zoo, then answer the question that follows.”' }) })
    const line = await writeVideoLeadIn({ name: 'Me at the zoo', youtube: { id: 'x', seconds: 19 } }, 'What is your first impression of it?')
    expect(line).toBe('Watch this short video about the zoo, then answer the question that follows.')
    const sent = JSON.parse(String(f.mock.calls[0][1]?.body))
    expect(sent.prompt.slug).toBe('video-lead-in')
    expect(sent.contents[0].parts[0].text).toContain('Video title: Me at the zoo')
  })

  it('gives nothing when no model answers, so the template stays', async () => {
    reply({ error: 'busy' }, false)
    expect(await writeVideoLeadIn({ name: 'Me at the zoo' }, 'Q?')).toBe('')
  })

  it('replaces the caption only while it is still the template', () => {
    const from = templateLeadIn(19)
    const base = { questions: [{ id: 'q', stimulus: { name: 'v', size: '', kind: 'video', caption: from } }] } as unknown as Activity
    const set = (a: Activity) => activityReducer({ activity: a, past: [] }, { type: 'SET_LEAD_IN', id: 'q', from, to: 'AI line.' }).activity.questions[0].stimulus?.caption
    expect(set(base)).toBe('AI line.')
    const edited = { questions: [{ ...base.questions[0], stimulus: { ...base.questions[0].stimulus!, caption: 'My own words' } }] } as unknown as Activity
    expect(set(edited)).toBe('My own words')
  })
})
