import { beforeEach, describe, expect, it, vi } from 'vitest'
import { askJson } from '../ai/askJson'
import { populateFromType, withStimuli } from '../ai/populate'
import { stimuliNote } from '../ai/intakeAgent'
import { evaluate } from '../quality/evaluate'
import { seedActivity } from '../data/seed'
import type { Activity, Stimulus } from '../types'

vi.mock('../ai/askJson', () => ({ askJson: vi.fn() }))

// Tamy, 2026-12-04: "Accept image uploads". Images and videos attached in the New study chat are stimuli: the assistant is told their names, and each goes on the question that shows it.
const A: Stimulus = { name: 'concept-a.png', size: '120 KB', kind: 'image', url: 'data:image/png;base64,AAA', caption: 'Look at this image' }
const B: Stimulus = { name: 'ad.mp4', size: '3 MB', kind: 'video', url: 'blob:ad', caption: 'Watch this video' }
const blank = (over: Partial<Activity> = {}): Activity => ({
  ...seedActivity(),
  method: 'ai-interview',
  goal: 'Learn which packaging concept shoppers prefer and why, to pick one before launch.',
  audienceDescription: 'US adults who buy snacks weekly.',
  learningObjectives: [{ id: 'o1', text: 'Understand first impressions of each concept.' }],
  researchType: 'unknown',
  questions: [],
  backgroundFiles: undefined,
  ...over,
})

beforeEach(() => vi.mocked(askJson).mockReset())

describe('stimuli attached in the New study chat', () => {
  it('are named to the assistant, which is told the app places them', () => {
    const note = stimuliNote([{ name: A.name, kind: 'image' }, { name: B.name, kind: 'video' }], [B.name])
    expect(note).toContain('1. concept-a.png (image)')
    expect(note).toContain('2. ad.mp4 (video, sent with this message)')
    expect(note).toContain('never ask them to upload or place a stimulus')
    expect(stimuliNote([])).toBe('')
  })

  it('go on the questions the question writer says show them, each once', async () => {
    vi.mocked(askJson).mockResolvedValue({
      questions: [
        { text: 'What is your first impression of this packaging design?', kind: 'open-end', objective: 1, stimulus: 1 },
        { text: 'What, if anything, would make you pick this one up in a store?', kind: 'open-end', objective: 1, stimulus: 1 },
        { text: 'What do you remember most from the video you just watched?', kind: 'open-end', objective: 1, stimulus: 2 },
        { text: 'How does this compare with the snacks you usually buy?', kind: 'open-end', objective: 1, stimulus: 9 },
      ],
    })
    const made = await populateFromType(blank(), { stimuli: [A, B] })
    expect(made.map((q) => q.stimulus?.name)).toEqual(['concept-a.png', undefined, 'ad.mp4', undefined])
    expect(JSON.stringify(vi.mocked(askJson).mock.calls[0][1])).toContain('Stimuli to show respondents')
  })

  it('that no question shows go on an open-end question of their own before the questions, Inferred, with no quality error', () => {
    const q = { ...seedActivity().questions[0], stimulus: A }
    const built = withStimuli(blank({ questions: [q] }), [A, B])
    expect(built.questions.map((x) => [x.kind, x.stimulus?.name])).toEqual([['open-end', 'ad.mp4'], [q.kind, 'concept-a.png']])
    expect(built.questions[0]).toMatchObject({ label: 'ad', text: "What's your first impression of this video?", inferred: ['text', 'label', 'aiContext'] })
    expect(evaluate(built).findings.filter((f) => f.target === built.questions[0].id && f.severity === 'blocking')).toEqual([])
    // One activity for both sides: seedActivity stamps its chat with the clock, so two builds a millisecond apart differ (flaky, 2026-12-07).
    const onlyShown = blank({ questions: [q] })
    expect(withStimuli(onlyShown, [A])).toEqual(onlyShown)
  })
})
