import { describe, expect, it } from 'vitest'
import type { Proposal } from '../ai/intake'
import { buildActivity } from '../ai/intake'
import { runIntakeAgent, type AgentReply, type AskAgent } from '../ai/intakeAgent'
import { FEATURES } from '../features'
import { settingsSteps } from '../intake/steps'
import { OBJECTIVES_WHY } from '../intake/system'
import { FIRST_CHECK } from '../creationSummary'
import { cutNote, lengthNote, lengthPushback, planMinutes, statedMinutes } from '../intake/length'
import { withoutNextStep } from '../intake/modeAsk'
import { isReviewRequest } from '../ai/reviewMode'
import { skipsQuestions, SKIP_ASKED } from '../intake/skip'
import { leavesItToTheAi } from '../intake/reply'
import { statesWhatToLearn } from '../intake/learningStated'
import { withQuestionDevices } from '../devices'
import { blankActivity } from '../blankActivity'

// The prototype as scoped down on 2026-11-13 (Tamy and Zolin): no research method, no quality check, no objective picker.

const call = (name: string, args: Record<string, unknown>): AgentReply => ({ content: { role: 'model', parts: [{ functionCall: { name, args } }] }, functionCalls: [{ name, args }] })
const say = (text: string): AgentReply => ({ content: { role: 'model', parts: [{ text }] }, text })
const scripted = (...replies: AgentReply[]): AskAgent => {
  const queue = [...replies]
  return async () => queue.shift() ?? say('Done.')
}
const PLAN = { goal: 'Learn why subscribers cancel in their first month, to decide whether to redesign onboarding.', audience: 'US subscribers who cancelled within 30 days', objectives: ['Understand why they cancel.', 'Identify what onboarding misses.'] }
const proposal = (over: Partial<Proposal> = {}): Proposal => ({ name: 'n', goal: 'g', audience: 'a', questions: [], settings: {}, intro: '', outro: '', clarifications: [], ...over })

describe('the scoped-down prototype', () => {
  it('ships with the research method, the quality check and the objective dropdown off, and asks what they want to learn', () => {
    expect(FEATURES).toEqual({ researchMethod: false, qualityCheck: false, objectivesPicker: false, askObjectives: true, builderInferredTags: false, chatUndo: false, otherLanguages: false })
  })

  it('never asks for the research method, in any mode; only a language conflict is asked', () => {
    expect(settingsSteps('ai-interview', proposal())).toEqual([])
    expect(settingsSteps('ai-interview', proposal({ researchType: 'unknown' }), 'review')).toEqual([])
    expect(settingsSteps('ai-interview', proposal({ languageConflict: true }))).toEqual(['language'])
    expect(settingsSteps('ai-interview', proposal({ languageConflict: true, settings: { language: { value: 'es-ES', stated: true } } }))).toEqual([])
  })

  it('builds every study as Custom, even when the AI named a method', () => {
    const built = buildActivity(proposal({ goal: PLAN.goal, researchType: 'concept-testing' }), 'ai-interview', 'Project', { researchType: 'concept-testing', language: 'en-US' })
    expect(built.researchType).toBe('unknown')
    expect(built.inferredResearchType).toBeUndefined()
  })

  it('asks "What do you want to learn with this study?" with the objectives the assistant wrote, to pick one or several (Tamy, 2026-11-13)', async () => {
    const text = 'Why do people cancel in the first month? US subscribers who cancelled within 30 days.'
    const r = await runIntakeAgent({ text, previous: null, pending: null, mode: 'review', source: text }, [], scripted(call('update_plan', { ...PLAN, name: 'First-month cancellations' }), say('Drafted.')))
    expect(r.pending?.kind).toBe('objectives')
    expect(r.pending?.clarification).toMatchObject({ question: 'What do you want to learn with this study?', multiple: true, choices: PLAN.objectives.map((label) => ({ label })) })
    expect(r.proposal.intro).not.toContain(OBJECTIVES_WHY)
    expect(r.proposal.intro).not.toContain('research method')
  })

  it('points to a review in the chat, not to Run quality check', () => {
    expect(FIRST_CHECK).not.toContain('Run quality check')
    expect(FIRST_CHECK).toContain('one at a time')
  })
})

describe('a length the questions do not fit', () => {
  const q = (text: string) => ({ text, kind: 'open-end' as const })
  const result = (n: number) => ({ proposal: proposal({ questions: Array.from({ length: n }, (_, i) => q(`Question ${i + 1}?`)) }), pending: null, usedAi: [] })

  it('is said once, with the choice to keep every question or cut to what fits', () => {
    const r = lengthPushback('I want a 5 minute interview with 10 questions.', result(10))
    expect(r?.pending?.kind).toBe('clarify')
    expect(r?.proposal.lengthAsked).toBe(true)
    const [keep, cut] = r!.pending!.clarification.choices!
    expect(keep.label).toBe('Keep all 10 questions')
    const fits = Number(cut.label.match(/\d+/)![0])
    expect(fits).toBeGreaterThan(0)
    expect(fits).toBeLessThan(10)
    expect(planMinutes(Array.from({ length: fits }, () => q('x')))).toBeLessThanOrEqual(5)
    expect(lengthPushback('5 minute interview', { ...r!, pending: null })).toBeNull()
  })

  it('says nothing when the plan fits, no length was stated, or the turn asks something else', () => {
    expect(lengthPushback('A 30 minute interview, please.', result(4))).toBeNull()
    expect(lengthPushback('Ask about cancellations.', result(10))).toBeNull()
    expect(lengthPushback('a 5 minute interview', { ...result(10), pending: { kind: 'clarify', intro: '', clarification: { question: 'Which?' } } })).toBeNull()
  })

  it('explains the conflict in the reply and keeps the title of the choices short (Tamy, 2026-11-16)', () => {
    const base = result(14)
    const r = lengthPushback('Make it a 10-minute interview.', { ...base, proposal: { ...base.proposal, intro: 'You will hear from US subscribers. A draft to review comes next; you can change anything by saying so.' } })
    expect(r!.pending!.clarification.question).toBe('Keep all 14 questions or cut to 5 questions?')
    expect(r!.proposal.intro).toMatch(/^You will hear from US subscribers\.\n\nYou asked for a 10-minute interview, but these 14 questions take about \d+ minutes .* or cut to the 5 questions that matter most for your goal so it fits 10 minutes\.$/s)
    expect(r!.proposal.intro).not.toContain('comes next')
    expect(r!.pending!.clarification.choices!.map((c) => c.label)).toEqual(['Keep all 14 questions', 'Cut to 5 questions'])
  })

  it('takes the latest length the researcher stated', () => {
    expect(statedMinutes('A 30-minute interview.\nActually, make the interview 10 minutes.')).toBe(10)
  })

  it('tells the assistant how many questions fit a stated length, and nothing when none was stated', () => {
    const note = lengthNote('I need a 10 minute interview about cancellations.')
    expect(note).toMatch(/10-minute interview: about 5 questions fit/)
    expect(note).toMatch(/Never cut or drop the researcher's own questions/)
    expect(lengthNote('Why do people cancel?')).toBe('')
  })
})

describe('a request to review the questions', () => {
  it('is read by rules, so the chat runs the review instead of answering in prose', () => {
    for (const t of ['Review my questions', 'can you check the questions?', 'Run a quality check', 'please look over my interview']) expect(isReviewRequest(t)).toBe(true)
    for (const t of ['Add a question about price', 'Check the welcome message spelling', 'Make question 3 shorter']) expect(isReviewRequest(t)).toBe(false)
  })
})

describe('improvedNote and composeReply', () => {
  it('says which questions Improve it changed, from what changed', async () => {
    const { improvedNote } = await import('../intake/improvePlan')
    expect(improvedNote([], [])).toBe('Your questions already work in an AI interview, so I kept their wording.')
    expect(improvedNote([2], [])).toBe('I improved question 2 so it works in an AI interview. You can change any of them back in the builder.')
    expect(improvedNote([2, 3], [4])).toContain('I improved questions 2 and 3 and added question 4 so they work')
    expect(improvedNote([1, 2, 3], [])).toContain('questions 1, 2 and 3')
  })
  it('puts the added line before the call to action, so the message ends with the next step', async () => {
    const { composeReply } = await import('../intake/improvePlan')
    const intro = 'I set the plan around cancellation.\n\nReview the plan on the right and click Build study when you’re happy with it.\n\nI split your goal into learning objectives.'
    expect(composeReply(intro, 'I improved question 2.').split('\n\n')).toEqual(['I set the plan around cancellation.', 'I split your goal into learning objectives.', 'I improved question 2.', 'Review the plan on the right and click Build study when you’re happy with it.'])
    expect(composeReply('Just a reply.')).toBe('Just a reply.')
  })
})

describe('the build-as-written-or-improve question comes last', () => {
  it('knows when a message brings material and whether it says how to treat it', async () => {
    const { bringsMaterial, statedMode } = await import('../intake/modeAsk')
    expect(bringsMaterial('Questions:\n1. Why did you cancel?\n2. What would bring you back?', null)).toBe(true)
    expect(bringsMaterial('I want to learn why people cancel', null)).toBe(false)
    expect(statedMode('Build these exactly as written')).toBe('as-written')
    expect(statedMode('Please improve these questions')).toBe('review')
    expect(statedMode('Here are my questions')).toBeNull()
    const { readModeReply } = await import('../intake/modeAsk')
    expect(readModeReply('Yes, make these improvements')).toBe('review')
  })
  it('drops the call to action from the reply while the plan waits for the choice', async () => {
    const { withoutCallToAction } = await import('../intake/modeAsk')
    expect(withoutCallToAction('I set the plan around cancellation. Review the plan on the right and click Build study when you’re happy with it.\n\nI split your goal into learning objectives.')).toBe('I set the plan around cancellation.\n\nI split your goal into learning objectives.')
  })
})

describe('improvementsPreview', () => {
  const change = (key: string, label: string, improved: string, reason: string, original = 'old') => ({ id: key, key, label, original, improved, reason, size: 'minor' as const })
  it('heads each question with what the changes do, as an instruction, and lists each change as a step that starts with a verb (Tamy, 2026-11-13)', async () => {
    const { previewItems, improvementsPreview } = await import('../intake/improvements')
    const { items } = previewItems([
      change('q:b:text', 'Question 2', 'On how many of the past 7 days did you use secondary protocols through the primary interface?', 'Sets a timeframe.'),
      change('q:b:options', 'Question 2: answer options', '7 days\n4–6 days\n1–3 days\n0 days', 'Makes response options distinct.', ''),
      change('split:c', 'Question 3', 'What interrupts your work?\nHow do you prefer to be notified?', 'Asks one thing at a time.'),
      change('q:e:options', 'Question 5: answer options', 'Yes\nNo\nNot sure', 'Removes an unclear reference and works for everyone.'),
    ])
    expect(items).toEqual([
      { title: 'Question 2: Set a timeframe and make response options distinct.', steps: ['Reword to “On how many of the past 7 days did you use secondary protocols through the primary interface?”.', 'Add answer options: 7 days / 4–6 days / 1–3 days / 0 days.'] },
      { title: 'Question 3: Ask one thing at a time.', steps: ['Split into “What interrupts your work?” and “How do you prefer to be notified?”.'] },
      { title: 'Question 5: Remove an unclear reference and work for everyone.', steps: ['Change answer options to: Yes / No / Not sure.'] },
    ])
    expect(improvementsPreview(null)).toBe('')
    expect(improvementsPreview([], 3)).toBe('I checked your 3 questions against what you told me and against how AI interviews work. They’re ready as they are.\n\nChoose Build it as written to go ahead, or Build with improvements to let me fill in anything missing.')
    expect(improvementsPreview([change('q:a:text', 'Question 1', 'What did you order?', 'Clarifies the question.')], 7)).toBe('I checked your 7 questions against what you told me and against how AI interviews work. I’d suggest changes to 1 of them.\n\nQuestion 1: Clarify the question.\n- Reword to “What did you order?”.\n\nChoose Build with improvements to make these changes, or Build it as written to keep your wording.')
    const { previewIntro } = await import('../intake/improvements')
    expect(previewIntro(3, 3)).toContain('I’d suggest changes to all of them.')
    expect(previewIntro(1, 1)).toContain('your question against')
    expect(previewIntro(1, 1)).toContain('changes to it.')
    const { asInstruction } = await import('../intake/improvements')
    expect(asInstruction('Removes praise and does not assume the app helped.')).toBe('remove praise and don’t assume the app helped')
  })
  it('lists five questions and counts the rest', async () => {
    const { previewItems } = await import('../intake/improvements')
    const r = previewItems([1, 2, 3, 4, 5, 6, 7].map((n) => change(`q:${n}:text`, `Question ${n}`, 'X?', 'Fixes it.')))
    expect(r.items).toHaveLength(5)
    expect(r.more).toBe(2)
    expect(r.items[0].title).toBe('Question 1: Fix it.')
  })
})

describe('a survey instruction is not a question', () => {
  it('leaves "Please answer the following questions." out of the questions', async () => {
    const { readMessage } = await import('../intake/system')
    const t = 'Survey Instrument\n\nPlease answer the following questions.\n\n1. How do you feel about things in general?\n2. Describe any interruptions to your workflow.'
    expect(readMessage(t).draft.questions.map((q) => q.text)).toEqual(['How do you feel about things in general?', 'Describe any interruptions to your workflow.'])
  })
})

describe('the plan is not mentioned before it shows', () => {
  it('tells the assistant the plan is hidden until the build question is answered (Tamy, 2026-11-13)', async () => {
    const { PLAN_HIDDEN } = await import('../ai/intakeAgent')
    const text = 'Why do people cancel in the first month?'
    const hidden: Parameters<typeof runIntakeAgent>[1] = []
    await runIntakeAgent({ text, previous: null, pending: null, mode: 'as-written', source: text, planShown: false }, hidden, scripted(say('Noted.')))
    expect(JSON.stringify(hidden)).toContain(PLAN_HIDDEN)
    const shown: Parameters<typeof runIntakeAgent>[1] = []
    await runIntakeAgent({ text, previous: null, pending: null, mode: 'as-written', source: text, planShown: true }, shown, scripted(say('Noted.')))
    expect(JSON.stringify(shown)).not.toContain(PLAN_HIDDEN)
  })
})

describe('no "Got it" after the objectives pick', () => {
  it('says how the picked topics shape the study, with a noun after every number (Tamy, 2026-11-17)', async () => {
    const { objectivesPicked } = await import('../intake/system')
    expect(objectivesPicked(4, 4)).toBe('These 4 topics will shape your questions, and the AI moderator will dig into each one in every interview.')
    expect(objectivesPicked(2, 4)).toBe('I’ll build your questions around these 2 topics and leave out the other 2 topics.')
    expect(objectivesPicked(2, 3)).toBe('I’ll build your questions around these 2 topics and leave out the other one.')
    expect(objectivesPicked(1, 2)).toBe('I’ll build your questions around this topic and leave out the other one.')
    expect(objectivesPicked(3, 2)).toBe('I’ll build your questions around these 3 topics, and the AI moderator will follow up on each one.')
    for (const n of [1, 2, 3, 4]) for (const m of [1, 2, 3, 4]) expect(objectivesPicked(n, m)).not.toMatch(/learning objective/i)
  })
})

describe('a stated goal and audience are kept word for word', () => {
  it('reads them under their labels, on their own line or after a colon', async () => {
    const { statedBrief } = await import('../intake/system')
    const brief = 'Meal Kit Study\n\nResearch goal\nUnderstand why new FreshBox customers cancel within the first 30 days, so the product team can decide what to change.\n\nAudience\nUS FreshBox customers aged 18+ who cancelled within 30 days.\nLearning objectives\n1. Identify the main reasons.'
    expect(statedBrief(brief)).toEqual({ goal: 'Understand why new FreshBox customers cancel within the first 30 days, so the product team can decide what to change.', audience: 'US FreshBox customers aged 18+ who cancelled within 30 days.' })
    expect(statedBrief('Goal: Learn why people churn.\nTarget audience: Former subscribers')).toEqual({ goal: 'Learn why people churn.', audience: 'Former subscribers' })
    expect(statedBrief('I want to learn why people cancel.')).toEqual({ goal: '', audience: '' })
  })
})

describe('the researcher can skip the questions in their own words (Tamy, 2026-11-16)', () => {
  it('reads the many ways of saying "stop asking, fill in the rest"', () => {
    for (const t of ['Skip the questions', 'just build it', 'Can you just build the study?', 'no more questions please', 'Stop asking me questions', 'infer everything', 'Fill in the rest yourself',
      'use your best guess', "I don't have time to answer", 'go ahead and build it', 'take me to the builder', "Let's move on", 'whatever you think is best', 'skip all of this', 'You can decide the rest yourself'])
      expect(skipsQuestions(t), t).toBe(true)
    for (const t of ['Why do customers move on to competitors?', 'I want to learn how people skip ads', 'Questions about the checkout', 'What do people assume about pricing?', 'We build furniture'])
      expect(skipsQuestions(t), t).toBe(false)
  })

  it('reads a skip of one question too', () => {
    for (const t of ['skip', 'Not sure', "I don't know", 'idk', 'you pick', 'up to you', 'no preference', 'hmm, either is fine', 'Pass', 'I’ll leave it to you']) expect(leavesItToTheAi(t), t).toBe(true)
    expect(leavesItToTheAi('Not sure why they cancel, that is what I want to learn')).toBe(false)
  })

  it('tells the assistant, drops a question it still asks, and does not offer the objectives', async () => {
    const text = 'Why do people cancel? Just build it, skip the questions.'
    const history: Parameters<typeof runIntakeAgent>[1] = []
    const r = await runIntakeAgent({ text, previous: null, pending: null, mode: 'review', source: text, skip: true }, history, scripted(call('update_plan', { ...PLAN, name: 'Cancellations', learning_stated: false }), call('ask_researcher', { question: 'Which market?' }), say('I assumed US subscribers.')))
    expect(JSON.stringify(history[0])).toContain(SKIP_ASKED)
    expect(r.pending).toBeNull()
    expect(r.proposal.objectives).toEqual(PLAN.objectives)
  })
})

describe('"What do you want to learn with this study?" only when they did not say (Zolin and Tamy, 2026-11-16)', () => {
  it('reads a stated aim in their own words', () => {
    for (const t of ['I want to understand why people cancel', 'We need to find out whether the tagline works', 'The goal is to measure satisfaction', 'Research goal: see where shoppers get stuck', 'Help me learn what drives churn', 'Objectives:\n- Understand onboarding'])
      expect(statesWhatToLearn(t), t).toBe(true)
    for (const t of ['Here are my questions', 'Q1. How often do you shop?', 'Cancellations survey for US subscribers']) expect(statesWhatToLearn(t), t).toBe(false)
  })

  it('is not asked when the assistant says the aim was stated, or the words say it', async () => {
    const said = 'Why do people cancel in the first month? US subscribers who cancelled within 30 days.'
    const byAi = await runIntakeAgent({ text: said, previous: null, pending: null, mode: 'review', source: said }, [], scripted(call('update_plan', { ...PLAN, name: 'Cancellations', learning_stated: true }), say('Drafted.')))
    expect(byAi.pending).toBeNull()
    expect(byAi.proposal.objectives).toEqual(PLAN.objectives)
    const stated = 'I want to understand why US subscribers cancel in their first month.'
    const byRule = await runIntakeAgent({ text: stated, previous: null, pending: null, mode: 'review', source: stated }, [], scripted(call('update_plan', { ...PLAN, name: 'Cancellations' }), say('Drafted.')))
    expect(byRule.pending).toBeNull()
  })

  it('is asked when the assistant worked out what to learn', async () => {
    const said = 'Cancellations, US subscribers.'
    const r = await runIntakeAgent({ text: said, previous: null, pending: null, mode: 'review', source: said }, [], scripted(call('update_plan', { ...PLAN, name: 'Cancellations', learning_stated: false }), say('Drafted.')))
    expect(r.pending?.kind).toBe('objectives')
  })
})

describe('a screen recording question makes the study desktop only (2026-11-16)', () => {
  it('switches mobile off while one is in the study, and back on when the last one goes', () => {
    const base = blankActivity('Study', 'unknown', 'Project')
    const withRec = withQuestionDevices({ ...base, options: { ...base.options, computer: true, mobile: true }, questions: [{ ...(base.questions[0] ?? ({ id: 'q1', text: 'Open the site and buy a mug', options: [] } as unknown as (typeof base.questions)[number])), kind: 'screen-recording' }] })
    expect(withRec.options).toMatchObject({ computer: true, mobile: false })
    expect(withRec.mobileOffForRecording).toBe(true)
    const without = withQuestionDevices({ ...withRec, questions: [] })
    expect(without.options.mobile).toBe(true)
    expect(without.mobileOffForRecording).toBeUndefined()
  })

  it('leaves mobile off when the researcher had switched it off themselves', () => {
    const base = blankActivity('Study', 'unknown', 'Project')
    const desktop = { ...base, options: { ...base.options, computer: true, mobile: false }, questions: [] }
    expect(withQuestionDevices(desktop)).toBe(desktop)
  })
})

describe('two reply fixes (Tamy, 2026-11-16)', () => {
  it('drops the line about what comes next once the plan shows', () => {
    expect(withoutNextStep("You'll hear from US subscribers.\n\nA draft to review comes next; you can change anything by saying so.\n\nReview the plan on the right and click Build study when you're happy with it.")).toBe("You'll hear from US subscribers.")
    expect(withoutNextStep('The study centres on onboarding.')).toBe('The study centres on onboarding.')
  })

  it('tells the assistant to fix the objectives after a cut, and only after the cut was chosen', () => {
    const asked = 'Keep all 12 questions or cut to 5 questions?'
    const note = cutNote(asked, 'Cut to 5 questions: About 10 minutes')
    expect(note).toMatch(/cut the questions to 5/)
    expect(note).toMatch(/approved true/)
    expect(note).toMatch(/learning objectives again with update_plan so each one is covered/)
    expect(cutNote(asked, 'Keep all 12 questions')).toBe('')
    expect(cutNote('Which area matters most?', 'Cut to 5 questions')).toBe('')
  })
})

describe('the review checks the questions against what the researcher said (Tamy, 2026-11-17)', () => {
  it('lists topics no question covers first, then one item per question in order: the changes, and a question outside the topics with the reason to remove it', async () => {
    const { improvementsPreview } = await import('../intake/improvements')
    const change = { id: 'q:b:text', key: 'q:b:text', label: 'Question 2', original: 'old', improved: 'What did you order?', reason: 'Clarifies the question.', size: 'minor' as const }
    const text = improvementsPreview([change], 4, {
      missing: [{ topic: 'Identify what would bring them back.', question: 'What, if anything, would make you subscribe again?' }],
      offTopic: [{ number: 3, text: 'How do you feel about our new logo?', note: 'It asks about the logo, which none of the learning objectives cover.' }],
    })
    expect(text).toBe([
      'I checked your 4 questions against what you told me and against how AI interviews work. I’d suggest changes to 2 of them.',
      'How they fit what you told me\n- None of your questions covers “Identify what would bring them back” yet. I’d add “What, if anything, would make you subscribe again?”',
      'Question 2: Clarify the question.\n- Reword to “What did you order?”.',
      'Question 3: Keep to the topics in your plan.\n- Remove it. It asks about the logo, which none of the topics cover.',
      'Choose Build with improvements to make these changes, or Build it as written to keep your wording.',
    ].join('\n\n'))
    expect(text).not.toMatch(/objective/i)
  })
  it('keeps a question outside the topics when removing it would take the interview under 10 minutes, and says so', async () => {
    const { improvementsPreview } = await import('../intake/improvements')
    const text = improvementsPreview([], 3, { missing: [], offTopic: [{ number: 2, text: 'Q', keep: true }] })
    expect(text).toContain('Question 2: Keep to the topics in your plan.\n- It asks about something none of your topics cover.\n- I’d keep it so the interview runs at least 10 minutes. Ask me to remove it if you don’t need it.')
  })
  it('reads only a short reply as the choice, so the researcher can keep chatting', async () => {
    const { readModeReply } = await import('../intake/modeAsk')
    expect(readModeReply('Build with improvements')).toBe('review')
    expect(readModeReply('Improve it')).toBe('review')
    expect(readModeReply('build it as written')).toBe('as-written')
    expect(readModeReply('Can you reword question 3?')).toBeNull()
    expect(readModeReply('Please fix question 2 so it has a timeframe')).toBeNull()
  })
})

describe('one item per question in the review (Tamy, 2026-11-17)', () => {
  it('puts a kept question’s changes and the reason it is kept under one heading', async () => {
    const { reviewItems } = await import('../intake/improvements')
    const change = { id: 'q:e:text', key: 'q:e:text', label: 'Question 5', original: 'What is your favourite restaurant?', improved: 'What is your favorite restaurant?', reason: 'Uses American spelling.', size: 'minor' as const }
    const { items } = reviewItems([change], { missing: [], offTopic: [{ number: 5, text: 'What is your favourite restaurant?', note: 'None of the topics is about restaurants.', keep: true }] })
    expect(items).toHaveLength(1)
    expect(items[0].title).toBe('Question 5: Use American spelling.')
    expect(items[0].steps).toEqual(['Reword to “What is your favorite restaurant?”.', 'None of the topics is about restaurants.', 'I’d keep it so the interview runs at least 10 minutes. Ask me to remove it if you don’t need it.'])
  })
})
