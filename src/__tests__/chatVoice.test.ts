import { describe, expect, it } from 'vitest'
import { voiceBreaks } from '../ai/chatVoice'

// Replies taken from the Braintrust logs of 2026-11-24 to 2026-11-30 (the review that started these checks), and replies in the voice the prompt asks for.
describe('chat voice checks', () => {
  it('flag the shapes the log review found', () => {
    expect(voiceBreaks('Your survey contains 7 questions spanning system performance, workplace communication, and policy changes. It names internal personnel and general users as the target group.', 'intake')).toEqual(['file-third-person', 'form-words'])
    // Saying what a file holds first is wanted (Tamy, 2026-11-27).
    expect(voiceBreaks('Your survey has 7 questions for internal staff, on system speed, their managers and recent policy changes.', 'intake')).toEqual([])
    expect(voiceBreaks('Prioritizing fixes gives the moderator a clear job: uncover which system problems disrupt work most.', 'intake')).toEqual(expect.arrayContaining(['noun-gives', 'example-reuse']))
    expect(voiceBreaks('The questions span several distinct experiences, so choosing a focus will help keep the moderator\'s follow-ups relevant.', 'intake')).toEqual(expect.arrayContaining(['third-person-start', 'vague-why']))
    expect(voiceBreaks('The role question belongs in recruitment screening, and I can remove it if you’d like.', 'intake')).toContain('soft-offer')
    expect(voiceBreaks('OK. What would you like to study?', 'intake')).toContain('empty-opener')
    // The UX writing review of 2026-11-30.
    expect(voiceBreaks('Your survey contains 7 questions on system performance, workplace practices, and policy changes, plus an analysis of their wording. You name internal personnel and general users as the target group.', 'intake')).toContain('form-words')
    expect(voiceBreaks('What question type would you like for the format variations: open-ended, single-select, multi-select, or rating?', 'builder')).toContain('asks-the-type')
    expect(voiceBreaks('Added question 7 on a 7-point scale. I linked it to the dropoff objective.\n\nPlease review the new question in the study.', 'builder')).toContain('empty-closer')
  })

  // Structured replies (Tamy, 2026-12-02): answer first, then bold-labelled bullets when there is more than one thing to say.
  it('flag a wall of text and a buried answer, and pass a structured reply', () => {
    const wall = 'I reviewed your study and changed several things. Question 4 repeated question 2, so I removed it, and questions 7 and 8 asked about the same delivery moment, so I merged them into one question. I also lowered the follow-ups on question 12 from three to one, because the interview was running long, and that brings it closer to thirty minutes overall.'
    expect(voiceBreaks(wall, 'builder')).toContain('wall-of-text')
    expect(voiceBreaks('- **Question 4:** removed.\n- **Question 7:** merged.', 'builder')).toContain('buried-answer')
    const structured = 'I made three changes to shorten your interview.\n\n- **Question 4:** removed, because question 2 already asks why people subscribed.\n- **Questions 7 and 8:** merged into one question about delivery.\n- **Question 12:** follow-ups lowered from 3 to 1.\n\nNext, you could check whether question 9 still needs its scale labels.'
    expect(voiceBreaks(structured, 'builder')).toEqual([])
  })

  it('pass replies in the voice the prompt asks for', () => {
    for (const reply of [
      'I’ll write for agents who handled tickets last month, since they’ll remember the details.',
      'You’ve picked a moment people remember well, so I’ll keep the questions on their first week.',
      'I’ve renamed the study to Pantry Pal recipe finding.',
      'I read your survey and its seven questions. They pull in several directions, and one interview works best with a single focus.',
      'Since you need to know what to fix first, I’ll keep the questions on the delays that cost people the most.',
    ])
      expect(voiceBreaks(reply, 'intake'), reply).toEqual([])
    expect(voiceBreaks('I added question 4, open-ended, so people can explain which subscriptions they chose and why. Next, you could ask who paid for them.', 'builder')).toEqual([])
  })
})

describe('the New study chat keeps its reply formatting (Tamy, 2026-12-02)', () => {
  it('keeps bold and puts a mid-line bullet on its own line', async () => {
    const { plain } = await import('../ai/intakeAgent')
    expect(plain('I set this up for onboarding. - **Who:** new members. - **Topics:** why they stop.')).toBe('I set this up for onboarding.\n- **Who:** new members.\n- **Topics:** why they stop.')
    expect(plain('I set this up for onboarding. - Who: new members.')).toBe('I set this up for onboarding.\n- Who: new members.')
    expect(plain('Ages 18 - 25 are in.')).toBe('Ages 18 - 25 are in.')
  })
})

describe('dropping the next-step sentences keeps a list on its lines (Tamy, 2026-12-02)', () => {
  it('keeps each bullet on its own line', async () => {
    const { withoutNextStep } = await import('../intake/modeAsk')
    const reply = 'I set this up to find out why members stop.\n\n- **Who:** new members.\n- **Topics:** why they stop. Click Build study when you’re ready.'
    expect(withoutNextStep(reply)).toBe('I set this up to find out why members stop.\n\n- **Who:** new members.\n- **Topics:** why they stop.')
  })
})
