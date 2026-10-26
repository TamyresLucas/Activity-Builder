import { beforeEach, describe, expect, it, vi } from 'vitest'
import { askJson } from '../ai/askJson'
import { runWordingReview, loadStore } from '../ai/wordingRun'
import { blankQuestion, seedActivity } from '../data/seed'
import { structureSentence, welcomeMessage } from '../messages'
import { GOAL_PRACTICES } from '../quality/brief'
import { evaluate } from '../quality/evaluate'
import { missingWelcomeItems } from '../quality/welcome'
import { activityReducer } from '../state/activityReducer'
import type { Activity, Question } from '../types'

const q = (kind: Question['kind'], id: string, text: string, over: Partial<Question> = {}): Question => ({ ...blankQuestion(kind), id, text, ...over })
const study = (): Activity => ({
  ...seedActivity(),
  goal: 'Understand what makes it hard for returning customers to complete an online grocery order, so we can fix the biggest obstacles first. We start with how they decide to order online, then watch an order, then ask about specific parts.',
  audienceDescription: 'Adults in the United States who ordered groceries online at least twice in the last three months.',
  welcomeTitle: 'Welcome',
  welcome: 'Thank you for joining! In about 12 minutes, an AI moderator will ask you a few questions about ordering groceries online. Taking part is voluntary. Your answers stay confidential and the conversation is recorded.',
  questions: [
    q('open-end', 'a1', 'What made you start ordering groceries online?', { followUps: 2, aiContext: 'Understand why.' }),
    q('screen-recording', 'a2', 'Please place your usual order on our website, and tell us how clear and well laid out you find each page.', { followUps: 2, aiContext: 'Learn what they think of the layout and how clear each page is.' }),
    q('open-end', 'a3', 'How did you find the checkout page?', { followUps: 2, aiContext: 'Learn how they found the checkout and what they thought of how clear the layout was.' }),
    q('select-one', 'a4', 'Which of these matters most to you when you order groceries online?', { options: ['Price', 'Delivery speed', 'Freshness of produce'] }),
    q('open-end', 'a5', 'What do you like and dislike about the delivery options, and how much extra would you pay for same-day delivery?', { followUps: 2, aiContext: 'Listen for which delivery option they use and why; if the answer is vague, probe for a recent example.' }),
    q('open-end', 'a6', 'What else would make the website easier to use?', { followUps: 2, aiContext: 'Learn the one change that would help them most and what makes it hard today.' }),
    q('open-end', 'a7', 'Tell me about the last time an order arrived with something missing.', { followUps: 2, aiContext: 'Listen for what was missing, what they did about it and how they felt; probe for a concrete example if the answer stays general.' }),
  ],
})

/**
 * Pre-check of the guardrails against repetitive interviews (the AI Guided Setup PRD): the answers below are what a model would reasonably say to the prompts for this study,
 * written by hand, so the cards a researcher sees can be checked without calling any API. It tests the pipeline and the cards, not how well a model finds the issues.
 */
const replies = {
  "batch": {
    "reviews": [
      {
        "number": 1,
        "text": null,
        "options": [],
        "scope": null,
        "focus": null,
        "context": {
          "note": "Replace \u2018Understand why\u2019 with a narrow goal for this question: what first led them to try ordering groceries online.",
          "suggestion": "Learn what first led them to try ordering groceries online (a trigger, a problem or a person); if the answer is vague, probe for what was happening at the time."
        }
      },
      {
        "number": 2,
        "options": [],
        "scope": null,
        "focus": null,
        "text": {
          "note": "Keep the task on what they do: replace \u2018tell us how clear and well laid out you find each page\u2019 and ask for opinions in the questions that follow.",
          "title": "Keep the task about what they do.",
          "quote": "tell us how clear and well laid out you find each page",
          "replacement": "talk us through what you are doing as you go",
          "suggestion": "Please place your usual order on our website, and talk us through what you are doing as you go.",
          "kind": "confusing"
        },
        "context": {
          "note": "Describe what they do and where they hesitate, not what they think of the layout.",
          "suggestion": "Learn where they pause, go back or look for something while placing the order, and what they were trying to find; if the answer is vague, probe for what they expected to see."
        }
      },
      {
        "number": 3,
        "options": [],
        "scope": null,
        "focus": null,
        "text": {
          "note": "Replace \u2018How did you find\u2019 with \u2018What was it like to use\u2019 so it can\u2019t be read as \u2018where did you find\u2019.",
          "title": "Say what you mean by \u2018find\u2019.",
          "quote": "How did you find",
          "replacement": "What was it like to use",
          "suggestion": "What was it like to use the checkout page?",
          "kind": "confusing"
        },
        "context": {
          "note": "Narrow it to the checkout steps: it covers how clear the layout is, which Question 2 already asks about.",
          "suggestion": "Learn which checkout steps or fields slowed them down and what they expected instead; if the answer is vague, probe for one concrete moment."
        }
      },
      {
        "number": 4,
        "text": null,
        "options": [],
        "scope": null,
        "context": null,
        "focus": null
      },
      {
        "number": 5,
        "text": null,
        "options": [],
        "scope": null,
        "context": null,
        "focus": {
          "note": "Focus it on one thing: it asks about the delivery options and also what they would pay for same-day delivery, so most answers will cover only one.",
          "suggestion": "Which delivery option do you use, and why?"
        }
      },
      {
        "number": 6,
        "text": null,
        "options": [],
        "scope": null,
        "context": null,
        "focus": null
      },
      {
        "number": 7,
        "text": null,
        "options": [],
        "scope": null,
        "context": null,
        "focus": null
      }
    ]
  },
  "repeats": {
    "repeats": [],
    "topics": [
      {
        "number": 3,
        "of": 2,
        "note": "both cover how clear the pages are to use.",
        "suggestion": "Beyond what you have already told us about the pages, what happened at the checkout that made it easy or hard to finish your order?"
      },
      {
        "number": 6,
        "of": 2,
        "note": "both ask what makes the website hard to use.",
        "suggestion": "Beyond anything you have already mentioned, what is one more change that would make the website easier to use?"
      }
    ]
  }
}

vi.mock('../ai/askJson', () => ({ askJson: vi.fn() }))
const isRepeats = (system: unknown) => String(system).includes('numbers of the questions to check')

let state: { activity: Activity; past: never[] }
beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(askJson).mockImplementation((async (system: string) => (isRepeats(system) ? replies.repeats : replies.batch)) as never)
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} })
  vi.stubGlobal('window', { setTimeout })
  state = { activity: study(), past: [] }
})

const review = () => runWordingReview({ ids: state.activity.questions.map((x) => x.id), current: () => true, latest: () => state.activity, cache: loadStore(), dispatch: (a) => void (state = activityReducer(state, a) as typeof state), handled: () => {} })
const cards = (id: string) => evaluate(state.activity).findings.filter((f) => f.target === id && ['QLT-AI', 'QLT-CTX', 'QLT-FOCUS', 'QLT-TOPIC'].includes(f.rule))

describe('guardrails against repetitive interviews, as a researcher sees them', () => {
  it('puts each guardrail on the question it is about, and nothing on the questions that are fine', async () => {
    await review()
    expect(cards('a1').map((f) => f.rule)).toEqual(['QLT-CTX'])
    expect(cards('a2').map((f) => f.rule).sort()).toEqual(['QLT-AI', 'QLT-CTX'])
    expect(cards('a3').map((f) => f.rule).sort()).toEqual(['QLT-AI', 'QLT-CTX', 'QLT-TOPIC'])
    expect(cards('a4')).toEqual([])
    expect(cards('a5').map((f) => f.rule)).toEqual(['QLT-FOCUS'])
    expect(cards('a6').map((f) => f.rule)).toEqual(['QLT-TOPIC'])
    expect(cards('a7')).toEqual([])
  })

  it('asks a screen recording task to keep to what the respondent does, in the task and in its Context for AI', async () => {
    await review()
    const text = cards('a2').find((f) => f.rule === 'QLT-AI')
    expect(text?.suggestion).toMatchObject({ field: 'text', value: expect.stringContaining('talk us through what you are doing') })
    expect(cards('a2').find((f) => f.rule === 'QLT-CTX')?.suggestion).toMatchObject({ field: 'context' })
  })

  it('shows same-topic as a low-impact suggestion that invites new detail, and one job per question as a note with a focus line', async () => {
    await review()
    const topic = cards('a6')[0]
    expect(topic).toMatchObject({ impact: 'low', related: 'a2', headline: expect.stringContaining('Ask for new detail beyond Question 2') })
    expect(topic.suggestion).toMatchObject({ field: 'text', label: 'Invite new detail', value: expect.stringContaining('Beyond anything you have already mentioned') })
    const focus = cards('a5')[0]
    expect(focus.impact).toBe('medium')
    expect(focus.detail).toContain('A focus for it: Which delivery option do you use, and why?')
  })

  it('takes a finding off once its question is reworded, and none of them block launch', async () => {
    await review()
    const reworded = activityReducer(state, { type: 'UPDATE_QUESTION', id: 'a5', updates: { text: 'Which delivery option do you use, and why?' } }) as typeof state
    expect(reworded.activity.questions[4].focusNote).toBeUndefined()
    // Rewording the earlier question the same-topic finding points to ends that finding too.
    const earlier = activityReducer(state, { type: 'UPDATE_QUESTION', id: 'a2', updates: { text: 'Please place your usual order on our website and talk us through it.' } }) as typeof state
    expect(evaluate(earlier.activity).findings.some((f) => f.rule === 'QLT-TOPIC' && f.target === 'a6')).toBe(false)
    expect(evaluate(state.activity).findings.filter((f) => ['QLT-FOCUS', 'QLT-TOPIC'].includes(f.rule)).every((f) => f.severity !== 'blocking')).toBe(true)
  })
})

describe('respondents are told how the interview is structured', () => {
  it('is asked of an AI interview with at least three questions, and met by a sentence that says it', () => {
    const a = study()
    expect(missingWelcomeItems(a).map((m) => m.id)).toContain('structure')
    expect(missingWelcomeItems({ ...a, welcome: `${a.welcome} We start with open questions, then get more specific.` }).map((m) => m.id)).not.toContain('structure')
    expect(missingWelcomeItems({ ...a, questions: a.questions.slice(0, 2) }).map((m) => m.id)).not.toContain('structure')
  })

  it('is in the template welcome, worded for the order of the questions', () => {
    const a = study()
    expect(structureSentence(a)).toBe('We start with open questions, then get more specific.')
    expect(welcomeMessage(a).body).toContain('We start with open questions, then get more specific.')
    const closedFirst = { ...a, questions: [a.questions[3], ...a.questions.filter((x) => x.id !== 'a4')] }
    expect(structureSentence(closedFirst)).toBe('We start with quick questions, then go deeper.')
    expect(structureSentence({ ...a, questions: a.questions.filter((x) => x.kind === 'open-end') })).toBe('We take the topics one at a time.')
    expect(structureSentence({ ...a, questions: a.questions.slice(0, 2) })).toBeUndefined()
    expect(welcomeMessage(a).body.length).toBeLessThanOrEqual(500)
  })
})

describe('the research goal checklist', () => {
  it('asks a goal for an interview with several topics to say the order they come in', () => {
    expect(GOAL_PRACTICES.find((p) => p.id === 'G8')?.rule).toContain('order')
  })
})
