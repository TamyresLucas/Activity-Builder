import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { goodbyeMessage, topicOf, welcomeMessage, welcomeSentence } from '../messages'
import { missingWelcomeItems } from '../quality/welcome'
import { seedActivityFor, seedActivity, blankQuestion } from '../data/seed'
import { RESEARCH_TYPES, type ResearchTypeInfo } from '../researchTypes'
import { WRITTEN_WELCOME_LENGTH, type Activity } from '../types'

const GOAL = 'Understand why subscribers choose to remain subscribed to your meal kit service rather than switching to a competitor — and which factors most influence that decision.'

describe('what the study is about', () => {
  it('takes the main clause of the research goal, without its lead-in or its "why it matters"', () => {
    expect(topicOf(GOAL)).toBe('why subscribers choose to remain subscribed to the meal kit service rather than switching to a competitor')
    expect(topicOf('I want to understand why customers cancel their subscription so that we can improve retention.')).toBe('why customers cancel their subscription')
    expect(topicOf('To learn how families decide what to cook each week; the findings feed the menu.')).toBe('how families decide what to cook each week')
  })

  it('falls back to the study name when the goal says too little', () => {
    expect(topicOf('Churn', 'Meal kit cancellations.')).toBe('meal kit cancellations')
    expect(topicOf('', '')).toBe('')
  })

  it('keeps it short', () => {
    expect(topicOf(`Understand ${'why people do many different things in their weekly routines '.repeat(5)}`).length).toBeLessThanOrEqual(110)
  })
})

describe('the welcome message', () => {
  const a = seedActivity() // an AI interview
  const welcome = welcomeMessage(a)

  it('says what it is about, how long it takes, that an AI moderator asks, and why they were invited', () => {
    expect(welcome.title).toBe('Welcome')
    expect(welcome.body).toContain('An AI moderator will ask you a few questions about why subscribers choose to remain subscribed')
    expect(welcome.body).toMatch(/It takes up to \d+ minutes/)
    expect(welcome.body).toContain('You were invited because you have subscribed to a meal kit service for at least three months.')
  })

  it('says it is voluntary, confidential and recorded', () => {
    expect(welcome.body).toContain('Taking part is voluntary')
    expect(welcome.body).toContain('Your answers stay confidential')
    expect(welcome.body).toContain('recorded on video') // video is on by default (Tamy, 2026-12-02)
  })

  it('meets every requirement the quality check has for a welcome message', () => {
    expect(missingWelcomeItems({ ...a, welcomeTitle: welcome.title, welcome: welcome.body })).toEqual([])
    for (const method of ['ai-interview', 'live-interview', 'self-paced'] as const) {
      const made = seedActivityFor(method)
      const message = welcomeMessage(made)
      expect(missingWelcomeItems({ ...made, welcomeTitle: message.title, welcome: message.body }), method).toEqual([])
    }
  })

  it('is written for the method', () => {
    expect(welcomeMessage(seedActivityFor('live-interview')).body).toContain('An interviewer will talk with you about')
    const self = welcomeMessage(seedActivityFor('self-paced')).body
    expect(self).toMatch(/It takes up to \d+ minutes? to answer \d+ questions?/)
    expect(self).not.toContain('recorded')
    expect(self).not.toContain('AI moderator')
  })
})

describe('a study with no questions yet', () => {
  it('says a few minutes and a few questions, and still meets every requirement', () => {
    for (const method of ['ai-interview', 'live-interview', 'self-paced'] as const) {
      const made = { ...seedActivityFor(method), questions: [] }
      const message = welcomeMessage(made)
      expect(message.body, method).toContain('a few minutes')
      expect(message.body, method).not.toMatch(/\b0 questions\b/)
      expect(missingWelcomeItems({ ...made, welcomeTitle: message.title, welcome: message.body }), method).toEqual([])
    }
    expect(welcomeSentence({ ...seedActivityFor('self-paced'), questions: [] }, 'time')).toBe('It only takes a few minutes.')
  })
})

describe('the goodbye message', () => {
  it('thanks them and says what the answers are for', () => {
    const a = seedActivity()
    expect(goodbyeMessage(a)).toEqual({ title: 'Thank you', body: expect.stringContaining('Your answers will help us understand why subscribers choose') })
    expect(goodbyeMessage({ ...a, goal: 'Learn about churn so that we can improve the first-week experience.' }).body).toContain('Your answers will help us improve the first-week experience.')
  })
})

describe('the sentences added to an existing welcome message', () => {
  it('are in the words of the study', () => {
    const a = seedActivity()
    expect(welcomeSentence(a, 'topic')).toBe('This conversation is about why subscribers choose to remain subscribed to the meal kit service rather than switching to a competitor.')
    expect(welcomeSentence(a, 'time')).toMatch(/^It takes up to \d+ minutes\.$/)
    expect(welcomeSentence(a, 'recording')).toContain('recorded on video')
    expect(welcomeSentence({ ...a, goal: '', name: '' }, 'topic')).toBeUndefined()
  })
})

describe('the messages follow the research method', () => {
  // The device and the camera come from the method's settings; the built-in list has no restriction, so two methods of the tests' own stand in (offered with every data collection mode).
  const TEST_TYPES: ResearchTypeInfo[] = [
    { id: 'test-mobile', label: 'Mobile Pack Testing', device: 'mobile', suited: ['open-ended', 'closed-ended'], excludes: ['screen-recording'], features: ['stimuli', 'camera-flip'] },
    { id: 'test-desktop', label: 'Desktop Site Testing', device: 'desktop', suited: ['screen-recording', 'open-ended', 'closed-ended'], excludes: [], features: ['stimuli', 'url'] },
  ]
  beforeAll(() => {
    RESEARCH_TYPES.splice(RESEARCH_TYPES.length - 1, 0, ...TEST_TYPES)
  })
  afterAll(() => {
    for (const t of TEST_TYPES) RESEARCH_TYPES.splice(RESEARCH_TYPES.indexOf(t), 1)
  })
  const base = seedActivity() // an AI interview, no research method
  const typed = (researchType: Activity['researchType'], over: Partial<Activity> = {}): Activity => ({ ...base, researchType, ...over })

  it('says what respondents will do in this kind of study, and keeps the untyped wording when there is no method', () => {
    expect(welcomeMessage(typed('concept-testing')).body).toContain('You will see a few ideas')
    expect(welcomeMessage(typed('churn-exit-interviews')).body).toContain('what led to your decision')
    expect(welcomeMessage(typed('jobs-to-be-done')).body).toContain('how you get this done today')
    expect(welcomeMessage(typed('packaging-testing')).body).toContain('You will see a package design')
    // A type with no copy of its own uses the generic wording.
    expect(welcomeMessage(typed('consumer-empathy')).body).not.toContain('You will')
    expect(welcomeMessage(typed(undefined))).toEqual(welcomeMessage(base))
    // Not sure adds nothing.
    expect(welcomeMessage(typed('unknown'))).toEqual(welcomeMessage(base))
  })
  it('names the device when the method restricts it', () => {
    expect(welcomeMessage(typed('test-mobile')).body).toContain('Please join on your phone.')
    expect(welcomeMessage(typed('test-desktop')).body).toContain('Please join on a computer.')
    expect(welcomeMessage(typed('concept-testing')).body).not.toMatch(/Please join on/)
  })
  it('mentions the camera for methods with camera flip only when the respondent is on video', () => {
    const video = (recordVideo: boolean) => typed('test-mobile', { goal: 'Understand how shoppers react to the new pack.', audienceDescription: '', options: { ...base.options, recordVideo } })
    expect(welcomeMessage(video(true)).body).toContain('turn your camera around')
    expect(welcomeMessage(video(false)).body).not.toContain('turn your camera around')
  })
  it('gives way when the welcome would pass its length limit: what they will do and the essentials stay', () => {
    const long = { goal: `Understand ${'why people choose between several meal kit services in their weekly routine '.repeat(2)}so that we can improve it.` }
    const body = welcomeMessage(typed('concept-testing', { ...long, options: { ...base.options, recordVideo: true } })).body
    expect(body.length).toBeLessThanOrEqual(WRITTEN_WELCOME_LENGTH)
    expect(body).toContain('You will see a few ideas')
    expect(body).toContain('Taking part is voluntary')
  })
  it('only AI interviews follow a method', () => {
    const live = { ...seedActivityFor('live-interview'), researchType: 'concept-testing' as const }
    expect(welcomeMessage(live).body).not.toContain('few ideas')
  })
  it('thanks them for what the study asked of them', () => {
    expect(goodbyeMessage(typed('concept-testing')).body).toContain('We really appreciate your reactions to the ideas and your time.')
    expect(goodbyeMessage(typed(undefined)).body).toContain('We really appreciate your time.')
  })
  it('stays within the length limit of a welcome message for every method, even with a long goal and audience', () => {
    const long = {
      goal: `Understand ${'why people choose between several meal kit services in their weekly routine '.repeat(2)}so that we can improve it.`,
      audienceDescription: 'Adults who have subscribed to a meal kit service for more than three months and who cook at home several times every single week.',
    }
    for (const t of RESEARCH_TYPES) {
      const screenQuestion = { ...blankQuestion('screen-recording'), id: 's', text: 'Show me.' }
      const body = welcomeMessage(typed(t.id, { ...long, questions: [screenQuestion], options: { ...base.options, recordVideo: true } })).body
      expect(body.length, t.id).toBeLessThanOrEqual(WRITTEN_WELCOME_LENGTH)
      // The essentials survive whatever is dropped to fit.
      expect(body, t.id).toContain('Taking part is voluntary')
      expect(body, t.id).toContain('confidential')
      // So do the instructions they must follow, as bullets.
      expect(body, t.id).toContain('Before you start:\n• Find a quiet, private place')
      expect(body, t.id).toContain("• Don't take part while driving.")
      expect(body, t.id).toContain('• Allow your microphone and camera when your browser asks.')
    }
  })
})

describe('the welcome template passes its own check', () => {
  it('keeps how the interview is structured when it has to shorten (live test, 2026-11-10)', () => {
    const base = seedActivity()
    const a = {
      ...base,
      method: 'ai-interview' as const,
      researchType: 'churn-exit-interviews' as const,
      name: 'Meal kit cancellation reasons',
      goal: 'I want to understand why meal kit subscribers cancel, for adults in the US who cancelled in the last 3 months.',
      audienceDescription: 'Adults in the US who cancelled a meal kit subscription in the last 3 months.',
      options: { ...base.options!, recordVideo: false },
      questions: [
        { ...blankQuestion('select-one'), text: 'Which meal kit did you cancel?', options: ['A', 'B'] },
        { ...blankQuestion('rating'), text: 'On a scale of 1 to 10, how satisfied were you with the recipes?' },
        { ...blankQuestion('open-end'), text: "Now let's move on to delivery. Tell me about your last delivery.", followUps: 2 },
        { ...blankQuestion('open-end'), text: 'What made you cancel and what would bring you back?', followUps: 2 },
        { ...blankQuestion('open-end'), text: 'Where did you shop for groceries last week? Who did you go with?', followUps: 2 },
        { ...blankQuestion('select-multiple'), text: 'Which of these did you use?', options: ['A', 'B'] },
      ],
    }
    const welcome = welcomeMessage(a).body
    expect(missingWelcomeItems({ ...a, welcome }).map((m) => m.id)).toEqual([])
  })
})

describe('the Northwind Bank test study (2026-11-10)', () => {
  const goal = 'Understand how prospective customers in Canada perceive Northwind Bank, including their brand associations and trust, compared with the big five banks, to inform its brand positioning.'
  const study = (): Activity => ({
    ...seedActivity(),
    method: 'ai-interview',
    name: 'Northwind Brand Perceptions',
    goal,
    researchType: 'brand-perception',
    audienceDescription: 'Adults aged 25–45 in Canada who bank online, have heard of Northwind Bank, and are not customers.',
    questions: Array.from({ length: 8 }, (_, i) => ({ ...blankQuestion(i === 2 ? 'rating' : 'open-end'), id: `q${i}`, text: `What comes to mind about Northwind Bank, part ${i + 1}?` })),
  })
  it('keeps a word the welcome cut lands right after ("…perceive Northwind Bank", not "…perceive Northwind.")', () => {
    const body = welcomeMessage(study()).body
    expect(body.length).toBeLessThanOrEqual(WRITTEN_WELCOME_LENGTH)
    expect(body).toContain('perceive Northwind Bank')
    expect(body).not.toMatch(/Northwind\./)
  })
  it('never leaves a pronoun that points back into the goal in the goodbye', () => {
    const body = goodbyeMessage(study()).body
    expect(body).toContain('help us inform the brand positioning')
    expect(body).not.toMatch(/\bits\b/)
    // "it", "they" or "them" can't be made clear: the goodbye says the topic instead.
    expect(goodbyeMessage({ ...study(), goal: 'Learn how people choose a bank, so we can improve it.' }).body).toContain('help us understand how people choose a bank')
  })
})

describe('the goodbye of every research method (usability-test check, 2026-11-10)', () => {
  it('thanks them for a thing, never with a verb, and never says "your time" twice', () => {
    for (const t of RESEARCH_TYPES.filter((r) => r.id !== 'unknown')) {
      const body = goodbyeMessage({ ...seedActivity(), method: 'ai-interview', researchType: t.id }).body
      const thanks = body.match(/We really appreciate (.+) and your time\./)?.[1] ?? ''
      expect(thanks, t.id).not.toMatch(/^\w+ing\b/)
      expect(body.match(/your time/g)?.length ?? 0, t.id).toBeLessThanOrEqual(1)
    }
  })
  it('never cuts the topic between a word and its noun: it ends at a clause break when one fits ("…order-ahead app", not "…order-ahead")', () => {
    const goal = "Understand why Harbor Bean regulars aren't using its mobile order-ahead app and what would get them to try it, to decide whether to keep investing in the app."
    const a: Activity = { ...seedActivity(), method: 'ai-interview', name: 'Order-Ahead App Adoption', goal, researchType: 'usage-attitudes', audienceDescription: 'Harbor Bean regular customers in Portland who visit at least once a week.', questions: Array.from({ length: 7 }, (_, i) => ({ ...blankQuestion('open-end'), id: `q${i}`, text: `Question ${i + 1}?` })) }
    const body = welcomeMessage(a).body
    expect(body).toMatch(/order-ahead app(?: and what would get them to try it)?\./)
    expect(body.length).toBeLessThanOrEqual(WRITTEN_WELCOME_LENGTH)
  })
})
