import { describe, expect, it, vi, beforeAll, afterAll } from 'vitest'
import type { Content } from '@google/genai'
import { buildActivity, toQuestions, type Proposal } from '../ai/intake'
import { MAX_ROUNDS, runIntakeAgent, type AgentReply, type AskAgent } from '../ai/intakeAgent'
import { MAX_AGENT_ASKS, planGaps, runAgentTool, turnWrites, type AgentState } from '../intake/agent'
import { advanceIntake, type IntakeAi } from '../intake/flow'
import { hasOwnQuestions, readyToChooseMode } from '../intake/modeAsk'
import { studiesNote } from '../intake/projectStudies'
import { isQuestionList } from '../intake/questionList'
import { emptyDraft, withListedScales, goalWithoutAsides, languageFrom, parseQuestions, splitInlineList } from '../intake/system'
import { enableAllFeatures, restoreFeatures } from '../features'

// These tests cover the parts switched off in the prototype (2026-11-13): they run with them on, so the behaviour is kept for when they come back.
beforeAll(enableAllFeatures)
afterAll(restoreFeatures)

const start = (): AgentState => ({ draft: emptyDraft(), ask: null, asked: 0 })
const call = (name: string, args: Record<string, unknown>): AgentReply => ({ content: { role: 'model', parts: [{ functionCall: { name, args } }] }, functionCalls: [{ name, args }] })
const say = (text: string): AgentReply => ({ content: { role: 'model', parts: [{ text }] }, text })
/** A model that answers with these replies in order. */
const scripted = (...replies: AgentReply[]): AskAgent => {
  const queue = [...replies]
  return vi.fn(async () => queue.shift() ?? say('Done.'))
}

const PLAN = { goal: 'Learn why subscribers cancel in their first month, to decide whether to redesign onboarding.', audience: 'US subscribers who cancelled within 30 days', objectives: ['Understand why they cancel.', 'Identify what onboarding misses.'] }

describe('the tools of the intake agent', () => {
  it('fill the plan and say what is still missing', () => {
    let s = start()
    expect(planGaps(s.draft)).toEqual(['the research goal', 'the audience profile', 'at least 2 learning objectives'])
    s = runAgentTool(s, 'update_plan', { goal: PLAN.goal }).state
    const r = runAgentTool(s, 'update_plan', { audience: PLAN.audience, objectives: PLAN.objectives })
    expect(r.result).toEqual({ ok: true, missing: [] })
  })

  it('refuse what the rules do not allow, and change nothing', () => {
    const s = start()
    expect(runAgentTool(s, 'update_plan', { objectives: ['Only one.'] }).result.ok).toBe(false)
    expect(runAgentTool(s, 'add_questions', { questions: [{ text: 'Rank these', kind: 'ranking' }], written_by: 'researcher' }).result.error).toMatch(/not a question type of an AI interview/)
    const many = Array.from({ length: 41 }, (_, i) => ({ text: `Q${i}?`, kind: 'select-one', options: ['A', 'B'] }))
    const over = runAgentTool(s, 'add_questions', { questions: many, written_by: 'assistant' })
    expect(over.result.error).toMatch(/at most 40 questions/)
    expect(over.state).toBe(s)
  })

  // Zolin's log review, 2026-11-19: the calls the rules refused and the model redid.
  it('take an empty objectives list as no change, read scale points only on a rating, and count open-ended questions after the change', () => {
    const s = start()
    expect(runAgentTool(s, 'update_plan', { brought_content: true, objectives: [] }).result.ok).toBe(true)
    const choice = runAgentTool(s, 'add_questions', { questions: [{ text: 'Which do you use?', kind: 'select-one', options: ['App', 'Web'], scale_points: 0 }, { text: 'Why?', kind: 'open-end', scale_points: 0 }], written_by: 'researcher' })
    expect(choice.result.ok).toBe(true)
    expect(choice.state.draft.questions.every((q) => !q.scale)).toBe(true)
    const many = runAgentTool(s, 'add_questions', { questions: Array.from({ length: 16 }, (_, i) => ({ text: `Q${i}?`, kind: 'open-end' })), written_by: 'researcher' }).state
    const closed = runAgentTool(many, 'update_question', { number: 1, kind: 'select-one', options: ['Yes', 'No'] })
    expect(closed.result.ok).toBe(true)
    expect(closed.result).not.toHaveProperty('note')
  })

  it('ask the researcher after the plan is written, whatever was asked before', () => {
    const s = { ...start(), asked: MAX_AGENT_ASKS }
    const written = runAgentTool(s, 'update_plan', { goal: 'Learn why people cancel, to decide what to fix.', audience: 'US subscribers who cancelled', objectives: ['Find out why they cancel.', 'Learn what would keep them.'] }).state
    expect(runAgentTool(written, 'ask_researcher', { question: 'Should I draft questions?' }).result.ok).toBe(true)
    expect(runAgentTool(s, 'ask_researcher', { question: 'Who is it for?' }).result.ok).toBe(false)
  })

  it('say a choice question needs options and a rating a scale, and tag the questions the assistant wrote', () => {
    let s = runAgentTool(start(), 'add_questions', { questions: [{ text: 'How satisfied are you?', kind: 'rating' }, { text: 'Which did you use?', kind: 'select-one' }], written_by: 'assistant' }).state
    expect(planGaps(s.draft)).toContain('question 1 needs a rating scale')
    expect(planGaps(s.draft)).toContain('question 2 needs at least two answer options')
    expect(s.draft.questions.every((q) => q.byAssistant)).toBe(true)
    s = runAgentTool(s, 'update_question', { number: 1, scale_points: 5, scale_low: 'Very dissatisfied', scale_high: 'Very satisfied' }).state
    s = runAgentTool(s, 'update_question', { number: 2, options: ['App', 'Website'] }).state
    expect(planGaps(s.draft).filter((g) => g.startsWith('question'))).toEqual([])
    s = runAgentTool(s, 'remove_questions', { numbers: [1] }).state
    expect(s.draft.questions.map((q) => q.text)).toEqual(['Which did you use?'])
  })

  it('ask at most five questions before the plan is written (three about the brief, two about what the study needs)', () => {
    let s = start()
    for (let i = 0; i < MAX_AGENT_ASKS; i++) s = runAgentTool({ ...s, ask: null }, 'ask_researcher', { question: `Q${i}?`, choices: [{ label: 'A' }, { label: 'B' }] }).state
    expect(s.asked).toBe(5)
    expect(s.ask?.choices).toHaveLength(2)
    const sixth = runAgentTool({ ...s, ask: null }, 'ask_researcher', { question: 'One more?' })
    expect(sixth.result.error).toMatch(/write the plan now/)
  })
})

describe('questions the researcher wants built as written', () => {
  const locked = (): AgentState => ({ ...runAgentTool({ draft: emptyDraft(), ask: null, asked: 0, locked: true }, 'add_questions', { questions: [{ text: 'How satisfied are you with delivery?', kind: 'rating' }, { text: 'Which plan do you use?', kind: 'select-one' }, { text: 'What would you change?', kind: 'open-end' }], written_by: 'researcher' }).state })

  it('take details (scale, options, single or multiple choice) and nothing else', () => {
    let s = locked()
    s = runAgentTool(s, 'update_question', { number: 1, scale_points: 5, scale_low: 'Very dissatisfied', scale_high: 'Very satisfied' }).state
    expect(s.draft.questions[0].scale?.max).toBe(5)
    s = runAgentTool(s, 'update_question', { number: 2, options: ['Basic', 'Plus'] }).state
    s = runAgentTool(s, 'update_question', { number: 2, kind: 'select-multiple' }).state
    expect(s.draft.questions[1]).toMatchObject({ kind: 'select-multiple', options: ['Basic', 'Plus'], text: 'Which plan do you use?' })
  })

  it('refuse a new wording, another type or a removal, change nothing, and say how to ask for approval', () => {
    const s = locked()
    for (const [name, args] of [['update_question', { number: 3, text: 'What, if anything, would you change?' }], ['update_question', { number: 3, kind: 'rating' }], ['remove_questions', { numbers: [3] }]] as const) {
      const r = runAgentTool(s, name, args)
      expect(r.result.ok, name).toBe(false)
      expect(String(r.result.error)).toMatch(/approved true/)
      expect(r.state).toBe(s)
    }
  })

  it('are changed or removed once the researcher asked (approved), and the questions the assistant wrote are free', () => {
    let s = locked()
    s = runAgentTool(s, 'update_question', { number: 3, text: 'What, if anything, would you change?', approved: true }).state
    expect(s.draft.questions[2].text).toBe('What, if anything, would you change?')
    s = runAgentTool(s, 'add_questions', { questions: [{ text: 'Tell me about your last order.', kind: 'open-end' }], written_by: 'assistant' }).state
    s = runAgentTool(s, 'update_question', { number: 4, text: 'Tell me about your most recent order.' }).state
    expect(s.draft.questions[3].text).toBe('Tell me about your most recent order.')
    s = runAgentTool(s, 'remove_questions', { numbers: [4] }).state
    expect(s.draft.questions).toHaveLength(3)
    expect(runAgentTool(s, 'remove_questions', { numbers: [3], approved: true }).state.draft.questions).toHaveLength(2)
  })

  it('are not locked when the researcher chose Improve it', () => {
    const s: AgentState = { ...locked(), locked: false }
    expect(runAgentTool(s, 'update_question', { number: 3, text: 'What, if anything, would you change?' }).result.ok).toBe(true)
  })
})

describe('which turns write plan content', () => {
  const ready = runAgentTool(runAgentTool(start(), 'update_plan', PLAN).state, 'add_questions', { questions: [{ text: 'How satisfied are you with delivery?', kind: 'rating' }], written_by: 'researcher' }).state.draft
  it('do while the goal or the objectives are missing, when improving, or when questions are asked for', () => {
    expect(turnWrites('Why do people cancel?', emptyDraft(), 'as-written')).toBe(true)
    expect(turnWrites('Fix the wording', ready, 'review')).toBe(true)
    expect(turnWrites('Can you draft 3 questions for this?', ready, 'as-written')).toBe(true)
    expect(turnWrites('suggest a few questions about delivery', ready, 'as-written')).toBe(true)
  })
  it('do not when the plan is complete and the researcher answers, sets a detail or edits a little', () => {
    expect(turnWrites('5 points, 1 = Poor, 5 = Great', ready, 'as-written')).toBe(false)
    expect(turnWrites('Make the audience US adults only', ready, 'as-written')).toBe(false)
    expect(turnWrites('What is a learning objective?', ready, 'as-written')).toBe(false)
  })
  it('is what the assistant call is told, once for every round of the turn', async () => {
    const asks: (boolean | undefined)[] = []
    const ask: AskAgent = vi.fn(async (_c, _m, writes) => {
      asks.push(writes)
      return asks.length === 1 ? call('update_plan', { name: 'x' }) : say('Done.')
    })
    await runIntakeAgent({ text: 'Why do people cancel?', previous: null, pending: null, mode: 'as-written', source: 'Why do people cancel?' }, [], ask)
    expect(asks).toEqual([true, true])
  })
})

describe('a platform question in the New study chat', () => {
  it('is looked up with check_platform, and the plan is left as it was', async () => {
    const check = vi.fn(async () => ({ status: 'not_supported' as const, answer: 'There is no skip logic.' }))
    const history: Content[] = []
    const ask = scripted(call('check_platform', { question: 'Is there skip logic?' }), say('There is no skip logic, so every participant gets every question.'))
    const { proposal } = await runIntakeAgent({ text: 'Can I skip questions for some people?', previous: null, pending: null, mode: 'as-written', source: 'x' }, history, ask, check)
    expect(check).toHaveBeenCalledWith('Is there skip logic?')
    expect(JSON.stringify(history)).toContain('There is no skip logic.')
    expect(proposal.intro).toBe('There is no skip logic, so every participant gets every question.')
    expect(proposal.goal).toBe('')
  })
})

describe('the rounds of a turn', () => {
  it('stop at the cap, keeping what was done and saying so in the reply', async () => {
    expect(MAX_ROUNDS).toBe(3)
    const ask: AskAgent = vi.fn(async () => call('update_plan', { name: 'A study' }))
    const { proposal } = await runIntakeAgent({ text: 'Help me', previous: null, pending: null, mode: 'as-written', source: 'Help me' }, [], ask)
    expect(ask).toHaveBeenCalledTimes(3)
    expect(proposal.name).toBe('A study')
    expect(proposal.incomplete).toBe(true)
    expect(proposal.intro).toBe('I updated the study plan.')
  })
})

describe('a reply written beside the tool calls (Zolin\'s log review, 2026-11-19)', () => {
  const both = (name: string, args: Record<string, unknown>, text: string): AgentReply => ({ content: { role: 'model', parts: [{ text }, { functionCall: { name, args } }] }, text, functionCalls: [{ name, args }] })
  it('ends the turn: no second call only to write the reply', async () => {
    const ask: AskAgent = vi.fn(async () => both('update_plan', { ...PLAN, name: 'First-month cancellations' }, 'I drafted the plan.'))
    const { proposal } = await runIntakeAgent({ text: 'Why do people cancel?', previous: null, pending: null, mode: 'as-written', source: 'Why do people cancel?' }, [], ask)
    expect(ask).toHaveBeenCalledTimes(1)
    expect(proposal.intro).toContain('I drafted the plan.')
    expect(proposal.name).toBe('First-month cancellations')
  })
  it('reads the reply from the call\'s reply argument, in one call', async () => {
    const ask: AskAgent = vi.fn(async () => call('update_plan', { ...PLAN, name: 'First-month cancellations', reply: 'I drafted the plan from your brief.' }))
    const { proposal } = await runIntakeAgent({ text: 'Why do people cancel?', previous: null, pending: null, mode: 'as-written', source: 'Why do people cancel?' }, [], ask)
    expect(ask).toHaveBeenCalledTimes(1)
    expect(proposal.intro).toContain('I drafted the plan from your brief.')
  })
  it('shows the reply given with ask_researcher before its question', async () => {
    const ask = scripted(call('ask_researcher', { question: 'Which part of coffee matters most?', reply: 'So the study is about coffee.', choices: [{ label: 'Buying' }, { label: 'Brewing' }] }))
    const { proposal, pending } = await runIntakeAgent({ text: 'Coffee research', previous: null, pending: null, mode: 'as-written', source: 'Coffee research' }, [], ask)
    expect(proposal.intro).toContain('So the study is about coffee.')
    expect(pending?.clarification.question).toBe('Which part of coffee matters most?')
  })
  it('goes on when the goal, audience or objectives are missing and nothing was asked', async () => {
    const ask = scripted(call('update_plan', { name: 'Coffee', reply: 'A couple of quick questions, then I will build it.' }), call('ask_researcher', { question: 'Which part matters most?', choices: [{ label: 'Buying' }, { label: 'Brewing' }] }))
    const { pending } = await runIntakeAgent({ text: 'Coffee research', previous: null, pending: null, mode: 'as-written', source: 'Coffee research' }, [], ask)
    expect(ask).toHaveBeenCalledTimes(2)
    expect(pending?.clarification.question).toBe('Which part matters most?')
  })
  it('calls again when a call was refused', async () => {
    const ask = scripted(both('update_plan', { objectives: ['Only one.'] }, 'Done.'), say('Fixed it.'))
    await runIntakeAgent({ text: 'Help me', previous: null, pending: null, mode: 'as-written', source: 'Help me' }, [], ask)
    expect(ask).toHaveBeenCalledTimes(2)
  })
})

describe('the last question before the plan (Jilleun, design review 2026-11-20; in the chat text since 2026-11-27)', () => {
  it('is not an ask with a button: once nothing is missing the assistant asks nothing', async () => {
    const said = 'Why do people cancel in the first month? US subscribers who cancelled within 30 days.'
    const first = await runIntakeAgent({ text: said, previous: null, pending: null, mode: 'as-written', source: said }, [], scripted(call('update_plan', { ...PLAN, name: 'Cancellations', learning_stated: true, reply: 'Drafted.' })))
    expect(first.pending).toBeNull()
  })
  it('is a line of the plan-ready message, answered by typing or by Build study', async () => {
    const { planReadyText, PLAN_READY_QUESTION } = await import('../intake/modeAsk')
    expect(planReadyText(3)).toContain(PLAN_READY_QUESTION)
    expect(planReadyText(3)).toMatch(/click Build study/)
  })
})

describe('a turn of the intake agent', () => {
  it('runs the tools, keeps the history and returns the plan with the AI-written parts tagged', async () => {
    const history: Content[] = []
    const ask = scripted(call('update_plan', { ...PLAN, name: 'First-month cancellations' }), say('I drafted the plan. The research method comes next.'))
    const { proposal, pending } = await runIntakeAgent({ text: 'Why do people cancel in the first month? US subscribers who cancelled within 30 days.', previous: null, pending: null, mode: 'as-written', source: 'Why do people cancel in the first month? US subscribers who cancelled within 30 days.' }, history, ask)
    expect(proposal.name).toBe('First-month cancellations')
    expect(proposal.intro).toBe('I drafted the plan.')
    // The goal is inferred first; the objectives the assistant wrote are not put in the plan: they are offered as checkboxes (one or more) and the method waits.
    expect(pending?.kind).toBe('objectives')
    expect(pending?.clarification).toMatchObject({ multiple: true, choices: PLAN.objectives.map((label) => ({ label })) })
    expect(proposal.objectives).toBeUndefined()
    expect(proposal.suggested?.objectives).toEqual(PLAN.objectives)
    expect(proposal.incomplete).toBe(true)
    // The audience is the researcher's own words; the goal was written by the assistant.
    expect(proposal.inferredFields).toEqual(['goal'])
    expect(proposal.inferredAudience).toBeUndefined()
    expect(history.map((c) => c.role)).toEqual(['user', 'model', 'user', 'model'])
  })

  // Tamy, 2026-12-08 (Lev's guide): answering "Keep all 36 questions" asked the same length question again after every turn.
  it('keeps the length question asked once, so answering it does not bring it back', async () => {
    const text = 'Why do people cancel in the first month? US subscribers who cancelled within 30 days.'
    const first = await runIntakeAgent({ text, previous: null, pending: null, mode: 'as-written', source: text }, [], scripted(call('update_plan', { ...PLAN }), say('Drafted.')))
    const previous: Proposal = { ...first.proposal, lengthAsked: true }
    const next = await runIntakeAgent({ text: 'Keep all 12 questions: About 25 minutes', previous, pending: null, mode: 'as-written', source: text }, [], scripted(say('Keeping them all.')))
    expect(next.proposal.lengthAsked).toBe(true)
  })

  // Lev's guide (2026-12-08): the numbered topics before Q1 are the learning objectives, and each question keeps its "Objective:" note as its guidance.
  it('reads a discussion guide with numbered headings: its topics as the objectives, its notes as each question’s guidance', async () => {
    const guide = 'Research goal\nWe want to understand how chip buyers feel about a lower-fat version of their favourite chips.\n1. Current attitudes: what snacks they eat today and how they feel about chips.\n2. The lower-fat idea: how they would feel about chips with 40% less fat.\nDiscussion guide\nQ1. Your snacks\nTell me which snacks you usually eat these days.\nObjective: Understand which snacks are part of their day-to-day.\nQ2. How you feel\nHow do you feel when you eat chips?\nObjective: Understand the emotion around chips.'
    const { proposal } = await runIntakeAgent({ text: '', previous: null, pending: null, mode: 'as-written', source: guide, attached: 'guide.docx', files: [{ name: 'guide.docx', type: 'DOCX', text: guide }] as never }, [], scripted(say('Read it.')))
    expect(proposal.questions.map((q) => q.text)).toEqual(['Tell me which snacks you usually eat these days.', 'How do you feel when you eat chips?'])
    expect(proposal.questions.map((q) => q.context)).toEqual(['Understand which snacks are part of their day-to-day.', 'Understand the emotion around chips.'])
    expect(proposal.objectives).toHaveLength(2)
  })

  it('Improve it asks for the objectives too: the ones the assistant wrote are offered, not put in the plan', async () => {
    const text = 'Why do people cancel in the first month? US subscribers who cancelled within 30 days.'
    const r = await runIntakeAgent({ text, previous: null, pending: null, mode: 'review', source: text }, [], scripted(call('update_plan', { ...PLAN, name: 'First-month cancellations' }), say('Drafted.')))
    expect(r.pending?.kind).toBe('objectives')
    expect(r.proposal.objectives).toBeUndefined()
    expect(r.proposal.suggested?.objectives).toEqual(PLAN.objectives)
  })

  it('Keep as is: objectives written in a turn that also asks something are held, and offered once nothing else is asked', async () => {
    const two: AgentReply = { content: { role: 'model', parts: [] }, functionCalls: [{ name: 'update_plan', args: { ...PLAN, name: 'First-month cancellations' } }, { name: 'ask_researcher', args: { question: 'Which part matters most?', choices: [{ label: 'Price' }, { label: 'Onboarding' }] } }] }
    const text = 'Why do people cancel in the first month? US subscribers who cancelled within 30 days.'
    const first = await runIntakeAgent({ text, previous: null, pending: null, mode: 'as-written', source: text }, [], scripted(two))
    expect(first.pending?.kind).toBe('clarify')
    expect(first.proposal.objectives).toBeUndefined()
    expect(first.proposal.suggested?.objectives).toEqual(PLAN.objectives)
    const second = await runIntakeAgent({ text: 'Onboarding', previous: first.proposal, pending: first.pending, mode: 'as-written', source: `${text}\nOnboarding` }, [], scripted(say('Thanks, that helps.')))
    expect(second.pending?.kind).toBe('objectives')
    expect(second.pending?.clarification).toMatchObject({ multiple: true, choices: PLAN.objectives.map((label) => ({ label })) })
    expect(second.proposal.objectives).toBeUndefined()
  })

  it('ends the turn on a question for the researcher, and the plan is not ready', async () => {
    const ask = scripted(call('ask_researcher', { question: 'Which part matters most?', choices: [{ label: 'Price' }, { label: 'Delivery' }] }))
    const { proposal, pending } = await runIntakeAgent({ text: 'pricing', previous: null, pending: null, mode: 'as-written', source: 'pricing' }, [], ask)
    expect(pending?.kind).toBe('clarify')
    expect(proposal.clarifications[0].question).toBe('Which part matters most?')
    expect(proposal.incomplete).toBe(true)
    expect(proposal.agentAsked).toBe(1)
    expect(readyToChooseMode(proposal, null, false, 'idle')).toBe(false)
    expect(readyToChooseMode({ ...proposal, clarifications: [] }, null, false, 'idle')).toBe(false)
  })

  it('reads the questions of a message that came with "build it as written" by rules, word for word', async () => {
    const text = '1. What made you sign up?\n2. Why did you cancel?'
    const ask = scripted(say('Thanks.'))
    const { proposal } = await runIntakeAgent({ text, previous: null, pending: null, mode: 'as-written', source: text, seed: true }, [], ask)
    expect(proposal.questions.map((q) => q.text)).toEqual(['What made you sign up?', 'Why did you cancel?'])
    const sent = JSON.stringify(vi.mocked(ask).mock.calls[0][0][0])
    expect(sent).toContain('2 questions in this message were read into the plan exactly as written')
  })

  it('reads the questions pasted in a first message even when the model makes no tool call (live test, 2026-11-10)', async () => {
    const text = 'I want to understand why meal kit subscribers cancel. Here are my questions: 1) What made you cancel and what would bring you back? 2) Where did you shop for groceries last week? Who did you go with?'
    const ask = scripted(say(''))
    const { proposal } = await runIntakeAgent({ text, previous: null, pending: null, mode: 'as-written', source: text }, [], ask)
    expect(proposal.questions.map((q) => q.text)).toEqual(['What made you cancel and what would bring you back?', 'Where did you shop for groceries last week? Who did you go with?'])
  })

  it('reads a numbered list typed on one line, with its options, and leaves "a scale of 1 to 10" alone', () => {
    expect(splitInlineList('Here are my questions: 1) Which kit? (single select: A, B, Other, please specify) 2) On a scale of 1 to 10, how satisfied were you?')).toEqual([
      'Here are my questions:',
      '1) Which kit? (single select: A, B, Other, please specify)',
      '2) On a scale of 1 to 10, how satisfied were you?',
    ])
    expect(splitInlineList('On a scale of 1 to 10, how satisfied were you?')).toEqual(['On a scale of 1 to 10, how satisfied were you?'])
    expect(goalWithoutAsides('I want to understand why meal kit subscribers cancel, for adults in the US. Here are my questions:')).toBe('I want to understand why meal kit subscribers cancel, for adults in the US.')
    expect(goalWithoutAsides('Learn why people cancel. My questions are:')).toBe('Learn why people cancel.')
    const qs = parseQuestions('1) Which kit did you cancel? (single select: HelloFresh, Home Chef, Other, please specify) 2) Which of these did you use? (multi select: Recipe app, Add-ons)')
    expect(qs.map((q) => [q.kind, q.text, q.options])).toEqual([
      ['select-one', 'Which kit did you cancel?', ['HelloFresh', 'Home Chef', 'Other (please specify)']],
      ['select-multiple', 'Which of these did you use?', ['Recipe app', 'Add-ons']],
    ])
  })

  it('sends the attached files with every call, before the first message, without keeping them in the history', async () => {
    const history: Content[] = []
    const seen: Content[][] = []
    const ask: AskAgent = vi.fn(async (contents) => {
      seen.push(contents)
      return say('Both documents cover checkout but not delivery.')
    })
    const files = [{ name: 'guide.docx', type: 'DOCX', text: 'Q1. How did you find checkout?' }, { name: 'brief.pdf', type: 'PDF', text: 'Brief: checkout drop-off.' }]
    await runIntakeAgent({ text: 'Analyze these', previous: null, pending: null, mode: 'as-written', source: 'Analyze these', files }, history, ask)
    await runIntakeAgent({ text: 'What is missing?', previous: null, pending: null, mode: 'as-written', source: 'What is missing?', files }, history, ask)
    for (const contents of seen) {
      expect(contents[0].parts?.[0]?.text).toBe('Attached file "guide.docx":\nQ1. How did you find checkout?\n\nAttached file "brief.pdf":\nBrief: checkout drop-off.\n\n')
      expect(JSON.stringify(contents).split('Attached file').length - 1).toBe(2)
    }
    expect(JSON.stringify(history)).not.toContain('Attached file')
  })

  it('throws with the history as it was when no model answers, so the rules flow takes the turn', async () => {
    const history: Content[] = [{ role: 'user', parts: [{ text: 'earlier' }] }, { role: 'model', parts: [{ text: 'ok' }] }]
    await expect(runIntakeAgent({ text: 'hi', previous: null, pending: null, mode: 'as-written', source: 'hi' }, history, vi.fn(async () => { throw new Error('busy') }))).rejects.toThrow('busy')
    expect(history).toHaveLength(2)
  })

  it('tags the text of a question the assistant wrote in the built study', () => {
    const proposal = { ...PLAN, name: 'x', intro: '', outro: '', clarifications: [], settings: {}, questions: [{ text: 'What made you cancel?', kind: 'open-end' as const, byAssistant: true }, { text: 'Anything else?', kind: 'open-end' as const }] } as Proposal
    const built = buildActivity(proposal, 'ai-interview', 'Project', undefined, 'as-written')
    expect(built.questions[0].inferred).toEqual(['text'])
    expect(built.questions[1].inferred).toBeUndefined()
  })
})

describe('the flow with the agent', () => {
  const rulesAi = (agent: IntakeAi['agent']): IntakeAi => ({
    fromDocument: vi.fn(async () => {
      throw new Error('no model')
    }),
    options: vi.fn(async () => {
      throw new Error('no model')
    }),
    full: vi.fn(async () => {
      throw new Error('no model')
    }),
    agent,
  })

  it('gives a typed turn to the agent', async () => {
    const agent = vi.fn<NonNullable<IntakeAi['agent']>>(async () => ({ proposal: { ...emptyDraft(), name: 'n', intro: 'Hi', outro: '', clarifications: [], agentAsked: 0, incomplete: true }, pending: null }))
    const r = await advanceIntake({ text: 'Help me think about onboarding', file: null, previous: null, pending: null, mode: 'as-written' }, rulesAi(agent))
    expect(agent).toHaveBeenCalledOnce()
    expect(r.usedAi).toEqual(['agent'])
    expect(r.proposal.intro).toBe('Hi')
  })

  it('Keep as is: the objectives the assistant offered are picked by the rules, one or more, and the assistant is not asked again', async () => {
    const first = scripted(call('update_plan', { ...PLAN, name: 'First-month cancellations' }), say('I drafted the plan.'))
    const text = 'Why do people cancel in the first month? US subscribers who cancelled within 30 days.'
    const held = await runIntakeAgent({ text, previous: null, pending: null, mode: 'as-written', source: text }, [], first)
    const agent = vi.fn<NonNullable<IntakeAi['agent']>>(async () => {
      throw new Error('not called')
    })
    const picked = `${PLAN.objectives[0]}\n${PLAN.objectives[1]}`
    const r = await advanceIntake({ text: picked, file: null, previous: held.proposal, pending: held.pending, mode: 'as-written', context: `${text}\n${picked}` }, rulesAi(agent))
    expect(agent).not.toHaveBeenCalled()
    expect(r.proposal.objectives).toHaveLength(2)
    expect(r.pending).toBeNull()
  })

  describe('Keep as is: a message typed instead of Use the selected', () => {
    const text = 'Why do people cancel in the first month? US subscribers who cancelled within 30 days.'
    const offer = async () => {
      const held = await runIntakeAgent({ text, previous: null, pending: null, mode: 'as-written', source: text }, [], scripted(call('update_plan', { ...PLAN, name: 'First-month cancellations' }), say('I drafted the plan.')))
      expect(held.pending?.kind).toBe('objectives')
      return held
    }
    const ask = "Let's draft the questions, keep the interview under 20 minutes."

    it('takes the ticked objectives as the pick and gives the message to the assistant, which is told so', async () => {
      const held = await offer()
      const history: Content[] = []
      const draft = scripted(call('add_questions', { questions: [{ text: 'Tell me about the week you decided to cancel.', kind: 'open-end' }], written_by: 'assistant' }), say('I drafted a question.'))
      const agent = vi.fn<NonNullable<IntakeAi['agent']>>((turn) => runIntakeAgent(turn, history, draft))
      const r = await advanceIntake({ text: ask, file: null, previous: held.proposal, pending: held.pending, mode: 'as-written', context: `${text}\n${ask}` }, rulesAi(agent))
      expect(agent).toHaveBeenCalledOnce()
      expect(agent.mock.calls[0][0]).toMatchObject({ objectivesTaken: true, pending: null })
      expect(JSON.stringify(history)).toContain('instead of sending the ones they ticked')
      expect(r.proposal.objectives).toEqual(PLAN.objectives)
      expect(r.proposal.objectivesPicked).toBe(true)
      expect(r.proposal.questions).toHaveLength(1)
      // Nothing else is missing: no question (the last one is a line of the plan-ready message since 2026-11-27).
      expect(r.pending).toBeNull()
    })
    it('keeps only the ones still ticked', async () => {
      const held = await offer()
      const agent = vi.fn<NonNullable<IntakeAi['agent']>>((turn) => runIntakeAgent(turn, [], scripted(say('Noted.'))))
      const r = await advanceIntake({ text: 'Sounds good, go on', file: null, previous: held.proposal, pending: held.pending, mode: 'as-written', context: text, ticked: [PLAN.objectives[1]] }, rulesAi(agent))
      expect(r.proposal.objectives).toEqual([PLAN.objectives[1]])
    })
    it('a message that turns them down gets different ones from the assistant, offered to pick like None of the above', async () => {
      const held = await offer()
      const other = ['Understand what new subscribers expect in week one.', 'Identify the moments that lead to cancelling.']
      const agent = vi.fn<NonNullable<IntakeAi['agent']>>((turn) => runIntakeAgent(turn, [], scripted(call('update_plan', { objectives: other }), say('Here are different ones.'))))
      const r = await advanceIntake({ text: 'These are not what I want to learn, focus on expectations.', file: null, previous: held.proposal, pending: held.pending, mode: 'as-written', context: text }, rulesAi(agent))
      expect(r.pending?.kind).toBe('objectives')
      expect(r.proposal.suggested?.objectives).toEqual(other)
      expect(r.proposal.objectivesPicked).toBeFalsy()
    })
    it('with no model, says so for Try again, with nothing changed (Tamy, 2026-11-17)', async () => {
      const held = await offer()
      const agent = vi.fn<NonNullable<IntakeAi['agent']>>(async () => {
        throw new Error('no model')
      })
      await expect(advanceIntake({ text: ask, file: null, previous: held.proposal, pending: held.pending, mode: 'as-written', context: text }, rulesAi(agent))).rejects.toThrow('no model')
    })
  })

  it('rules first: the questions of a message built as written are read by the rules, and the assistant is not asked', async () => {
    const agent = vi.fn<NonNullable<IntakeAi['agent']>>(async () => {
      throw new Error('not called')
    })
    const r = await advanceIntake({ text: '1. How satisfied are you with delivery?\n2. What would you change?', file: null, previous: null, pending: null, mode: 'as-written', seed: true }, rulesAi(agent))
    expect(agent).not.toHaveBeenCalled()
    expect(r.usedAi).not.toContain('agent')
    expect(r.proposal.questions.map((q) => q.text)).toEqual(['How satisfied are you with delivery?', 'What would you change?'])
    expect(r.pending?.kind).toBe('scale')
    // Improve it still goes to the assistant.
    const improving = vi.fn<NonNullable<IntakeAi['agent']>>(async () => ({ proposal: { ...emptyDraft(), name: 'n', intro: 'Hi', outro: '', clarifications: [], agentAsked: 0, incomplete: true }, pending: null }))
    await advanceIntake({ text: '1. How satisfied are you with delivery?', file: null, previous: null, pending: null, mode: 'review', seed: true }, rulesAi(improving))
    expect(improving).toHaveBeenCalledOnce()
  })

  it('rules first: a reply the rules read as the answer to their own question (a scale) is theirs; anything else goes to the assistant', async () => {
    const agent = vi.fn<NonNullable<IntakeAi['agent']>>(async () => ({ proposal: { ...emptyDraft(), name: 'n', intro: 'Ideas', outro: '', clarifications: [], agentAsked: 0, incomplete: true }, pending: null }))
    const ai = rulesAi(agent)
    const first = await advanceIntake({ text: '1. How satisfied are you with delivery?', file: null, previous: null, pending: null, mode: 'as-written', seed: true }, ai)
    expect(first.pending?.kind).toBe('scale')
    const answered = await advanceIntake({ text: '5 points, 1 = Very dissatisfied, 5 = Very satisfied', file: null, previous: first.proposal, pending: first.pending, mode: 'as-written' }, ai)
    expect(agent).not.toHaveBeenCalled()
    expect(answered.proposal.questions[0].scale?.max).toBe(5)
    // A request in words the rules cannot read as the answer is the assistant's.
    const talked = await advanceIntake({ text: 'Can you suggest what else to ask about delivery?', file: null, previous: first.proposal, pending: first.pending, mode: 'as-written' }, ai)
    expect(agent).toHaveBeenCalledOnce()
    expect(talked.usedAi).toEqual(['agent'])
  })

  it('says no model answered, for Try again, instead of carrying on by rules (Tamy, 2026-11-17)', async () => {
    const agent = vi.fn<NonNullable<IntakeAi['agent']>>(async () => {
      throw new Error('busy')
    })
    await expect(advanceIntake({ text: 'I want to understand why people cancel meal kits.', file: null, previous: null, pending: null, mode: 'review' }, rulesAi(agent))).rejects.toThrow('busy')
  })

  it('runs the guardrails before the agent', async () => {
    const agent = vi.fn<NonNullable<IntakeAi['agent']>>()
    const r = await advanceIntake({ text: 'Interview shoppers in Brazil about grocery delivery', file: null, previous: null, pending: null, mode: 'as-written' }, rulesAi(agent))
    expect(agent).not.toHaveBeenCalled()
    expect(r.pending?.kind).toBe('country')
  })
})

describe('the type of a question the assistant adds', () => {
  it('is checked: an open-ended question worded as a rating is flagged in the tool result, and no longer once it is a rating', () => {
    let r = runAgentTool(start(), 'add_questions', { questions: [{ text: 'How satisfied are you with the variety of meals?', kind: 'open-end' }, { text: 'What has preparing the meals been like?', kind: 'open-end' }], written_by: 'assistant' })
    expect(r.result.check_type).toEqual(['question 1 reads as a rating: if it is, change its kind and give its scale'])
    r = runAgentTool(r.state, 'update_question', { number: 1, kind: 'rating', scale_points: 5, scale_low: 'Very dissatisfied', scale_high: 'Very satisfied' })
    expect(r.result.check_type).toBeUndefined()
  })
})

describe('the language question', () => {
  it('is asked only for a mix of supported languages; "other" (often short English) is not a second one', () => {
    expect(languageFrom(['en-US', 'other'])).toEqual({ language: 'en-US', conflict: false })
    expect(languageFrom(['other'])).toEqual({ conflict: false })
    expect(languageFrom(['en-US', 'es-ES'])).toEqual({ conflict: true })
  })
  it('is not asked about questions the assistant wrote, even when the detector misreads them', async () => {
    const english = ['Tell me about the last time you chose a holiday destination.', 'What made choosing a destination difficult?', 'What role did holiday packages play in your decision?', 'What would make a holiday package appealing to you?']
    const model = scripted(call('update_plan', PLAN), call('add_questions', { questions: english.map((text) => ({ text, kind: 'open-end' })), written_by: 'assistant' }), say('Drafted.'))
    const r = await runIntakeAgent({ text: 'Draft the questions', previous: null, pending: null, mode: 'as-written', source: 'Draft the questions' }, [], model)
    expect(r.proposal.languageConflict).toBeUndefined()
  })
  it('is still asked when the researcher\'s own questions mix English and Spanish', async () => {
    const model = scripted(call('add_questions', { questions: [{ text: 'How satisfied are you with the delivery service you use?', kind: 'open-end' }, { text: '¿Qué cambiarías del servicio de entrega que usas cada semana?', kind: 'open-end' }], written_by: 'researcher' }), say('Added.'))
    const r = await runIntakeAgent({ text: 'my questions', previous: null, pending: null, mode: 'as-written', source: 'my questions' }, [], model)
    expect(r.proposal.languageConflict).toBe(true)
  })
})

describe('the wording of the questions the assistant drafts', () => {
  it('is checked against the writing rules in the tool result, until it is reworded', () => {
    let r = runAgentTool(start(), 'add_questions', { questions: [{ text: 'Where did you go? Who went with you? What made you choose it?', kind: 'open-end' }, { text: 'What mattered most when you chose that destination?', kind: 'open-end' }], written_by: 'assistant' })
    expect(r.result.reword).toHaveLength(1)
    expect((r.result.reword as string[])[0]).toMatch(/^question 1: Ask one question at a time/)
    r = runAgentTool(r.state, 'update_question', { number: 1, text: 'Tell me about a holiday destination you chose in the last year.' })
    expect(r.result.reword).toBeUndefined()
  })
  it('leaves the researcher\'s own questions to the review when the study is built', () => {
    const r = runAgentTool(start(), 'add_questions', { questions: [{ text: 'Where did you go? Who went with you?', kind: 'open-end' }], written_by: 'researcher' })
    expect(r.result.reword).toBeUndefined()
  })
})

describe('the project’s other studies in the New study chat', () => {
  const studies = [{ name: 'Churn drivers', goal: 'Understand why subscribers cancel in the first month.' }]
  const firstMessage = async (turn: object) => {
    const history: Content[] = []
    const ask: AskAgent = vi.fn(async () => say('Ok.'))
    await runIntakeAgent({ text: 'help me figure out my study', previous: null, pending: null, mode: 'as-written', source: 'x', ...turn }, history, ask)
    return history[0].parts?.map((p) => p.text).join('\n') ?? ''
  }
  it('tells the assistant to offer topics from them, saying where they come from, when no topic is given', async () => {
    const text = await firstMessage({ project: 'Meal kit retention', studies })
    expect(text).toContain('- Churn drivers: Understand why subscribers cancel')
    expect(text).toContain('Which is the focus of your research?')
    expect(text).toContain('Expanding on your previous studies in Meal kit retention. Here are a few possible directions.')
  })
  it('says nothing about them once the plan has a goal, or when there are no other studies', async () => {
    expect(await firstMessage({ project: 'P', studies: [] })).not.toContain('other studies')
    expect(studiesNote('P', studies, true)).toBe('')
  })
})

describe('a rating built as written', () => {
  it('gets ends that follow its wording when the researcher gave none', () => {
    const [q] = toQuestions([{ text: 'On a scale of 1 to 10, how satisfied were you with the recipes?', kind: 'rating', scale: { max: 10 } }], 'goal', 'ai-interview', 'as-written')
    expect(q.rating).toEqual({ max: 10, lowLabel: 'Very dissatisfied', highLabel: 'Very satisfied' })
  })
})

describe('a rating with its answers listed but no scale (Tamy, 2026-11-10)', () => {
  it('takes its scale from the listed answers, so the assistant has nothing to ask about it', () => {
    const q6 = { text: 'Do you find that completing daily administrative tasks feels intuitive, or is training documentation insufficient?', kind: 'rating' as const, options: ['Always', 'Sometimes', 'Never'] }
    const draft = { ...emptyDraft(), questions: [{ ...q6, label: 'Daily tasks', context: '', stated: [] }] }
    expect(planGaps(draft)).toContain('question 1 needs a rating scale')
    const fixed = withListedScales(draft)
    expect(planGaps(fixed)).toEqual(planGaps(draft).filter((g) => !g.startsWith('question')))
    expect(fixed.questions[0].scale).toEqual({ max: 3, lowLabel: 'Always', highLabel: 'Never' })
    expect(fixed.questions[0].text).toBe(q6.text)
    // Numbers or a single answer are not a scale: those still need one.
    expect(withListedScales({ ...draft, questions: [{ ...draft.questions[0], options: ['1', '2', '3'] }] }).questions[0].scale).toBeUndefined()
  })
})

describe('"What do you want to learn with this study?" after a focus choice (Tamy, 2026-11-17)', () => {
  const vague = 'I want to do a study about meal kits'
  const focus = { label: 'Early cancellations', description: 'Why US subscribers cancel in their first three months.' }
  const first = () =>
    runIntakeAgent({ text: vague, previous: null, pending: null, mode: 'as-written', source: vague }, [], scripted(call('ask_researcher', { question: 'Which is the focus of your research?', choices: [focus, { label: 'Staying subscribed', description: 'Why subscribers stay.' }] })))
  it('is still asked when the first message did not say what to learn, though the assistant counts the picked focus as stated', async () => {
    const turn1 = await first()
    expect(turn1.proposal.learningStatedAtStart).toBe(false)
    const picked = `${focus.label}: ${focus.description}`
    const turn2 = await runIntakeAgent({ text: picked, previous: turn1.proposal, pending: turn1.pending, mode: 'as-written', source: `${vague}\n${picked}` }, [], scripted(call('update_plan', { ...PLAN, learning_stated: true }), say('Here is the plan.')))
    expect(turn2.pending?.kind).toBe('objectives')
  })
  it('is not asked when the researcher then says what they want to learn in their own words', async () => {
    const turn1 = await first()
    const typed = 'I want to understand why people cancel in the first month, to fix onboarding.'
    const turn2 = await runIntakeAgent({ text: typed, previous: turn1.proposal, pending: turn1.pending, mode: 'as-written', source: `${vague}\n${typed}` }, [], scripted(call('update_plan', { ...PLAN, learning_stated: true }), say('Here is the plan.')))
    // Nothing else is missing: no question (the last one is a line of the plan-ready message since 2026-11-27).
    expect(turn2.pending).toBeNull()
  })
  it('is not asked when the first message said it', async () => {
    const clear = 'I want to understand why US subscribers cancel in their first month, to decide whether to redesign onboarding.'
    const turn1 = await runIntakeAgent({ text: clear, previous: null, pending: null, mode: 'as-written', source: clear }, [], scripted(call('update_plan', { ...PLAN, learning_stated: true }), say('Here is the plan.')))
    // Nothing else is missing: no question (the last one is a line of the plan-ready message since 2026-11-27).
    expect(turn1.pending).toBeNull()
    expect(turn1.proposal.learningStatedAtStart).toBe(true)
  })
})

describe('objectives typed in one sentence (Tamy, 2026-11-17)', () => {
  it('are split by the assistant and go into the plan, not offered back to pick', async () => {
    const text = 'Why do people cancel in the first month? US subscribers who cancelled within 30 days.'
    const held = await runIntakeAgent({ text, previous: null, pending: null, mode: 'as-written', source: text }, [], scripted(call('update_plan', { ...PLAN, name: 'First-month cancellations' }), say('I drafted the plan.')))
    expect(held.pending?.kind).toBe('objectives')
    const typed = 'I want to know how slow the delivery felt and what annoyed them about the recipes'
    const split = ['Understand how slow delivery felt to subscribers.', 'Identify what annoyed subscribers about the recipes.']
    const agent = vi.fn<NonNullable<IntakeAi['agent']>>((turn) => runIntakeAgent(turn, [], scripted(call('update_plan', { objectives: split }), say('Got it.'))))
    const r = await advanceIntake({ text: typed, file: null, previous: held.proposal, pending: held.pending, mode: 'as-written', context: `${text}\n${typed}`, ticked: [] }, { fromDocument: vi.fn(async () => { throw new Error('no model') }), options: vi.fn(async () => { throw new Error('no model') }), full: vi.fn(async () => { throw new Error('no model') }), agent } as unknown as IntakeAi)
    // Nothing else is missing: no question (the last one is a line of the plan-ready message since 2026-11-27).
    expect(r.pending).toBeNull()
    expect(r.proposal.objectives).toEqual(split)
  })
})

describe('whether a typed message brought content to build from (Tamy, 2026-11-18)', () => {
  const idea = 'I own a pet store.\nI want to decide which dog food brands to carry.\nWhich brands do my customers prefer?'
  it('takes out the question the rules read from an idea when the assistant says it brought no content', async () => {
    const turn = await runIntakeAgent({ text: idea, previous: null, pending: null, mode: 'review', source: idea }, [], scripted(call('update_plan', { ...PLAN, brought_content: false }), say('Here is the plan.')))
    expect(turn.proposal.broughtContent).toBe(false)
    expect(turn.proposal.questions.filter((q) => !q.byAssistant)).toEqual([])
  })
  it('keeps a typed list of questions when the assistant says it is content', async () => {
    const list = 'Questions:\n1. Why did you cancel?\n2. What would bring you back?\n3. What did you use instead?'
    const turn = await runIntakeAgent({ text: list, previous: null, pending: null, mode: 'review', source: list }, [], scripted(call('update_plan', { ...PLAN, brought_content: true }), say('Here is the plan.')))
    expect(turn.proposal.broughtContent).toBe(true)
    expect(turn.proposal.questions.map((q) => q.text)).toEqual(['Why did you cancel?', 'What would bring you back?', 'What did you use instead?'])
  })
  it('leaves it to the rules when the assistant does not say', async () => {
    const turn = await runIntakeAgent({ text: idea, previous: null, pending: null, mode: 'review', source: idea }, [], scripted(call('update_plan', PLAN), say('Here is the plan.')))
    expect(turn.proposal.broughtContent).toBeUndefined()
  })
})

describe('an attached file that is not a question list (Tamy, 2026-11-23)', () => {
  const brief = 'Project brief: dog food range\nWe want to decide which dog food brands to carry next spring.\nResearch questions:\n1. Which brands do pet owners prefer?\n2. What drives switching between brands?\n3. How price-sensitive are premium buyers?'
  const guide = 'Discussion guide\n1. How long have you had your dog?\n2. Which dog food do you buy today, and why?\n3. What would make you switch brands?'
  const turnWith = (text: string) => ({ text: '', previous: null, pending: null, mode: 'review' as const, source: text, attached: 'file.docx', files: [{ name: 'file.docx', type: 'DOCX', text }] })
  it('takes out the questions read from it when the assistant says it is not a question list', async () => {
    const turn = await runIntakeAgent(turnWith(brief), [], scripted(call('update_plan', { ...PLAN, question_list: false }), say('Here is the plan.')))
    expect(turn.proposal.questions.filter((q) => !q.byAssistant)).toEqual([])
  })
  it('keeps a discussion guide\'s questions when the assistant says it is one', async () => {
    const turn = await runIntakeAgent(turnWith(guide), [], scripted(call('update_plan', { ...PLAN, question_list: true }), say('Here is the plan.')))
    expect(turn.proposal.questions.map((q) => q.text)).toEqual(['How long have you had your dog?', 'Which dog food do you buy today, and why?', 'What would make you switch brands?'])
  })
  it('reads the file by rules when the assistant does not say', async () => {
    const fromBrief = await runIntakeAgent(turnWith(brief), [], scripted(call('update_plan', PLAN), say('Here is the plan.')))
    expect(fromBrief.proposal.questions.filter((q) => !q.byAssistant)).toEqual([])
    const fromGuide = await runIntakeAgent(turnWith(guide), [], scripted(call('update_plan', PLAN), say('Here is the plan.')))
    expect(fromGuide.proposal.questions).toHaveLength(3)
  })
  it('leaves nothing to ask "improve or build as written" about, so the Study Plan keeps Build study', async () => {
    const fromBrief = await runIntakeAgent(turnWith(brief), [], scripted(call('update_plan', { ...PLAN, question_list: false }), say('Here is the plan.')))
    expect(hasOwnQuestions(fromBrief.proposal)).toBe(false)
    const fromGuide = await runIntakeAgent(turnWith(guide), [], scripted(call('update_plan', { ...PLAN, question_list: true }), say('Here is the plan.')))
    expect(hasOwnQuestions(fromGuide.proposal)).toBe(true)
  })
  it('ends its read-back with "Did I get that right? Is there anything else you\'d like to share?", whatever question the assistant writes (Tamy, 2026-12-09)', async () => {
    const { READ_ASK } = await import('../intake/agent')
    const turn = await runIntakeAgent(turnWith(brief), [], scripted(call('update_plan', { ...PLAN, question_list: false }), call('ask_researcher', { question: 'Did I read that right?', about: 'other' }), say('Thanks for sharing that. I see that you want to choose brands. Here is what I took from it.')))
    expect(turn.proposal.clarifications?.map((c) => c.question)).toEqual([READ_ASK])
    expect(turn.pending?.clarification.question).toBe(READ_ASK)
  })
  it('tells a guide from research questions by rules', () => {
    expect(isQuestionList(brief)).toBe(false)
    expect(isQuestionList(guide)).toBe(true)
    expect(isQuestionList('Why did you cancel?\nWhat would bring you back?\nWhat did you use instead of us?')).toBe(true)
    expect(isQuestionList('Concept A: a snack box for kids.\nConcept B: a snack box for adults.')).toBe(false)
  })
})

describe('no question about the audience once the plan has one (Tamy, 2026-11-27)', () => {
  const withAudience = () => runAgentTool(start(), 'update_plan', { goal: PLAN.goal, audience: PLAN.audience }).state
  it('refuses a question the assistant says is about the audience, and allows it before there is one', () => {
    const r = runAgentTool(withAudience(), 'ask_researcher', { question: 'Which employees should take part?', about: 'audience' })
    expect(r.result.ok).toBe(false)
    expect(r.result.error).toMatch(/already has an audience profile/)
    expect(r.state.ask).toBeNull()
    expect(runAgentTool(start(), 'ask_researcher', { question: 'Which employees should take part?', about: 'audience' }).result.ok).toBe(true)
  })
  it('reads the question when the assistant does not say what it is about', async () => {
    const { asksAboutAudience } = await import('../intake/agent')
    for (const q of ['Which employees should take part?', 'Who do you want to interview?', 'Who should we talk to?', 'What audience do you have in mind?']) expect(asksAboutAudience(q), q).toBe(true)
    for (const q of ['Which area matters most to you?', 'What decision will the findings inform?', 'Is there a link to the prototype?']) expect(asksAboutAudience(q), q).toBe(false)
    expect(runAgentTool(withAudience(), 'ask_researcher', { question: 'Who should take part?' }).result.ok).toBe(false)
    expect(runAgentTool(withAudience(), 'ask_researcher', { question: 'Which area matters most to you?', about: 'focus' }).result.ok).toBe(true)
  })
  it('in a turn that writes the audience and then asks about it, the question is dropped and the assistant replies instead', async () => {
    const said = 'Understand employees’ experiences of the system’s speed, interface and interruptions, to prioritize which issues to fix first.'
    const ask = scripted(
      { content: { role: 'model', parts: [] }, functionCalls: [{ name: 'update_plan', args: { ...PLAN, learning_stated: true } }, { name: 'ask_researcher', args: { question: 'Which employees should take part?', about: 'audience', choices: [{ label: 'Recent users' }, { label: 'Daily users' }] } }] },
      say('I wrote the plan from what you told me.'),
    )
    const r = await runIntakeAgent({ text: said, previous: null, pending: null, mode: 'as-written', source: said }, [], ask)
    expect(r.pending).toBeNull()
    expect(r.proposal.audience).toBe(PLAN.audience)
    expect(ask).toHaveBeenCalledTimes(2)
  })
})

describe('context the researcher adds becomes a study detail (Tamy, 2026-11-27)', () => {
  it('is kept by update_plan, and listed with the study details the assistant reads', async () => {
    const { studyDetailLines } = await import('../types')
    const s = runAgentTool(start(), 'update_plan', { ...PLAN, context: ['The brand is FreshBox.', 'Launching in Canada next month.'] }).state
    expect(s.draft.details?.context).toEqual(['The brand is FreshBox.', 'Launching in Canada next month.'])
    expect(studyDetailLines(s.draft.details)).toEqual(['The brand is FreshBox.', 'Launching in Canada next month.'])
  })
})

describe('a reply from an earlier round that stands is kept (Tamy, 2026-11-28)', () => {
  it('keeps what the first round found in a file and adds the next round’s lead-in to its question', async () => {
    const said = ''
    const ask = scripted(
      call('update_plan', { name: 'Staff feedback', question_list: true, reply: 'Your survey has 7 questions for internal staff.' }),
      call('ask_researcher', { question: 'Which area matters most to you?', about: 'focus', reply: 'Each area would lead to a different conversation.', choices: [{ label: 'System' }, { label: 'Workplace' }] }),
    )
    const r = await runIntakeAgent({ text: said, previous: null, pending: null, mode: 'as-written', source: said }, [], ask)
    expect(r.proposal.intro).toContain('Your survey has 7 questions for internal staff.')
    expect(r.proposal.intro).toContain('Each area would lead to a different conversation.')
    expect(r.proposal.intro.indexOf('Your survey')).toBeLessThan(r.proposal.intro.indexOf('Each area'))
  })
  it('replaces a reply from a round that was refused', async () => {
    const ask = scripted(call('update_plan', { objectives: ['Only one.'], reply: 'I wrote one topic.' }), say('Fixed it.'))
    const r = await runIntakeAgent({ text: 'Help me', previous: null, pending: null, mode: 'as-written', source: 'Help me' }, [], ask)
    expect(r.proposal.intro).not.toContain('I wrote one topic.')
  })
})

describe('a rating brought with no scale does not stall the chat (live test, 2026-11-28)', () => {
  it('asks the app’s scale question when the assistant asks nothing, after its reply', async () => {
    const said = 'We want to talk to coffee subscribers about our new cold brew. Here are my questions:\n1. How often do you drink cold brew?\n2. How likely are you to reorder?'
    const ask = scripted(
      call('update_plan', {
        goal: 'Understand how subscribers feel about the new cold brew.',
        audience: 'Coffee subscribers who tried the new cold brew.',
        objectives: ['How often they drink it.', 'What they think of the taste.', 'Whether they would reorder.'],
        brought_content: true,
        learning_stated: true,
        reply: 'Your questions cover how often and reordering.',
      }),
    )
    const r = await runIntakeAgent({ text: said, previous: null, pending: null, mode: 'as-written', source: said }, [], ask)
    expect(r.pending?.kind).toBe('scale')
    expect(r.pending?.clarification.question).toMatch(/Question 2 is a rating question/)
    expect(r.proposal.intro).toContain('Your questions cover how often and reordering.')
    expect(r.proposal.intro).toContain('Before I go on')
  })
})

describe('the purpose is asked for when it is missing, and only then (Tamy, 2026-11-30)', () => {
  const brief = 'I want to discover how my customers feel about my new line of matching Apple cases sold as a bundle'
  const plan = { goal: 'Understand how customers react to matching Apple case bundles.', audience: 'Customers who own two or more Apple devices.', objectives: ['Explore reactions to matching designs.', 'Understand how customers judge the bundle price.'] }

  it('refuses a goal whose purpose the assistant would guess, and says to ask only that', async () => {
    const { PURPOSE_MISSING } = await import('../intake/agent')
    const r = runAgentTool(start(), 'update_plan', { ...plan, purpose_stated: false })
    expect(r.result).toMatchObject({ ok: false, error: PURPOSE_MISSING })
    expect(r.state.draft.goal).toBe('')
  })

  it('writes the plan at once when the researcher said why', () => {
    const r = runAgentTool(start(), 'update_plan', { ...plan, goal: `${plan.goal} to decide whether to launch it`, purpose_stated: true })
    expect(r.state.draft.goal).toMatch(/decide whether to launch/)
  })

  it('never makes it ask twice: once asked, the goal is written from what the researcher said', () => {
    let s = runAgentTool(start(), 'ask_researcher', { question: 'What decision will this help you make?', about: 'purpose', choices: [{ label: 'Launch or not' }, { label: 'Refine the bundle' }] }).state
    expect(s.purposeAsked).toBe(true)
    s = { ...s, ask: null }
    expect(runAgentTool(s, 'update_plan', { ...plan, purpose_stated: false }).state.draft.goal).toBe(plan.goal)
  })

  it('carries the asked purpose to the next turn, and lets an early Build study write the plan', async () => {
    // Turn 1: the model writes the plan with a guessed purpose, is refused, and asks.
    const first = await runIntakeAgent({ text: brief, previous: null, pending: null, mode: 'as-written', source: brief, planShown: true }, [], scripted(
      call('update_plan', { ...plan, purpose_stated: false, reply: 'I’ll focus on reactions to the matching designs and the bundle price.' }),
      call('ask_researcher', { question: 'What decision will this help you make?', about: 'purpose', choices: [{ label: 'Launch or not' }, { label: 'Refine the bundle' }], reply: 'Matching cases across devices is a concrete idea to react to.' }),
    ))
    expect(first.proposal.goal).toBe('')
    expect(first.proposal.agentAskedPurpose).toBe(true)
    expect(first.pending?.clarification.question).toBe('What decision will this help you make?')
    // Turn 2: whatever they answer, the plan is written.
    const second = await runIntakeAgent({ text: 'Not sure yet', previous: first.proposal, pending: first.pending, mode: 'as-written', source: brief, planShown: true }, [], scripted(call('update_plan', { ...plan, purpose_stated: false, reply: 'I’ll keep it open.' })))
    expect(second.proposal.goal).toBe(plan.goal)
    // Build study before the plan is ready: nothing more is asked, the plan is written.
    const skipped = await runIntakeAgent({ text: brief, previous: null, pending: null, mode: 'as-written', source: brief, planShown: true, skip: true }, [], scripted(call('update_plan', { ...plan, purpose_stated: false })))
    expect(skipped.proposal.goal).toBe(plan.goal)
  })
})

describe('readSummary (the first reply says back what was read)', () => {
  it('says back the stated length, and not the welcome, goodbye or guidance (Tamy, 2026-12-08)', async () => {
    const { readSummary, RECAP_GOAL } = await import('../ai/intakeAgent')
    const { emptyDraft } = await import('../intake/system')
    const draft = {
      ...emptyDraft(),
      welcome: 'Hi! Thanks for joining.',
      questions: [{ text: 'Tell me about your snacks.', kind: 'open-end' as const, context: 'Ask for a recent moment.', stated: ['aiContext' as const] }],
    }
    const out = readSummary(draft as never, 'The interview takes 20 minutes.')
    expect(out).toContain('about 20 minutes')
    expect(out).toMatch(/the Length item says 1 question: 1 open-ended and 0 closed-ended, with an expected completion time of about \d+ minutes \(the welcome tells respondents about 20\)/)
    expect(out).toContain('already in the plan, kept word for word: their welcome message, the guidance for the AI interviewer on 1 of the 1 open-ended questions; no bullet for these')
    expect(readSummary(emptyDraft(), '')).toBe('')
    expect(RECAP_GOAL).toContain('decision or action')
    expect(RECAP_GOAL).not.toContain('data collection mode')
  })
})

describe('when the chat offers picks (Tamy, 2026-12-08)', () => {
  it('offers none on the first reply to a file, except for the focus, and none for the decision unless asked for ideas', async () => {
    const { offersPicks, asksForIdeas } = await import('../intake/agent')
    expect(offersPicks('purpose', { firstRead: true })).toBe(false)
    expect(offersPicks('audience', { firstRead: true })).toBe(false)
    expect(offersPicks('focus', { firstRead: true })).toBe(true)
    expect(offersPicks('purpose', {})).toBe(true)
    expect(offersPicks('purpose', { wantsIdeas: true })).toBe(true)
    expect(offersPicks('audience', {})).toBe(true)
    expect(asksForIdeas("I'm not sure yet, any ideas?")).toBe(true)
    expect(asksForIdeas('We will decide whether to launch it.')).toBe(false)
  })

  it('keeps the picks for the decision the findings serve, and drops them on the first reply to a file (Tamy, 2026-12-08)', async () => {
    const { runAgentTool } = await import('../intake/agent')
    const { emptyDraft } = await import('../intake/system')
    const args = { question: 'What will you use the findings to decide?', about: 'purpose', choices: [{ label: 'Launch' }, { label: 'Message' }] }
    expect(runAgentTool({ draft: emptyDraft(), ask: null, asked: 0 }, 'ask_researcher', args).state.ask?.choices).toHaveLength(2)
    const audience = { question: 'Who should we talk to?', about: 'audience', choices: [{ label: 'A' }, { label: 'B' }] }
    expect(runAgentTool({ draft: emptyDraft(), ask: null, asked: 0, firstRead: true }, 'ask_researcher', audience).state.ask?.choices).toBeUndefined()
  })

  it('ends the first reply to a file with "Did I get that right? Is there anything else you\'d like to share?" and nothing else asked', async () => {
    const { runAgentTool, READ_ASK, isReadCheck } = await import('../intake/agent')
    const { emptyDraft } = await import('../intake/system')
    const r = runAgentTool({ draft: emptyDraft(), ask: null, asked: 0, firstRead: true }, 'ask_researcher', { question: 'What will you decide?', about: 'purpose', choices: [{ label: 'A' }, { label: 'B' }] })
    expect(r.state.ask).toEqual({ question: READ_ASK })
    expect(READ_ASK).toBe("Did I get that right? Is there anything else you'd like to share?")
    // Chats saved before 2026-12-09 asked the first sentence alone.
    expect(isReadCheck('Did I get that right?')).toBe(true)
    expect(isReadCheck('What will you decide?')).toBe(false)
    expect(r.state.asked).toBe(0)
    expect(r.state.purposeAsked).toBeUndefined()
  })

  it('reads a bare confirmation, and not a confirmation with more to say', async () => {
    const { onlyConfirms } = await import('../ai/intakeAgent')
    for (const t of ['yes', 'Yes, that\'s right!', 'looks good', 'Correct', 'yep, all good', 'you got it right']) expect(onlyConfirms(t), t).toBe(true)
    // It also answers "Is there anything else you'd like to share?" (Tamy, 2026-12-09).
    for (const t of ['Yes, nothing else', 'yes, that\'s all', 'That\'s all', 'nothing else', 'yes no thanks', 'Yes, no, that\'s it. Thanks!', 'correct, I don\'t have anything else to add', 'Nothing to add']) expect(onlyConfirms(t), t).toBe(true)
    for (const t of ['yes, but the audience is only Mexico City', 'no', 'The goal is wrong', 'yes, and also ask about pricing', 'no, the goal is wrong', 'nothing else, but drop question 3', '']) expect(onlyConfirms(t), t).toBe(false)
  })
})

describe('first read keeps what the plan already has (Tamy, 2026-12-08)', () => {
  it('writes the audience it says back, but never rewrites topics read from the material', async () => {
    const { runAgentTool } = await import('../intake/agent')
    const { emptyDraft } = await import('../intake/system')
    const read = { ...emptyDraft(), objectives: ['Snack habits', 'Brand perception', 'Purchase triggers'] }
    const r = runAgentTool({ draft: read, ask: null, asked: 0, firstRead: true }, 'update_plan', { audience: 'Adults who buy chips weekly', objectives: ['a', 'b', 'c', 'd', 'e'] })
    expect(r.state.draft.audience).toBe('Adults who buy chips weekly')
    expect(r.state.draft.objectives).toEqual(read.objectives)
  })
})

describe('pick questions name the plan part they settle (Tamy, 2026-12-08)', () => {
  it('tags a decision pick with its part, and not a question without picks', async () => {
    const { runAgentTool } = await import('../intake/agent')
    const { emptyDraft } = await import('../intake/system')
    const purpose = { question: 'What decision will the findings inform?', about: 'purpose', choices: [{ label: 'Launch' }, { label: 'Message' }] }
    const r = runAgentTool({ draft: { ...emptyDraft(), goal: 'G' }, ask: null, asked: 0, wantsIdeas: true }, 'ask_researcher', purpose)
    expect(r.state.ask?.about).toBe('purpose')
    const plain = runAgentTool({ draft: emptyDraft(), ask: null, asked: 0 }, 'ask_researcher', { question: 'Anything else?', about: 'other' })
    expect(plain.state.ask?.about).toBeUndefined()
  })
})
