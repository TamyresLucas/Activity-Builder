import { describe, expect, it, beforeAll, afterAll } from 'vitest'
import { goalWithoutAsides, applyAnswer, defaultScale, detectSettings, languagesIn, emptyDraft, extractAudience, extractMessages, kindOf, looksLikeGoal, nameFromGoal, nextAsk, parseOptionList, parseQuestions, questionsWithoutOptions, readMessage, replyFor, scaleStated, withDefaultScales } from '../intake/system'
import { enableAllFeatures, restoreFeatures } from '../features'

// These tests cover the parts switched off in the prototype (2026-11-13): they run with them on, so the behaviour is kept for when they come back.
beforeAll(enableAllFeatures)
afterAll(restoreFeatures)

const GOAL = 'I want to understand why our subscribers stay with us instead of switching to a competing meal kit service'

describe('looksLikeGoal', () => {
  it('recognises text that says what the researcher is trying to learn', () => {
    for (const t of [GOAL, 'We are trying to find out what makes people cancel their plan', 'The research goal is to measure satisfaction with delivery', 'Understand why customers leave after the first month', 'To learn how families decide what to cook']) expect(looksLikeGoal(t), t).toBe(true)
  })

  it('does not take a topic, a short phrase or a question list for a goal', () => {
    for (const t of ['meal kit subscribers', 'Hello there', 'Price, quality and delivery', 'Our subscribers are great']) expect(looksLikeGoal(t), t).toBe(false)
  })
})

describe('readMessage (the first message)', () => {
  it('uses a stated goal as written, and finds the audience when the text names it', () => {
    const { draft, note } = readMessage(`${GOAL}. Audience profile: adults in the US who subscribed in the last year.`)
    expect(draft.goal).toContain('why our subscribers stay')
    expect(draft.audience).toBe('adults in the US who subscribed in the last year')
    expect(draft.questions).toEqual([])
    expect(note).toBe('')
    expect(draft.name).toBe('Subscribers stay with us instead')
  })

  it('reads a list of questions and leaves the goal and audience empty', () => {
    const { draft } = readMessage('1. Why did you subscribe?\n2. How satisfied are you with delivery?\n3. Which factor mattered most?\n- Price\n- Variety\n- Quality')
    expect(draft.goal).toBe('')
    expect(draft.questions.map((q) => [q.text, q.kind, q.options])).toEqual([
      ['Why did you subscribe?', 'open-end', undefined],
      ['How satisfied are you with delivery?', 'rating', undefined],
      ['Which factor mattered most?', 'select-one', ['Price', 'Variety', 'Quality']],
    ])
  })

  it('takes a goal sentence with questions under it as both', () => {
    const { draft } = readMessage('We want to understand why people cancel.\n1. Why did you cancel?\n2. What would bring you back?')
    expect(draft.goal).toBe('We want to understand why people cancel.')
    expect(draft.questions).toHaveLength(2)
  })

  it('treats one unmarked research question as the goal', () => {
    expect(readMessage('Why do our subscribers cancel after the first month?').draft.goal).toBe('Why do our subscribers cancel after the first month?')
  })

  it('keeps vague text as a note and does not use it as the goal', () => {
    const { draft, note } = readMessage('meal kit subscribers')
    expect(draft.goal).toBe('')
    expect(note).toBe('meal kit subscribers')
  })

  it('finds settings the text asks for', () => {
    expect(readMessage(`${GOAL}, in Spanish, and record video`).draft.settings).toMatchObject({ language: { value: 'es-ES', stated: true }, recordVideo: { value: true, stated: true } })
  })
})

describe('question rules', () => {
  it('types a question from its wording and what is listed under it', () => {
    // Ranking is out of scope (Tamy, 2026-12-14): asked as an open question when nothing is listed under it.
    expect(kindOf('Rank these features by importance', [])).toBe('open-end')
    expect(kindOf('How likely are you to recommend us?', [])).toBe('rating')
    expect(kindOf('Rate our delivery from 1 to 5', [])).toBe('rating')
    expect(kindOf('Select all that apply', ['A', 'B'])).toBe('select-multiple')
    // What respondents hand over or record.
    expect(kindOf('Upload a photo of your latest meal kit box', [])).toBe('upload-photo')
    expect(kindOf('Please share up to 5 pictures of your kitchen.', [])).toBe('upload-photo')
    expect(kindOf('Take a clear photo of the packaging', [])).toBe('upload-photo')
    expect(kindOf('Record a short video of yourself unpacking the box', [])).toBe('upload-video')
    expect(kindOf('Upload a video showing how you store the delivery', [])).toBe('upload-video')
    expect(kindOf('Attach your weekly meal plan, if you keep one (PDF or DOCX)', [])).toBe('upload-document')
    expect(kindOf('Upload your last receipt', [])).toBe('upload-document')
    expect(kindOf('Share your screen and show us how you order.', [])).toBe('screen-recording')
    expect(kindOf('Please screen record yourself finding the pricing page', [])).toBe('screen-recording')
    expect(kindOf('What do you prefer?', ['A', 'B'])).toBe('select-one')
    expect(kindOf('Which of the following do you use?', [])).toBe('select-one')
    expect(kindOf('Tell me about the last time you ordered.', [])).toBe('open-end')
  })

  it('reads a stated scale and its ends', () => {
    expect(scaleStated('Rate us from 1 to 5')).toEqual({ max: 5 })
    expect(scaleStated('Rate us (1 = Poor, 5 = Excellent)')).toEqual({ max: 5, lowLabel: 'Poor', highLabel: 'Excellent' })
    expect(scaleStated('a 7-point scale')).toEqual({ max: 7 })
    expect(scaleStated('How satisfied are you?')).toBeUndefined()
  })

  it('reads lettered and indented options, and a label from the first words', () => {
    const [q] = parseQuestions('1. Which do you prefer?\n   a) Fresh\n   b) Frozen\n   c) Either')
    expect(q).toMatchObject({ kind: 'select-one', options: ['Fresh', 'Frozen', 'Either'], label: 'Which do you prefer' })
    expect(q.context).toContain('Listen for')
  })
})

describe('the system asks what is missing', () => {
  const questions = parseQuestions('1. How satisfied are you with delivery?\n2. Which of the following mattered most?')

  it('in Manual mode asks the scale, then the options, then the goal, then the audience — one at a time', () => {
    let draft = { ...emptyDraft(), questions }
    const scale = nextAsk(draft, 'as-written')!
    expect(scale.kind).toBe('scale')
    expect(scale.clarification.choices?.map((c) => c.label)).toEqual(['3 points', '5 points'])
    draft = applyAnswer(draft, scale, '5 points: 1 = Poor, 5 = Excellent')!
    expect(draft.questions[0].scale).toEqual({ max: 5, lowLabel: 'Poor', highLabel: 'Excellent' })
    const options = nextAsk(draft, 'as-written')!
    expect(options.kind).toBe('options')
    expect(options.clarification.choices).toBeUndefined()
    draft = applyAnswer(draft, options, 'Price, Variety or Quality')!
    expect(draft.questions[1].options).toEqual(['Price', 'Variety', 'Quality'])
    const goal = nextAsk(draft, 'as-written')!
    expect(goal.kind).toBe('goal')
    draft = applyAnswer(draft, goal, GOAL)!
    expect(draft.name).toBe('Subscribers stay with us instead')
    const audience = nextAsk(draft, 'as-written')!
    expect(audience.kind).toBe('audience')
    draft = applyAnswer(draft, audience, 'for adults who subscribed this year')!
    expect(draft.audience).toBe('adults who subscribed this year')
    // The learning objectives come last, in Manual only, and an answer with no usable objective is not accepted.
    const objectives = nextAsk(draft, 'as-written')!
    expect(objectives.kind).toBe('objectives')
    expect(applyAnswer(draft, objectives, 'too short')).toBeNull()
    draft = applyAnswer(draft, objectives, '- Understand why subscribers stay.\n- Identify what they value most.')!
    expect(draft.objectives).toEqual(['Understand why subscribers stay', 'Identify what they value most'])
    expect(nextAsk(draft, 'as-written')).toBeNull()
    // Auto never asks for them.
    expect(nextAsk({ ...draft, objectives: undefined }, 'review')).toBeNull()
  })

  it('in Auto mode only asks the goal and the audience, and fills a rating scale from the wording', () => {
    const draft = withDefaultScales({ ...emptyDraft(), questions })
    expect(draft.questions[0].scale).toEqual({ max: 5, lowLabel: 'Very dissatisfied', highLabel: 'Very satisfied' })
    expect(nextAsk(draft, 'review')!.kind).toBe('goal')
    expect(questionsWithoutOptions(draft)).toEqual([1])
  })

  it('does not accept an answer that does not answer, so the same question is asked again', () => {
    const draft = { ...emptyDraft(), questions }
    const scale = nextAsk(draft, 'as-written')!
    expect(applyAnswer(draft, scale, 'I am not sure')).toBeNull()
    expect(applyAnswer(draft, scale, '7 points')).toBeNull()
    expect(applyAnswer(draft, scale, '   ')).toBeNull()
  })

  it('a stated goal answer also gives the audience when it names one', () => {
    const goal = nextAsk(emptyDraft(), 'review')!
    const draft = applyAnswer(emptyDraft(), goal, 'We want to learn why people cancel. The audience is lapsed subscribers from the last year.')!
    expect(draft.audience).toBe('lapsed subscribers from the last year')
  })
})

describe('the reply looks like the AI\'s', () => {
  it('is the next question while something is missing, and the goal and audience to confirm when it is complete', () => {
    const asking = replyFor(emptyDraft(), nextAsk(emptyDraft(), 'as-written'))
    expect(asking.clarifications).toHaveLength(1)
    expect(asking.intro).toContain('research goal')
    const done = replyFor({ ...emptyDraft(), goal: GOAL, audience: 'subscribers', questions: parseQuestions('1. Why did you subscribe?') }, null)
    expect(done.clarifications).toEqual([])
    expect(done.intro).toBe('From your question, I’ve drafted the research goal, the audience and the topics to find out about.')
    expect(done.outro).toContain('what you’d change')
    expect(done.name).toBe('New research study')
  })
})

describe('small helpers', () => {
  it('lists options typed in different ways', () => {
    expect(parseOptionList('Price, Variety, Quality')).toEqual(['Price', 'Variety', 'Quality'])
    expect(parseOptionList('Price;Variety or Quality')).toEqual(['Price', 'Variety', 'Quality'])
    expect(parseOptionList('- Price\n- Variety\n- Quality')).toEqual(['Price', 'Variety', 'Quality'])
    expect(parseOptionList('1) Price\n2) Variety')).toEqual(['Price', 'Variety'])
  })

  it('finds audience, settings, a name and default scale ends', () => {
    expect(extractAudience('Among our subscribers in the UK who joined last year.')).toBe('our subscribers in the UK who joined last year')
    expect(extractAudience('We want to learn about price.')).toBe('')
    expect(detectSettings('Please write it in Spanish').language).toEqual({ value: 'es-ES', stated: true })
    expect(detectSettings('Queremos entender por qué los clientes cancelan el servicio para mejorar la experiencia con la entrega').language).toBeUndefined()
    expect(detectSettings('We want to learn about price.')).toEqual({})
    expect(nameFromGoal('Understand how families decide what to cook each week')).toBe('Families decide what to cook')
    expect(defaultScale('How likely are you to recommend us?')).toEqual({ max: 5, lowLabel: 'Very unlikely', highLabel: 'Very likely' })
  })
})

describe('the goal in a first message', () => {
  it('leaves out the instruction to read the attachment and the audience sentence, which has its own field', () => {
    const { draft } = readMessage('Use the attached notes. I want to learn why online bookstore customers abandon their cart at checkout. Audience: US adults who bought books online in the last 6 months.')
    expect(draft.goal).toBe('I want to learn why online bookstore customers abandon their cart at checkout.')
    expect(draft.audience).toBe('US adults who bought books online in the last 6 months')
  })
  it('keeps the whole text when nothing else would be left', () => {
    expect(goalWithoutAsides('Audience: US adults who bought books online.')).toBe('Audience: US adults who bought books online.')
  })
})

describe('languagesIn', () => {
  it('reads the languages of a text piece by piece, with no AI', async () => {
    expect(await languagesIn('Why did you cancel your subscription to the meal kit?')).toEqual(['en-US'])
    expect(await languagesIn('¿Por qué cancelaste tu suscripción al servicio de comidas?')).toEqual(['es-ES'])
    expect((await languagesIn('Why did you cancel your subscription to the meal kit?\n¿Qué tan satisfecho estabas con la entrega?')).sort()).toEqual(['en-US', 'es-ES'])
    expect(await languagesIn('Quelle est la raison principale de votre annulation ?')).toEqual(['other'])
    expect(await languagesIn('Price. Taste.')).toEqual([])
  })

  it('does not take a short English sentence for another language', async () => {
    const text = 'Customer research notes: shoppers abandon carts when shipping costs appear late, when forced to create an account, and when the delivery date is unclear.\nReturning customers care about loyalty points.'
    expect(await languagesIn(text)).toEqual(['en-US'])
  })

  it('ignores a language that is only a sliver of the text', async () => {
    const english = Array(3).fill('Why did you cancel your subscription to the meal kit? How satisfied were you with the delivery of your boxes? Which part of the service did you enjoy the most? What would make you come back to the service?').join(' ')
    expect(await languagesIn(`${english}\nQuelle est la raison de votre annulation ?`)).toEqual(['en-US'])
  })
})

describe('messages the researcher wrote', () => {
  it('finds a welcome and a goodbye by their labels and leaves the rest of the text', () => {
    const out = extractMessages('Welcome message: Hello and thanks for joining us today.\n\nGoodbye message: Thanks so much for helping us.\n\n1. Why did you subscribe?')
    expect(out.welcome).toBe('Hello and thanks for joining us today.')
    expect(out.goodbye).toBe('Thanks so much for helping us.')
    expect(out.rest).toContain('1. Why did you subscribe?')
    expect(out.rest).not.toContain('Hello and thanks')
  })
  it('takes only that line after "Label: text", so the next line is never swallowed', () => {
    const out = extractMessages('Welcome message: Hello and thanks for joining us today.\nI want to understand why people stay.')
    expect(out.welcome).toBe('Hello and thanks for joining us today.')
    expect(out.rest).toBe('I want to understand why people stay.')
  })
  it('takes the paragraph under a label that stands alone, and stops at a numbered question or another label', () => {
    const out = extractMessages('Introduction\n\nWelcome to our study of weekly shopping.\n1. How often do you shop?\nThank you:\nSee you next time.\nResearch goal: understand shopping habits')
    expect(out.welcome).toBe('Welcome to our study of weekly shopping.')
    expect(out.goodbye).toBe('See you next time.')
    expect(out.rest).toContain('1. How often do you shop?')
    expect(out.rest).toContain('Research goal: understand shopping habits')
  })
  it('guesses nothing: a label with no text, or the word in a sentence, is not a message', () => {
    const text = 'Welcome:\n\n1. Why did you subscribe?\nThe welcome flow matters to us.'
    expect(extractMessages(text)).toEqual({ rest: text })
  })
  it('keeps them out of the goal and the questions', () => {
    const { draft } = readMessage('I want to understand why subscribers stay with us instead of switching.\nWelcome message: Hi! Do you have a few minutes to talk about your meal kit?\n1. Why did you subscribe?')
    expect(draft.welcome).toBe('Hi! Do you have a few minutes to talk about your meal kit?')
    expect(draft.questions.map((q) => q.text)).toEqual(['Why did you subscribe?'])
    expect(draft.goal).toContain('understand why subscribers stay')
  })
})

describe('kindOf: a photo, video or file mentioned in a question is not a request to send one', () => {
  it('keeps questions about them as open questions', () => {
    for (const text of ['What do you think of the photos on our website?', 'Share your thoughts about the video you just watched.', 'Tell us about the files you keep for your recipes.', 'How do you feel about sending documents by email?', 'Why did you take a break from the service?', 'What is your first impression of the video ad?']) expect(kindOf(text, []), text).toBe('open-end')
  })
  it('still lets a closed or rating wording win when nothing is handed over', () => {
    expect(kindOf('How would you rate the video quality?', [])).toBe('rating')
    expect(kindOf('Which of these videos do you prefer?', ['A', 'B'])).toBe('select-one')
  })
  it('types pasted questions that way, and a numbered list keeps its order', () => {
    const questions = parseQuestions('1. Why did you subscribe?\n2. Upload a photo of your latest box.\n3. Record a short video of yourself unpacking it.\n4. Attach your meal plan.')
    expect(questions.map((q) => q.kind)).toEqual(['open-end', 'upload-photo', 'upload-video', 'upload-document'])
    expect(questions.every((q) => !q.options?.length)).toBe(true)
  })
})
