import { describe, expect, it, vi, beforeAll, afterAll } from 'vitest'
import type { IntakeFile, Proposal } from '../ai/intake'
import { advanceIntake, briefWithTurn, type IntakeAi } from '../intake/flow'
import type { Ask } from '../intake/system'
import { enableAllFeatures, restoreFeatures } from '../features'

// These tests cover the parts switched off in the prototype (2026-11-13): they run with them on, so the behaviour is kept for when they come back.
beforeAll(enableAllFeatures)
afterAll(restoreFeatures)

const GOAL = 'I want to understand why our subscribers stay with us instead of switching to a competing meal kit service'

/** An AI that fails the test if it is called: for the scenarios where the system must manage alone (also the ones that work when the AI is rate limited). */
const noAi = (): IntakeAi => ({
  fromDocument: vi.fn(async () => {
    throw new Error('the AI must not be called')
  }),
  options: vi.fn(async () => {
    throw new Error('the AI must not be called')
  }),
  full: vi.fn(async () => {
    throw new Error('the AI must not be called')
  }),
})

const doc = (text: string): IntakeFile => ({ name: 'research.docx', type: 'DOCX', text })

/** Plays the turns of a chat: each message answers what the system asked last. */
async function chat(turns: { text: string; file?: IntakeFile }[], mode: 'as-written' | 'review', ai: IntakeAi) {
  let previous: Proposal | null = null
  let pending: Ask | null = null
  const log: { asked: string | undefined; used: string[] }[] = []
  for (const turn of turns) {
    const result = await advanceIntake({ text: turn.text, file: turn.file ?? null, previous, pending, mode }, ai)
    previous = result.proposal
    pending = result.pending
    log.push({ asked: result.pending?.kind, used: result.usedAi })
  }
  return { proposal: previous!, pending, log }
}

describe('a goal in the text', () => {
  it('uses it as the goal, tries the AI once for the audience, and asks for it when no model answers', async () => {
    const ai = noAi()
    const { proposal, log } = await chat([{ text: GOAL }, { text: 'Adults in the US who subscribed in the last year' }, { text: 'Understand why subscribers stay with the service.\nIdentify what they value most.' }], 'as-written', ai)
    // The AI is tried for the missing audience and learning objectives on the first message only: the answers that follow are read by rules.
    expect(log).toEqual([{ asked: 'audience', used: ['document'] }, { asked: 'objectives', used: [] }, { asked: undefined, used: [] }])
    expect(proposal.objectives).toEqual(['Understand why subscribers stay with the service', 'Identify what they value most'])
    expect(proposal.goal).toBe(GOAL)
    expect(proposal.audience).toBe('Adults in the US who subscribed in the last year')
    expect(proposal.name).toBe('Subscribers stay with us instead')
    expect(proposal.clarifications).toEqual([])
    expect(ai.full).not.toHaveBeenCalled()
  })

  it('Manual: the AI writes the audience the text does not give, to be confirmed', async () => {
    const ai = noAi()
    ai.fromDocument = vi.fn(async () => ({ name: 'Why subscribers stay', goal: '', audience: 'US adults who subscribed to a meal kit in the last year.', objectives: ['Understand why subscribers stay with the service.', 'Identify what they value most.'], links: [] }))
    const { proposal, log } = await chat([{ text: GOAL }], 'as-written', ai)
    expect(log).toEqual([{ asked: undefined, used: ['document'] }])
    expect(proposal.goal).toBe(GOAL)
    expect(proposal.audience).toBe('US adults who subscribed to a meal kit in the last year.')
    expect(proposal.inferredBrief).toBe(true)
    // The audience the AI read is offered as a profile of the project, not tagged Inferred.
    expect(proposal.inferredFields).toEqual(['objectives'])
    expect(proposal.objectives).toEqual(['Understand why subscribers stay with the service.', 'Identify what they value most.'])
  })

  it('the AI names a study the researcher did not name, not the words the rules cut from the goal', async () => {
    const ai = noAi()
    ai.fromDocument = vi.fn(async () => ({ name: 'Meal kit loyalty drivers', goal: '', audience: 'US adults who subscribed to a meal kit in the last year.', objectives: ['Understand why subscribers stay with the service.', 'Identify what they value most.'], links: [] }))
    const { proposal } = await chat([{ text: GOAL }], 'as-written', ai)
    expect(proposal.name).toBe('Meal kit loyalty drivers')
  })

  it('goes straight to the cards when the text also names the audience', async () => {
    const objectives = 'Learning objectives:\n- Understand why subscribers stay with us.\n- Identify what they value most.'
    const { log, proposal } = await chat([{ text: `${GOAL}. Audience profile: adults who subscribed in the last year.\n${objectives}` }], 'as-written', noAi())
    expect(log).toEqual([{ asked: undefined, used: [] }])
    expect(proposal.objectives).toEqual(['Understand why subscribers stay with us', 'Identify what they value most'])
    const auto = await chat([{ text: `${GOAL}. Audience profile: adults who subscribed in the last year.\n${objectives}\n1. Why did you subscribe?` }], 'review', noAi())
    expect(auto.log).toEqual([{ asked: undefined, used: [] }])
    // The objectives are not read as questions.
    expect(auto.proposal.questions.map((q) => q.text)).toEqual(['Why did you subscribe?'])
  })
})

describe('questions pasted, no goal', () => {
  it('Manual: asks the scale, then the goal, then the audience when no model can write them', async () => {
    const ai = noAi()
    const { proposal, log } = await chat(
      [{ text: '1. Why did you subscribe?\n2. How satisfied are you with delivery?' }, { text: '5 points: 1 = Poor, 5 = Excellent' }, { text: GOAL }, { text: 'Adults who subscribed this year' }, { text: 'Understand why subscribers stay with the service.\nIdentify what they value most.' }],
      'as-written',
      ai,
    )
    expect(log.map((l) => l.asked)).toEqual(['scale', 'goal', 'audience', 'objectives', undefined])
    // The scale is asked first; the AI is tried for the goal and audience once the questions are understood (after the scale answer), and only once.
    expect(log.map((l) => l.used)).toEqual([[], ['document'], [], [], []])
    expect(ai.fromDocument).toHaveBeenCalledTimes(1)
    expect(proposal.questions[1].scale).toEqual({ max: 5, lowLabel: 'Poor', highLabel: 'Excellent' })
  })

  it('repeats a question that was not answered, with a note, and keeps asking until it is', async () => {
    const { proposal, log } = await chat([{ text: '1. How satisfied are you with delivery?' }, { text: 'the blue one' }, { text: '3 points' }], 'as-written', noAi())
    expect(log.map((l) => l.asked)).toEqual(['scale', 'scale', 'goal'])
    expect(proposal.questions[0].scale?.max).toBe(3)
  })
})

describe('nothing that states a goal', () => {
  it('asks for the goal and the audience when no file is attached, keeping vague text as a note', async () => {
    const ai = noAi()
    const { proposal, log } = await chat([{ text: 'meal kit subscribers' }], 'as-written', ai)
    expect(log).toEqual([{ asked: 'goal', used: [] }])
    expect(proposal.intro).toContain('Thanks for the context.')
    expect(proposal.goal).toBe('')
  })

  it('Manual reads a document with the AI: its questions, and the goal and audience it does not state', async () => {
    const ai = noAi()
    const read = { name: '', goal: '', audience: '', objectives: [], intro: '', outro: '', clarifications: [], settings: {}, questions: [{ text: 'Why did you subscribe?', kind: 'open-end' as const }, { text: 'Which of the following mattered most?', kind: 'select-one' as const, options: ['Price', 'Variety'] }] } as Proposal
    ai.full = vi.fn(async () => read)
    ai.fromDocument = vi.fn(async () => ({ name: 'Meal kit retention', goal: 'Learn why subscribers stay.', audience: 'US subscribers', objectives: ['Understand why subscribers stay.', 'Identify what they value most.'], links: [] }))
    const { proposal, log } = await chat([{ text: '', file: doc('1. Why did you subscribe?\n2. Which of the following mattered most?\n- Price\n- Variety') }], 'as-written', ai)
    // The questions are read first (only the questions), then the goal, audience and objectives are drafted in their own step.
    // Keep as is: the goal is inferred first and shown; the objectives the document does not state are not written for the researcher: the AI's draft is offered as checkboxes (or they type their own).
    expect(log).toEqual([{ asked: 'objectives', used: ['full', 'document'] }])
    expect(ai.full).toHaveBeenCalledTimes(1)
    expect(vi.mocked(ai.full).mock.calls[0][3]).toBe(true)
    expect(ai.fromDocument).toHaveBeenCalledTimes(1)
    // The goal is inferred first (tagged Inferred); then the researcher picks what to learn.
    expect(proposal).toMatchObject({ name: 'Meal kit retention', goal: 'Learn why subscribers stay.', audience: 'US subscribers', inferredFields: ['goal'] })
    expect(proposal.objectives).toBeUndefined()
    expect(proposal.clarifications[0]).toMatchObject({ multiple: true, choices: [{ label: 'Understand why subscribers stay.' }, { label: 'Identify what they value most.' }] })
    expect(proposal.questions.map((q) => q.kind)).toEqual(['open-end', 'select-one'])
  })

  it('Keep as is: the researcher picks one or more of the drafted objectives (or types their own), and nothing is drafted again', async () => {
    const ai = noAi()
    ai.full = vi.fn(async () => ({ name: '', goal: '', audience: '', objectives: [], intro: '', outro: '', clarifications: [], settings: {}, questions: [{ text: 'Why did you subscribe?', kind: 'open-end' as const }] }) as Proposal)
    ai.fromDocument = vi.fn(async () => ({ name: 'Meal kit retention', goal: 'Learn why subscribers stay.', audience: 'US subscribers', objectives: ['Understand why subscribers stay.', 'Identify what they value most.', 'Compare them with people who left.'], links: [1] }))
    const file = doc('1. Why did you subscribe?')
    const { proposal, log } = await chat([{ text: '', file }, { text: 'Understand why subscribers stay.\nCompare them with people who left.' }], 'as-written', ai)
    expect(log.map((l) => l.asked)).toEqual(['objectives', undefined])
    expect(proposal).toMatchObject({ goal: 'Learn why subscribers stay.', objectives: ['Understand why subscribers stay', 'Compare them with people who left'] })
    // The goal stays Inferred; the picked objectives are the researcher's own; the question keeps the objective it served.
    expect(proposal.inferredFields).toEqual(['goal'])
    expect(proposal.questions[0].objective).toBe(1)
    expect(ai.fromDocument).toHaveBeenCalledTimes(1)
  })

  it('Keep as is: the answer to the choice of objectives goes to the rules, not to the study plan assistant', async () => {
    const ai = noAi()
    ai.agent = vi.fn(async () => {
      throw new Error('not called')
    })
    ai.full = vi.fn(async () => ({ name: '', goal: '', audience: '', objectives: [], intro: '', outro: '', clarifications: [], settings: {}, questions: [{ text: 'Why did you subscribe?', kind: 'open-end' as const }] }) as Proposal)
    ai.fromDocument = vi.fn(async () => ({ name: 'n', goal: 'Learn why subscribers stay.', audience: 'US subscribers', objectives: ['Understand why subscribers stay.', 'Identify what they value most.'], links: [] }))
    // A file only a model can read as it is (no text read in the browser) goes to the document reading, not the assistant; the answer to the objectives never goes to it either.
    // (A readable file goes to the assistant, and when no model answers the chat now says so instead of carrying on by rules: 2026-11-17.)
    const { proposal } = await chat([{ text: '', file: { ...doc('1. Why did you subscribe?'), text: undefined } }, { text: 'Understand why subscribers stay.\nIdentify what they value most.' }], 'as-written', ai)
    expect(ai.agent).not.toHaveBeenCalled()
    expect(proposal.objectives).toHaveLength(2)
  })

  it('Keep as is: "None of the above" makes the AI propose different objectives, offered the same way', async () => {
    const ai = noAi()
    ai.full = vi.fn(async () => ({ name: '', goal: '', audience: '', objectives: [], intro: '', outro: '', clarifications: [], settings: {}, questions: [{ text: 'Why did you subscribe?', kind: 'open-end' as const }] }) as Proposal)
    ai.fromDocument = vi
      .fn()
      .mockResolvedValueOnce({ name: 'n', goal: 'Learn why subscribers stay.', audience: 'US subscribers', objectives: ['Understand why subscribers stay.', 'Identify what they value most.'], links: [] })
      .mockResolvedValueOnce({ name: 'n', goal: 'Learn why subscribers stay.', audience: 'US subscribers', objectives: ['Compare subscribers with people who left.', 'Explore what would make them recommend the service.'], links: [] })
    const { proposal, log } = await chat([{ text: '', file: doc('1. Why did you subscribe?') }, { text: 'None of the above' }, { text: 'Compare subscribers with people who left.\nExplore what would make them recommend the service.' }], 'as-written', ai)
    expect(log.map((l) => l.asked)).toEqual(['objectives', 'objectives', undefined])
    expect(vi.mocked(ai.fromDocument).mock.calls[1][1]).toContain('Understand why subscribers stay.')
    expect(proposal.objectives).toHaveLength(2)
  })

  it('Keep as is: the objectives are offered as several choices to pick from', async () => {
    const ai = noAi()
    ai.full = vi.fn(async () => ({ name: '', goal: '', audience: '', objectives: [], intro: '', outro: '', clarifications: [], settings: {}, questions: [{ text: 'Why did you subscribe?', kind: 'open-end' as const }] }) as Proposal)
    ai.fromDocument = vi.fn(async () => ({ name: 'n', goal: 'Learn why subscribers stay.', audience: 'US subscribers', objectives: ['Understand why subscribers stay.', 'Identify what they value most.'], links: [] }))
    const { proposal } = await chat([{ text: '', file: doc('1. Why did you subscribe?') }], 'as-written', ai)
    expect(proposal.clarifications[0]).toMatchObject({ multiple: true, choices: [{ label: 'Understand why subscribers stay.' }, { label: 'Identify what they value most.' }] })
  })

  it('Manual: a welcome and goodbye the AI finds in the document are kept; a labelled one found by rules stays', async () => {
    const ai = noAi()
    ai.full = vi.fn(async () => ({ name: 'n', goal: 'g', audience: 'a', intro: '', outro: '', clarifications: [], settings: {}, questions: [{ text: 'Why did you subscribe?', kind: 'open-end' as const }], welcome: 'AI welcome', goodbye: 'AI goodbye' }) as Proposal)
    const { proposal } = await chat([{ text: '', file: doc('Welcome message: My own welcome.\n1. Why did you subscribe?') }], 'as-written', ai)
    expect(proposal.welcome).toBe('My own welcome.')
    expect(proposal.goodbye).toBe('AI goodbye')
  })

  it('Manual: the questions the AI finds replace the rules’ reading, and what is still missing about them is asked by rules, not by the AI', async () => {
    const ai = noAi()
    ai.full = vi.fn(async () => ({ name: 'n', goal: '', audience: '', objectives: [], intro: '', outro: '', clarifications: [], settings: {}, questions: [{ text: 'How satisfied are you with delivery?', kind: 'rating' as const }] }) as Proposal)
    ai.fromDocument = vi.fn(async () => ({ name: 'n', goal: 'Learn why subscribers stay.', audience: 'US subscribers', objectives: ['Understand why subscribers stay.', 'Identify what they value most.'], links: [] }))
    const first = await chat([{ text: '', file: doc('Satisfaction with delivery (a rating).') }, { text: '5 points: 1 = Poor, 5 = Excellent' }], 'as-written', ai)
    expect(first.log.map((l) => l.asked)).toEqual(['scale', 'objectives'])
    // The scale is asked before the goal is drafted; the answer was read by rules: the AI read the document once and the goal once.
    expect(first.log.map((l) => l.used)).toEqual([['full'], ['document']])
    expect(ai.full).toHaveBeenCalledTimes(1)
    expect(first.proposal.questions[0].scale).toEqual({ max: 5, lowLabel: 'Poor', highLabel: 'Excellent' })
  })

  it('Manual: when no model can read the document, the rules read it and the chat asks for what is missing', async () => {
    const ai = noAi()
    const { proposal, log } = await chat([{ text: '', file: doc('1. Why did you subscribe?\n2. Which of the following mattered most?\n- Price\n- Variety') }], 'as-written', ai)
    expect(log).toEqual([{ asked: 'goal', used: ['full'] }])
    // One failed call, and no second attempt for the goal and audience: it is the same service.
    expect(ai.full).toHaveBeenCalledTimes(1)
    expect(ai.fromDocument).not.toHaveBeenCalled()
    expect(proposal.questions.map((q) => q.kind)).toEqual(['open-end', 'select-one'])
  })

  it('Auto still reads a text document by rules first and asks the AI only for the goal, audience and name', async () => {
    const ai = noAi()
    ai.fromDocument = vi.fn(async () => ({ name: 'Meal kit retention', goal: 'Learn why subscribers stay.', audience: 'US subscribers' }))
    const { proposal, log } = await chat([{ text: '', file: doc('1. Why did you subscribe?\n2. Which of the following mattered most?\n- Price\n- Variety') }], 'review', ai)
    expect(log[0].used).toEqual(['document'])
    expect(ai.full).not.toHaveBeenCalled()
    expect(proposal.questions.map((q) => q.kind)).toEqual(['open-end', 'select-one'])
  })

  it('Improve it asks for the objectives the AI wrote from a text document, whatever the model’s inferred list says', async () => {
    const ai = noAi()
    ai.fromDocument = vi.fn(async () => ({ name: 'Meal kit retention', goal: 'Learn why subscribers stay.', audience: 'US subscribers', objectives: ['Understand why subscribers stay.', 'Identify what they value most.'], links: [], inferred: ['audience' as const] }))
    const { proposal, log } = await chat([{ text: '', file: doc('1. Why did you subscribe?\n2. Which of the following mattered most?\n- Price\n- Variety') }], 'review', ai)
    expect(log[0].asked).toBe('objectives')
    expect(proposal.objectives).toBeUndefined()
    expect(proposal.suggested?.objectives).toHaveLength(2)
  })
  it('Manual keeps the goal and audience the text states, whatever the AI finds in the document', async () => {
    const ai = noAi()
    ai.full = vi.fn(async () => ({ name: 'n', goal: '', audience: '', objectives: [], intro: '', outro: '', clarifications: [], settings: {}, questions: [{ text: 'Why did you subscribe?', kind: 'open-end' as const }] }) as Proposal)
    ai.fromDocument = vi.fn(async () => ({ name: 'n', goal: 'AI goal', audience: 'AI audience', objectives: ['Understand why subscribers stay.', 'Identify what they value most.'], links: [] }))
    const { proposal, log } = await chat([{ text: `${GOAL}. Audience profile: adults who subscribed this year.`, file: doc('1. Why did you subscribe?') }], 'as-written', ai)
    // The goal and the audience are the researcher's; the goal says what they want to learn, so the AI's learning objectives go in the plan without asking (2026-11-16).
    expect(log).toEqual([{ asked: undefined, used: ['full', 'document'] }])
    expect(proposal.goal).toContain(GOAL)
    expect(proposal.goal).not.toContain('AI goal')
    expect(proposal.audience).toBe('adults who subscribed this year')
    expect(proposal.objectives).toHaveLength(2)
  })

  it('when the text states the goal but not the audience, the AI’s reading of the document supplies only the audience', async () => {
    const ai = noAi()
    ai.full = vi.fn(async () => ({ name: 'Meal kit retention', goal: '', audience: '', objectives: [], intro: '', outro: '', clarifications: [], settings: {}, questions: [{ text: 'Why did you subscribe?', kind: 'open-end' as const }] }) as Proposal)
    ai.fromDocument = vi.fn(async () => ({ name: 'Meal kit retention', goal: 'ignored: already known', audience: 'US subscribers of 3+ months', objectives: ['Understand why subscribers stay.', 'Identify what they value most.'], links: [] }))
    const { proposal, log } = await chat([{ text: GOAL, file: doc('1. Why did you subscribe?') }], 'as-written', ai)
    expect(log).toEqual([{ asked: undefined, used: ['full', 'document'] }])
    expect(ai.full).toHaveBeenCalledTimes(1)
    expect(proposal).toMatchObject({ goal: GOAL, audience: 'US subscribers of 3+ months', inferredAudience: true })
  })

  it('hands a PDF, which only the AI can read, to the AI: the questions first, and what the PDF states is kept', async () => {
    const ai = noAi()
    const understood = { name: 'From pdf', goal: 'g', audience: 'a', objectives: ['Understand why.', 'Identify what.'], questions: [], settings: {}, intro: 'i', outro: 'o', clarifications: [] } as Proposal
    ai.full = vi.fn(async () => understood)
    const { proposal, log } = await chat([{ text: '', file: { name: 'brief.pdf', type: 'PDF', inline: { mimeType: 'application/pdf', data: 'AAA' } } }], 'review', ai)
    // Improve it too asks which learning objectives to keep: the ones the PDF's reading drafted are offered, not put in the plan.
    expect(log).toEqual([{ asked: 'objectives', used: ['full'] }])
    expect(proposal).toMatchObject({ name: 'From pdf', goal: 'g', audience: 'a' })
    expect(proposal.suggested?.objectives).toEqual(['Understand why.', 'Identify what.'])
    expect(ai.fromDocument).not.toHaveBeenCalled()
  })
})

describe('which goal and audience the researcher is asked to confirm', () => {
  it('does not ask when the researcher wrote both, in the message or by answering the system', async () => {
    const stated = await chat([{ text: `${GOAL}. Audience profile: adults who subscribed this year.` }], 'as-written', noAi())
    expect(stated.proposal.inferredBrief).toBeUndefined()
    const answered = await chat([{ text: GOAL }, { text: 'Adults in the US who subscribed in the last year' }], 'as-written', noAi())
    expect(answered.proposal.inferredBrief).toBeUndefined()
  })

  it('asks when the AI wrote either from a document, and keeps asking through the questions it still has about the document', async () => {
    const ai = noAi()
    ai.full = vi.fn(async () => ({ name: 'Meal kit retention', goal: '', audience: '', intro: '', outro: '', clarifications: [], settings: {}, questions: [{ text: 'How satisfied were you with delivery?', kind: 'rating' as const }] }) as Proposal)
    ai.fromDocument = vi.fn(async () => ({ name: 'Meal kit retention', goal: 'Learn why subscribers stay.', audience: 'US subscribers', objectives: [], links: [] }))
    // The scale is asked first: nothing is drafted (or marked as written by the AI) until the questions are clear.
    const { proposal } = await chat([{ text: '', file: doc('1. How satisfied were you with delivery? (rating)') }], 'as-written', ai)
    expect(proposal.inferredBrief).toBeUndefined()
    const afterAnswer = await chat([{ text: '', file: doc('1. How satisfied were you with delivery? (rating)') }, { text: '5 points: 1 = Poor, 5 = Excellent' }], 'as-written', ai)
    // Keep as is: the goal is inferred (tagged); the objectives are then asked.
    expect(afterAnswer.log.map((l) => l.asked)).toEqual(['scale', 'objectives'])
    expect(afterAnswer.proposal).toMatchObject({ goal: 'Learn why subscribers stay.', inferredBrief: true })
  })
})

describe('Auto mode and the options', () => {
  it('asks the AI for the options of every question that has none, suited to the study', async () => {
    const ai = noAi()
    ai.options = vi.fn(async () => [['Under 30', '30 to 49', '50 and over'], ['Price', 'Variety', 'Quality']])
    const { proposal } = await chat([{ text: `${GOAL}. Audience profile: adults who subscribed this year.\n1. What is your age group? Select one\n2. Which factor mattered most? Select one` }], 'review', ai)
    expect(ai.options).toHaveBeenCalledTimes(1)
    expect(vi.mocked(ai.options).mock.calls[0][0].map((x) => x.text)).toEqual(['What is your age group? Select one', 'Which factor mattered most? Select one'])
    expect(proposal.questions.map((q) => q.options)).toEqual([['Under 30', '30 to 49', '50 and over'], ['Price', 'Variety', 'Quality']])
  })

  it('uses the standard list (or placeholders) only when no model can answer', async () => {
    const ai = noAi()
    const { proposal } = await chat([{ text: `${GOAL}. Audience profile: adults who subscribed this year.\n1. What is your gender? Select one\n2. Which factor mattered most? Select one` }], 'review', ai)
    expect(proposal.questions[0].options).toContain('Non-binary')
    expect(proposal.questions[1].options).toEqual(['Option 1', 'Option 2', 'Option 3'])
    expect(proposal.outro).toContain('generic answer options')
  })
})

describe('Auto mode', () => {
  it('fills rating scales itself and asks the AI once for the options that are missing, after the goal and audience are known', async () => {
    const ai = noAi()
    ai.options = vi.fn(async () => [['Price', 'Variety', 'Quality']])
    const withQuestions = await chat([{ text: `${GOAL}. Audience: subscribers.\nLearning objectives:\n- Understand why subscribers stay.\n- Identify what they value most.\n1. How satisfied are you with delivery?\n2. Which of the following mattered most?` }], 'review', ai)
    expect(withQuestions.log).toEqual([{ asked: undefined, used: ['options'] }])
    expect(ai.options).toHaveBeenCalledTimes(1)
    expect(withQuestions.proposal.questions[0].scale).toMatchObject({ max: 5, lowLabel: 'Very dissatisfied' })
    expect(withQuestions.proposal.questions[1].options).toEqual(['Price', 'Variety', 'Quality'])
  })

  it('asks nothing when only a goal was given: the AI writes the audience and the first review suggests questions', async () => {
    const ai = noAi()
    ai.fromDocument = vi.fn(async () => ({ name: 'Why subscribers stay', goal: '', audience: 'Adults who subscribe to a meal kit' }))
    const { proposal, log } = await chat([{ text: GOAL }], 'review', ai)
    expect(log).toEqual([{ asked: undefined, used: ['document'] }])
    expect(proposal.goal).toBe(GOAL)
    expect(proposal.audience).toBe('Adults who subscribe to a meal kit')
    expect(proposal.inferredBrief).toBe(true)
    // The audience is offered as a profile of the project, so it is not tagged Inferred.
    expect(proposal.inferredFields).toBeUndefined()
  })

  it('asks what the study is about when nothing usable was given, then takes the words as the goal', async () => {
    const ai = noAi()
    ai.fromDocument = vi.fn(async () => ({ name: 'n', goal: '', audience: 'Adults' }))
    const first = await chat([{ text: 'Hi' }], 'review', ai)
    expect(first.log).toEqual([{ asked: 'questions', used: [] }])
    const answered = await chat([{ text: 'Hi' }, { text: 'I want to understand why people cancel their gym membership' }], 'review', ai)
    expect(answered.proposal.goal).toBe('I want to understand why people cancel their gym membership')
    expect(answered.pending).toBeNull()
  })

  it('infers the goal and the audience from the questions alone (one AI read) and asks nothing else', async () => {
    const ai = noAi()
    ai.fromDocument = vi.fn(async () => ({ name: 'Meal kit retention', goal: 'Understand why subscribers stay with a meal kit.', audience: 'Adults who subscribe to a meal kit.' }))
    const { proposal, log } = await chat([{ text: '1. Why did you subscribe?\n2. Walk me through a time you thought about cancelling.' }], 'review', ai)
    expect(log).toEqual([{ asked: undefined, used: ['document'] }])
    expect(vi.mocked(ai.fromDocument).mock.calls[0][0].text).toContain('Why did you subscribe?')
    expect(proposal).toMatchObject({ goal: 'Understand why subscribers stay with a meal kit.', audience: 'Adults who subscribe to a meal kit.', name: 'Meal kit retention', inferredBrief: true })
    expect(proposal.intro).toMatch(/I found 2 questions: 2 open-ended and 0 closed-ended/)
  })

  it('asks for the goal and audience only when no model can write them', async () => {
    const down = noAi()
    const { pending } = await chat([{ text: '1. Why did you subscribe?' }], 'review', down)
    expect(pending?.kind).toBe('goal')
  })

  it('uses the project’s default language when the questions are in more than one, where Manual asks', async () => {
    const mixed = `${GOAL}. Audience profile: adults who subscribed this year.\nWhy did you cancel your subscription to the meal kit?\n¿Qué tan satisfecho estabas con la entrega de tus cajas de comida?\nHow satisfied were you with the delivery of your boxes?`
    const auto = await chat([{ text: mixed }], 'review', noAi())
    expect(auto.proposal.languageConflict).toBeUndefined()
    expect(auto.proposal.settings.language).toBeUndefined()
    const manual = await chat([{ text: mixed }], 'as-written', noAi())
    expect(manual.proposal.languageConflict).toBe(true)
  })
})

describe('after the system understood', () => {
  it('sends a free-form request for changes to the AI', async () => {
    const ai = noAi()
    const changed = { name: 'n', goal: 'changed', audience: 'a', questions: [], settings: {}, intro: 'i', outro: 'o', clarifications: [] } as Proposal
    ai.full = vi.fn(async () => changed)
    const { proposal, log } = await chat([{ text: `${GOAL}. Audience: subscribers.\nLearning objectives:\n- Understand why subscribers stay.\n- Identify what they value most.` }, { text: 'Make it about lapsed customers instead' }], 'as-written', ai)
    expect(log).toEqual([{ asked: undefined, used: [] }, { asked: undefined, used: ['full'] }])
    expect(proposal.goal).toBe('changed')
  })
})

describe('the default language', () => {
  const EN_Q = 'Why did you cancel your subscription to the meal kit?\nHow satisfied were you with the delivery of your boxes?'
  const ES_Q = '¿Por qué cancelaste tu suscripción al servicio de comidas?\n¿Qué tan satisfecho estabas con la entrega de tus cajas?'
  const ES_DOC = '1. ¿Por qué cancelaste tu suscripción al servicio de comidas?\n2. ¿Qué tan satisfecho estabas con la entrega de tus cajas?'
  const withBrief = (q: string) => `${GOAL}. Audience profile: adults who subscribed this year.\n${q}`

  it('is set by the language of the questions pasted in the message', async () => {
    const en = await chat([{ text: withBrief(EN_Q) }], 'as-written', noAi())
    expect(en.proposal.settings.language).toEqual({ value: 'en-US', stated: true })
    const es = await chat([{ text: withBrief(ES_Q) }], 'as-written', noAi())
    expect(es.proposal.settings.language).toEqual({ value: 'es-ES', stated: true })
    expect(es.proposal.languageConflict).toBeUndefined()
  })

  it('is set by the language of the attached document', async () => {
    const ai = noAi()
    ai.fromDocument = vi.fn(async () => ({ name: 'Cancelaciones', goal: 'Entender por qué cancelan.', audience: 'Suscriptores recientes' }))
    const { proposal } = await chat([{ text: '', file: doc(ES_DOC) }], 'as-written', ai)
    expect(proposal.settings.language).toEqual({ value: 'es-ES', stated: true })
  })

  it('is left to the researcher when the document and the message use different languages, or either mixes languages', async () => {
    const differ = await chat([{ text: withBrief(EN_Q), file: doc(ES_DOC) }], 'as-written', noAi())
    expect(differ.proposal.settings.language).toBeUndefined()
    expect(differ.proposal.languageConflict).toBe(true)
    const mixed = await chat([{ text: withBrief(`${EN_Q}\n${ES_Q}`) }], 'as-written', noAi())
    expect(mixed.proposal.languageConflict).toBe(true)
    const mixedDoc = await chat([{ text: `${GOAL}. Audience profile: adults who subscribed this year.`, file: doc(`${EN_Q}\n${ES_DOC}`) }], 'as-written', noAi())
    expect(mixedDoc.proposal.languageConflict).toBe(true)
  })

  it('is asked when nothing shows it (no questions and no document), and when it is a language the app does not support', async () => {
    const none = await chat([{ text: `${GOAL}. Audience profile: adults who subscribed this year.` }], 'as-written', noAi())
    expect(none.proposal.settings.language).toBeUndefined()
    expect(none.proposal.languageConflict).toBeUndefined()
    const french = await chat([{ text: withBrief('Quelle est la raison principale de votre annulation du service ?\nQuel est votre avis sur la livraison de vos repas ?') }], 'as-written', noAi())
    expect(french.proposal.settings.language).toBeUndefined()
  })

  it('an explicit request wins over what the text is written in', async () => {
    const { proposal } = await chat([{ text: `${withBrief(EN_Q)}\nPlease write the study in Spanish.` }], 'as-written', noAi())
    expect(proposal.settings.language).toEqual({ value: 'es-ES', stated: true })
  })
})

describe('when no AI model can answer', () => {
  const down = (): IntakeAi => ({
    fromDocument: vi.fn(async () => {
      throw new Error('daily_limit')
    }),
    options: vi.fn(async () => {
      throw new Error('daily_limit')
    }),
    full: vi.fn(async () => {
      throw new Error('daily_limit')
    }),
  })

  it('reads the goal, audience and name a document states itself when no model can read it (Manual tries once, then the rules carry on)', async () => {
    const ai = down()
    const text = 'Meal kit cancellations\nResearch goal: Understand why subscribers cancel a meal kit and what would bring them back.\nAudience profile: US adults who cancelled in the last 3 months.\nLearning objectives:\n- Understand why subscribers cancel.\n- Identify what would bring them back.\n\n1. Why did you cancel your subscription to the meal kit?'
    const { proposal, log } = await chat([{ text: '', file: doc(text) }], 'as-written', ai)
    expect(ai.fromDocument).not.toHaveBeenCalled()
    expect(log).toEqual([{ asked: undefined, used: ['full'] }])
    expect(proposal).toMatchObject({ goal: 'Understand why subscribers cancel a meal kit and what would bring them back', audience: 'US adults who cancelled in the last 3 months', name: 'Meal kit cancellations' })
    expect(proposal.inferredBrief).toBeUndefined()
  })

  it('asks for the goal itself when a document does not state it and the AI cannot read it', async () => {
    const { proposal, pending } = await chat([{ text: '', file: doc('1. Why did you cancel your subscription to the meal kit?\n2. Which of these would bring you back?\n- Price\n- Recipes') }], 'as-written', down())
    expect(pending?.kind).toBe('goal')
    expect(proposal.intro).not.toMatch(/AI|rules/)
    expect(proposal.questions).toHaveLength(2)
  })

  it('fills in generic answer options in Auto mode and says so', async () => {
    const { proposal } = await chat([{ text: `${GOAL}. Audience profile: adults who subscribed this year.\n1. Did you ever skip a delivery? Select one\n2. Which of the following mattered most?` }], 'review', down())
    expect(proposal.questions.map((q) => q.options)).toEqual([['Yes', 'No', 'Not sure'], ['Option 1', 'Option 2', 'Option 3']])
    expect(proposal.outro).toContain('generic answer options')
  })

  it('changes the goal, audience or name by rules, and says what it cannot do for anything else', async () => {
    const ai = down()
    const first = await chat([{ text: GOAL }, { text: 'Adults who subscribed this year' }, { text: 'Understand why subscribers stay with the service.\nIdentify what they value most.' }, { text: 'Change the audience to US adults who cancelled' }], 'as-written', ai)
    expect(first.proposal.audience).toBe('US adults who cancelled')
    expect(first.proposal.goal).toBe(GOAL)
    const other = await chat([{ text: GOAL }, { text: 'Adults who subscribed this year' }, { text: 'Understand why subscribers stay with the service.\nIdentify what they value most.' }, { text: 'Make it more exciting' }], 'as-written', ai)
    expect(other.proposal.audience).toBe('Adults who subscribed this year')
    expect(other.proposal.intro).toContain('change the audience to')
    expect(other.proposal.intro).not.toMatch(/\bAI\b|rules/)
  })

  it('asks for the questions when a file cannot be read without AI', async () => {
    const { proposal, pending } = await chat([{ text: '', file: { name: 'brief.pdf', type: 'PDF', inline: { mimeType: 'application/pdf', data: 'AAA' } } }], 'as-written', down())
    expect(pending?.kind).toBe('goal')
    expect(proposal.intro).toContain('paste its questions')
  })
})

describe('the research method', () => {
  const FULL = `${GOAL}. Audience profile: adults who subscribed in the last year.\nLearning objectives:\n- Understand why subscribers stay.\n- Identify what they value most.\n1. Why did you subscribe?`
  it('is not named while the first message is read: Auto names it once the method is chosen (see chooseResearchType)', async () => {
    const ai = noAi()
    const auto = await chat([{ text: FULL }], 'review', ai)
    expect(auto.proposal.researchType).toBeUndefined()
    expect(auto.log).toEqual([{ asked: undefined, used: [] }])
    const manual = await chat([{ text: FULL }], 'as-written', ai)
    expect(manual.proposal.researchType).toBeUndefined()
  })
})

describe('messages in the researcher’s own text or document', () => {
  const DOC = `Research goal: understand why subscribers stay with the meal kit service.\nAudience: adults who subscribed in the last year.\n\nWelcome message:\nHi there! Thanks for chatting with us about your meal kit.\n\nGoodbye message: You were great, thank you!\n\n1. Why did you subscribe?\n2. What almost made you cancel?`
  it('keeps a welcome and goodbye found in a document as written, out of the goal and the questions', async () => {
    const { proposal } = await chat([{ text: 'Here is my brief.', file: doc(DOC) }], 'as-written', noAi())
    expect(proposal.welcome).toBe('Hi there! Thanks for chatting with us about your meal kit.')
    expect(proposal.goodbye).toBe('You were great, thank you!')
    expect(proposal.questions.map((q) => q.text)).toEqual(['Why did you subscribe?', 'What almost made you cancel?'])
    expect(proposal.goal).toBe('understand why subscribers stay with the meal kit service')
  })
  it('keeps one found in the typed message too, and leaves the other unset', async () => {
    const { proposal } = await chat([{ text: `${GOAL}. Audience profile: adults who subscribed in the last year.\nGoodbye message: Cheers, and thanks!` }], 'as-written', noAi())
    expect(proposal.goodbye).toBe('Cheers, and thanks!')
    expect(proposal.welcome).toBeUndefined()
  })
  it('survives the answers to later asks', async () => {
    const { proposal } = await chat([{ text: `Welcome message: Hello friend, thanks for joining.\n${GOAL}.` }, { text: 'Adults in the US who subscribed in the last year' }], 'as-written', noAi())
    expect(proposal.welcome).toBe('Hello friend, thanks for joining.')
    expect(proposal.audience).toBe('Adults in the US who subscribed in the last year')
  })
})


describe('a message that says too little: the AI asks before it drafts anything (Manual and Auto)', () => {
  const answers = [
    { enough: false, question: 'What decision will this research help you make?' },
    { enough: false, question: 'Who should take part?', choices: [{ label: 'Current subscribers' }, { label: 'Former subscribers' }] },
    { enough: true },
  ]
  const withClarify = (replies: Awaited<ReturnType<NonNullable<IntakeAi['clarify']>>>[]) => {
    const ai = noAi()
    let i = 0
    ai.clarify = vi.fn(async () => replies[Math.min(i++, replies.length - 1)])
    ai.fromDocument = vi.fn(async () => ({ name: 'Meal kit retention', goal: 'Learn why subscribers stay.', audience: 'US subscribers', objectives: ['Understand why subscribers stay.', 'Identify what they value most.'], links: [] }))
    return ai
  }
  /** Plays the turns with the running context the hook keeps. */
  async function talk(turns: string[], mode: 'as-written' | 'review', ai: IntakeAi) {
    let previous: Proposal | null = null
    let pending: Ask | null = null
    const log: { asked: string | undefined; question?: string }[] = []
    let context = ''
    for (const text of turns) {
      context = `${context}\n${text}`.trim()
      const r = await advanceIntake({ text, file: null, previous, pending, mode, context }, ai)
      previous = r.proposal
      pending = r.pending
      log.push({ asked: r.pending?.kind, question: r.pending?.clarification.question })
    }
    return { proposal: previous!, log }
  }
  for (const mode of ['as-written', 'review'] as const) {
    it(`keeps asking until it has enough, then drafts the goal, the audience and the objectives from everything said (${mode})`, async () => {
      const ai = withClarify(answers)
      const { proposal, log } = await talk(['meal kits', 'To decide what to improve next', 'Current subscribers'], mode, ai)
      // Both Keep as is and Improve it then ask which of the drafted learning objectives to keep (checkboxes).
      expect(log.map((l) => l.asked)).toEqual(['clarify', 'clarify', 'objectives'])
      expect(log[0].question).toBe('What decision will this research help you make?')
      expect(log[1].question).toBe('Who should take part?')
      expect(ai.clarify).toHaveBeenCalledTimes(3)
      expect(ai.fromDocument).toHaveBeenCalledTimes(1)
      // The brief is written from all of it, not from the last answer only.
      const source = vi.mocked(ai.fromDocument).mock.calls[0][0].text ?? ''
      expect(source).toContain('meal kits')
      expect(source).toContain('Current subscribers')
      expect(proposal).toMatchObject({ goal: 'Learn why subscribers stay.', audience: 'US subscribers' })
    })
  }
  it('consults the AI also when the message has questions or a file: they can be unusable too (user, 2026-11-04)', async () => {
    const ai = withClarify([{ enough: false, question: 'What decision will this inform?' }])
    const { log } = await talk(['1. Why did you subscribe?\n2. What would make you stay?'], 'review', ai)
    expect(ai.clarify).toHaveBeenCalledTimes(1)
    expect(log[0].asked).toBe('clarify')
    const withFile = withClarify([{ enough: false, question: 'Who should take part?' }])
    const r = await advanceIntake({ text: '', file: { name: 'q.txt', type: 'text/plain', text: '1. Why did you subscribe?\n2. What would make you stay?' }, previous: null, pending: null, mode: 'review', context: '1. Why did you subscribe?\n2. What would make you stay?' }, withFile)
    expect(withFile.clarify).toHaveBeenCalledTimes(1)
    expect(r.pending?.kind).toBe('clarify')
  })
  it('questions or a file are not stopped as "another format": the AI asks what is missing, with choices', async () => {
    const ai = withClarify([{ format: 'other_format', enough: false, question: 'I set up AI Interviews. Would you like one?' } as never, { enough: false, question: 'Who should take part?', choices: [{ label: 'Students', description: 'Enrolled this term' }] }])
    const r = await advanceIntake({ text: '1. Why did you subscribe?\n2. What would make you stay?', file: null, previous: null, pending: null, mode: 'review', context: '1. Why did you subscribe?\n2. What would make you stay?' }, ai)
    expect(r.pending?.kind).not.toBe('unsupported')
    expect(vi.mocked(ai.clarify!).mock.calls[0][0]).toContain('brought questions or a file')
    expect(r.pending?.clarification.question).toBe('Who should take part?')
  })
  it('a question about what was brought does not name its kind of document', async () => {
    const ai = withClarify([{ enough: false, question: 'What would you most like the interview to explore about this survey?' }])
    const r = await advanceIntake({ text: '1. Why did you subscribe?', file: null, previous: null, pending: null, mode: 'review', context: '1. Why did you subscribe?' }, ai)
    expect(r.pending?.clarification.question).toBe('What would you most like the interview to explore?')
  })
  it('a goal that is complete keeps the researcher’s words: the AI is consulted once and says it is enough', async () => {
    const ai = withClarify([{ enough: true }])
    const { proposal, log } = await talk([GOAL], 'as-written', ai)
    expect(ai.clarify).toHaveBeenCalledTimes(1)
    expect(log[0].asked).not.toBe('clarify')
    expect(proposal.goal).toContain(GOAL)
  })
  it('a one-line topic that the rules read as a goal still gets questions, and its goal is written again from everything said', async () => {
    const ai = withClarify([{ enough: false, question: 'What decision will this inform?' }, { enough: true }])
    const { proposal, log } = await talk(['Find out what people think about our pricing.', 'Whether to raise prices next quarter'], 'as-written', ai)
    // "Find out what people think…" says what they want to learn: the objectives are not asked about (2026-11-16).
    expect(log.map((l) => l.asked)).toEqual(['clarify', undefined])
    expect(log[0].question).toBe('What decision will this inform?')
    expect(vi.mocked(ai.fromDocument).mock.calls[0][0].text ?? '').toContain('raise prices')
    expect(proposal.goal).toBe('Learn why subscribers stay.')
  })
  it('stops asking after three questions and drafts with what it has', async () => {
    const ai = withClarify([{ enough: false, question: 'More?' }])
    const { log } = await talk(['vague', 'a', 'b', 'c'], 'as-written', ai)
    expect(log.map((l) => l.asked)).toEqual(['clarify', 'clarify', 'clarify', 'objectives'])
    expect(ai.fromDocument).toHaveBeenCalledTimes(1)
  })
  it('says another format is not possible and drafts nothing, without using up one of the three questions', async () => {
    const ai = withClarify([{ enough: false, question: 'I set up AI Interviews, so a survey is not possible here today.', format: 'other_format' }])
    const { proposal, log } = await talk(['Set up a survey on our new app'], 'as-written', ai)
    expect(log).toEqual([{ asked: 'unsupported', question: 'I set up AI Interviews, so a survey is not possible here today.' }])
    expect(proposal.questions).toEqual([])
    expect(ai.fromDocument).not.toHaveBeenCalled()
  })
  it('treats something that is not research the same way, with a message of its own when the model gives none', async () => {
    const ai = withClarify([{ enough: false, format: 'unrelated' }])
    const { log } = await talk(['Write me an invoice for 10 hours of work'], 'as-written', ai)
    expect(log[0].asked).toBe('unsupported')
    expect(log[0].question).toContain('AI Interviews')
  })
  it('starts over with all three questions when the next message is a new request', async () => {
    const replies = [{ enough: false, question: 'A survey is not possible here today.', format: 'other_format' as const }, { enough: false, question: 'Which part matters most?' }, { enough: false, question: 'Who should take part?' }, { enough: false, question: 'Why does it matter?' }, { enough: false, question: 'A fourth?' }]
    const ai = withClarify(replies)
    const { log } = await talk(['Set up a survey', 'Find out what people think about our pricing.', 'x', 'y', 'z'], 'as-written', ai)
    expect(log.map((l) => l.asked)).toEqual(['unsupported', 'clarify', 'clarify', 'clarify', undefined])
    expect(vi.mocked(ai.clarify!).mock.calls[1]).toEqual(['Find out what people think about our pricing.', 0])
  })
  it('falls back to the usual order of asks when no model can answer', async () => {
    const ai = noAi()
    ai.clarify = vi.fn(async () => {
      throw new Error('daily_limit')
    })
    const { log } = await talk(['meal kit subscribers'], 'as-written', ai)
    expect(log[0].asked).toBe('goal')
  })
})

describe('the brief is written from the researcher’s turns with the clarifying questions they answered', () => {
  it('puts each question before its answer as an "Assistant asked:" line, and keeps the first message as it is', () => {
    const first = briefWithTurn('', undefined, 'Find out what people think about our pricing.')
    expect(first).toBe('Find out what people think about our pricing.')
    const second = briefWithTurn(first, 'What decision will this inform?', 'Not sure')
    expect(second).toBe('Find out what people think about our pricing.\n\nAssistant asked: What decision will this inform?\nNot sure')
    expect(briefWithTurn(second, 'Who should take part?', 'Current subscribers')).toContain('Assistant asked: Who should take part?\nCurrent subscribers')
  })
  it('is what the goal is written from when the AI has enough, while its answers are still checked against the researcher’s own words', async () => {
    const ai = noAi()
    ai.clarify = vi.fn(async (_c, asked) => (asked === 0 ? { enough: false, question: 'What decision will this inform?' } : { enough: true }))
    ai.fromDocument = vi.fn(async () => ({ name: 'Pricing', goal: 'Learn what people think of pricing.', audience: 'US adults', objectives: ['Understand views on price.', 'Identify what drives them.'], links: [] }))
    const first = await advanceIntake({ text: 'Find out what people think about our pricing.', file: null, previous: null, pending: null, mode: 'as-written', context: 'Find out what people think about our pricing.', briefContext: 'Find out what people think about our pricing.' }, ai)
    expect(first.pending?.kind).toBe('clarify')
    const briefContext = briefWithTurn('Find out what people think about our pricing.', first.pending?.clarification.question, 'Not sure')
    await advanceIntake({ text: 'Not sure', file: null, previous: first.proposal, pending: first.pending, mode: 'as-written', context: 'Find out what people think about our pricing.\nNot sure', briefContext }, ai)
    const sent = vi.mocked(ai.fromDocument).mock.calls[0][0].text ?? ''
    expect(sent).toContain('Assistant asked: What decision will this inform?\nNot sure')
    expect(vi.mocked(ai.clarify!).mock.calls[1][0]).toBe('Find out what people think about our pricing.\nNot sure')
  })
})

describe('a document built as written that does not say what the study is for', () => {
  it('asks the goal through the AI\'s clarifying question, with choices, not the bare question', async () => {
    const questions = '1. How did you find the checkout page?\n2. What, if anything, slowed you down at checkout?'
    const clarify = vi.fn<NonNullable<IntakeAi['clarify']>>()
      // Asked first whether what was brought is enough: the model says yes, though no goal can be read from it.
      .mockResolvedValueOnce({ enough: true })
      // Asked again, told the goal is not stated: it asks with choices.
      .mockResolvedValueOnce({ enough: false, question: 'What do you most want to learn about checkout?', choices: [{ label: 'Where people drop off' }, { label: 'What slows them down' }] })
    const read = { name: 'Checkout', intro: '', outro: '', clarifications: [], settings: {}, goal: '', audience: '', questions: [{ text: 'How did you find the checkout page?', kind: 'open-end' as const }, { text: 'What, if anything, slowed you down at checkout?', kind: 'open-end' as const }] }
    const ai: IntakeAi = { ...noAi(), full: vi.fn(async () => read), fromDocument: vi.fn(async () => ({ name: '', goal: '', audience: '' })), clarify }
    const r = await advanceIntake({ text: '', file: doc(questions), previous: null, pending: null, mode: 'as-written', context: questions }, ai)
    expect(clarify).toHaveBeenCalledTimes(2)
    expect(String(clarify.mock.calls[1][0])).toContain('does not say what they want to learn')
    expect(r.pending?.kind).toBe('clarify')
    expect(r.pending?.clarification.choices?.map((c) => c.label)).toEqual(['Where people drop off', 'What slows them down'])
  })

  it('keeps the plain goal question when no model answers', async () => {
    const questions = '1. How did you find the checkout page?\n2. What, if anything, slowed you down at checkout?'
    const r = await advanceIntake({ text: '', file: doc(questions), previous: null, pending: null, mode: 'as-written', context: questions }, noAi())
    expect(r.pending?.kind).toBe('goal')
  })
})
