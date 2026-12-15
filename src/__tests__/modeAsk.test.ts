import { describe, expect, it } from 'vitest'
import { BUILD_IT_AS_IS, IMPROVE_IT, asksMode, bringsMaterial, looksPasted, readModeReply, readyToChooseMode, shouldAskMode } from '../intake/modeAsk'

describe('asking whether to improve what the researcher brought or build it as written', () => {
  it('asks when the first message brings questions or a file', () => {
    expect(shouldAskMode('1. Why did you cancel?\n2. What would bring you back?', null)).toBe(true)
    expect(shouldAskMode('Here is my guide', { name: 'guide.pdf', type: 'application/pdf' })).toBe(true)
  })
  it('does not ask for a plain description of what to learn', () => {
    expect(shouldAskMode('I want to understand why customers abandon their cart at checkout.', null)).toBe(false)
  })
  it('does not read an idea with a question in it as content (Tamy, 2026-11-18)', () => {
    expect(bringsMaterial('I own a pet store.\nI want to decide which dog food brands to carry.\nWhich brands do my customers prefer?', null)).toBe(false)
    expect(bringsMaterial('Tell me which dog food brands customers prefer and why', null)).toBe(false)
    expect(bringsMaterial('Describe how customers pick dog food', null)).toBe(false)
    expect(bringsMaterial('Which brands do my customers prefer?', null)).toBe(false)
    expect(bringsMaterial('1. Why did you cancel?\n2. What would bring you back?', null)).toBe(true)
    expect(bringsMaterial('', { name: 'Pasted text', type: 'TEXT', text: 'Why did you cancel?' })).toBe(true)
  })
  it('turns a pasted block into an attachment, not a sentence', () => {
    expect(looksPasted('Which dog food brands do my customers prefer?')).toBe(false)
    expect(looksPasted('I run a pet store and want to know which brands to carry, and why customers pick them.')).toBe(false)
    // Short pastes stay editable text in the box (Tamy, 2026-12-02); long ones become a chip.
    expect(looksPasted('Intro\nWhy did you cancel?\nWhat would bring you back?')).toBe(false)
    expect(looksPasted('1. Why did you cancel?\n2. What would bring you back?')).toBe(false)
    expect(looksPasted(Array.from({ length: 10 }, (_, i) => `${i + 1}. Question ${i + 1}?`).join('\n'))).toBe(true)
    expect(looksPasted('x'.repeat(600))).toBe(true)
  })
  it('does not ask when the message already says how to treat it', () => {
    expect(shouldAskMode('1. Why did you cancel?\n2. What would bring you back?\nBuild these as written.', null)).toBe(false)
    expect(shouldAskMode('1. Why did you cancel?\n2. What would bring you back?\nPlease improve them.', null)).toBe(false)
  })
  it('reads the answer from the two buttons or from typed words', () => {
    expect(readModeReply(IMPROVE_IT)).toBe('review')
    expect(readModeReply(BUILD_IT_AS_IS)).toBe('as-written')
    expect(readModeReply('please improve the wording')).toBe('review')
    expect(readModeReply('as is, no changes')).toBe('as-written')
    expect(readModeReply('maybe later')).toBeNull()
  })
})

describe('going on to the AI interview and the method', () => {
  it('waits while a question about the researcher’s questions is still waiting for its answer', () => {
    expect(readyToChooseMode({ clarifications: [{ question: 'How many points?' }] }, null, false, 'idle')).toBe(false)
  })
  it('goes on once nothing is waiting, no method is chosen and nothing is busy', () => {
    expect(readyToChooseMode({ clarifications: [] }, null, false, 'idle')).toBe(true)
    expect(readyToChooseMode({ clarifications: [] }, 'ai-interview', false, 'idle')).toBe(false)
    expect(readyToChooseMode({ clarifications: [] }, null, true, 'idle')).toBe(false)
    expect(readyToChooseMode({ clarifications: [] }, null, false, 'thinking')).toBe(false)
    expect(readyToChooseMode(null, null, false, 'idle')).toBe(false)
  })
})

describe('the same choice asked by the study plan assistant', () => {
  it('is recognised in its own words, so the answer sets the mode', () => {
    expect(asksMode('Should I build your questions as written, or improve them first?')).toBe(true)
    expect(asksMode('Do you want me to review the wording, or keep it as is?')).toBe(true)
    expect(asksMode('Which part of pricing matters most?')).toBe(false)
    expect(readModeReply('Improve them please')).toBe('review')
  })
})

describe('the ready ask that replaces Build study (2026-11-17)', () => {
  it('reads a short yes as building the study', async () => {
    const { readsReady, DRAFT_IT } = await import('../intake/modeAsk')
    for (const t of ['yes', 'Yes!', 'go ahead', 'draft it', 'build it', 'Build the study', 'Sure.', 'ok', "let's go", 'I’m ready', DRAFT_IT]) expect(readsReady(t), t).toBe(true)
  })
  it('leaves a change or a longer message to the assistant', async () => {
    const { readsReady } = await import('../intake/modeAsk')
    for (const t of ['yes but add a question about price', 'ok change the audience', 'no', 'what will you draft?', 'yes, and please make it shorter and in Spanish for the team']) expect(readsReady(t), t).toBe(false)
  })
  it('asks the last question, with no status line before it', async () => {
    const { planReadyText } = await import('../intake/modeAsk')
    // "I have what I need to build your study" is a status, shown while the assistant works, not a line of the reply (Tamy, 2026-11-30).
    expect(planReadyText(3)).not.toContain('I have what I need')
    // The topics are said in the line before (objectivesPicked), so the ready message doesn't repeat them (2026-11-28).
    expect(planReadyText(3)).not.toMatch(/\d+ topics/)
    expect(planReadyText(3)).not.toMatch(/learning objective/i)
    // Build study is a button on the plan again (Tamy, 2026-11-18); adding or changing something is said in the reply.
    expect(planReadyText(3)).toMatch(/anything else I should know, like the brand or the context\? Tell me here/)
    expect(planReadyText(3)).toMatch(/click Build study/)
  })
})

describe('lines about a step that no longer exists (live test, 2026-11-17)', () => {
  it('drops "click Build study" and "a draft to review comes next" from a reply', async () => {
    const { withoutNextStep, withoutCallToAction } = await import('../intake/modeAsk')
    expect(withoutCallToAction('The audience is now US only. You can review the plan on the right and click Build study when you’re happy with it.')).toBe('The audience is now US only.')
    expect(withoutNextStep('The study will explore why.\n\nA draft to review comes next; you can change anything by saying so.')).toBe('The study will explore why.')
  })
})

describe('pasted text in the chat (Tamy, 2026-11-18)', () => {
  it('is read like a text file, not refused as a file with no extension', async () => {
    const { guardAsk } = await import('../intake/guardrails')
    const pasted = { name: 'Pasted text', type: 'TEXT', text: '1. Why did you cancel?\n2. What would bring you back?' }
    expect((await guardAsk({ text: '', file: pasted }, {}, {} as never))?.kind).not.toBe('format')
    expect((await guardAsk({ text: '', file: { name: 'Pasted text', type: 'TEXT' } }, {}, {} as never))?.kind).toBe('format')
  })
})

describe('how the AI is told about pasted text (Tamy, 2026-11-18)', () => {
  it('calls it pasted text, not a file', async () => {
    const { attachedFileSection } = await import('../ai/attachedFile')
    expect(attachedFileSection({ name: 'Pasted text', text: 'Why?' })).toBe('Text the researcher pasted (not a file):\nWhy?')
    expect(attachedFileSection({ name: 'guide.pdf', text: 'Why?' })).toBe('Attached file "guide.pdf":\nWhy?')
  })
})

describe('the review of what they brought has one next step (Tamy, 2026-11-28)', () => {
  it('drops the plan-ready lines from the message the review joins', async () => {
    const { planReadyText, withoutPlanReady } = await import('../intake/modeAsk')
    expect(withoutPlanReady(planReadyText(3))).toBe('')
    expect(withoutPlanReady(`Something else.\n\n${planReadyText(3)}`)).toBe('Something else.')
  })
})

describe('the review could not be made (Tamy, 2026-11-28)', () => {
  it('says what Improve my questions and Build study do instead of asking the old question', async () => {
    const { REVIEW_UNAVAILABLE } = await import('../intake/modeAsk')
    expect(REVIEW_UNAVAILABLE).toContain('Improve my questions')
    expect(REVIEW_UNAVAILABLE).toContain('or Build study to keep them as written.')
    expect(REVIEW_UNAVAILABLE).not.toMatch(/\?/)
  })
})

describe('the thinking line while the assistant works (Tamy, 2026-11-30)', () => {
  it('says what it is doing instead of a bare "Thinking"', async () => {
    const { thinkingLabel } = await import('../components/IntakeChat')
    expect(thinkingLabel(false, false)).toBe('Filling in your study plan…')
    expect(thinkingLabel(true, false)).toBe('Updating your study plan…')
    expect(thinkingLabel(true, true)).toBe('Checking your study plan…')
    // Importing the whole New study chat can take over 5 s while the full suite runs.
  }, 30_000)
})
