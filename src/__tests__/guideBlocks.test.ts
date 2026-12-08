import { describe, expect, it } from 'vitest'
import { readMessage, readGuideBlocks } from '../intake/system'

// The shape of Lev's discussion guide (2026-12-08), shortened: Q-numbered headings, a question, an "Objective:" note, and answers under the closing questions.
const GUIDE = `Snacks and chips in Mexico
Research goal
We want to understand how potato chip consumers in Mexico feel today, and how they would react to Sabritas chips with 40% less fat.
1. Current attitudes: what snacks they eat today and how they feel about chips.
2. Barriers and drivers: what keeps them away from chips and what keeps them buying.
3. The lower-fat idea: how they would feel about chips with 40% less fat and the same taste.
Welcome message
Hi! Thanks for taking the time to chat with us.
The conversation takes about 30 minutes.
Discussion guide
Q1. Getting to know you
To start, tell me a bit about yourself and what a normal day in your life looks like.
Objective: Get to know the person: who they live with and what their routine is. If the answer is very short, ask them to describe a weekday.
Q2. How you feel
How do you feel when you eat chips?
Objective: Understand the emotion around chips, whether enjoyment, craving, guilt or a mix.
Q3. Overall experience
Overall, how would you rate your experience with this interview?
Excellent
Good
Fair
Poor
Very poor
Q4. Future preference
If you took part in another study like this, which would you prefer?
An AI interviewer
A human interviewer
No preference`

describe('a discussion guide written as numbered headings', () => {
  it('reads each heading as one question, with its note as the guidance and its answers as options', () => {
    const { draft } = readMessage(GUIDE)
    expect(draft.questions.map((q) => q.text)).toEqual([
      'To start, tell me a bit about yourself and what a normal day in your life looks like.',
      'How do you feel when you eat chips?',
      'Overall, how would you rate your experience with this interview?',
      'If you took part in another study like this, which would you prefer?',
    ])
    expect(draft.questions.map((q) => q.label)).toEqual(['Getting to know you', 'How you feel', 'Overall experience', 'Future preference'])
    expect(draft.questions[0].context).toBe('Get to know the person: who they live with and what their routine is. If the answer is very short, ask them to describe a weekday.')
    expect(draft.questions[0].stated).toEqual(['label', 'aiContext'])
    expect(draft.questions[2]).toMatchObject({ kind: 'select-one', options: ['Excellent', 'Good', 'Fair', 'Poor', 'Very poor'] })
    expect(draft.questions[3]).toMatchObject({ kind: 'select-one', options: ['An AI interviewer', 'A human interviewer', 'No preference'] })
  })

  it('takes the numbered topics under the goal as the learning objectives, and ends the welcome at the next section', () => {
    const { draft } = readMessage(GUIDE)
    expect(draft.objectives).toHaveLength(3)
    expect(draft.objectives?.[0]).toMatch(/^Current attitudes/)
    expect(draft.welcome).toBe('Hi! Thanks for taking the time to chat with us.\nThe conversation takes about 30 minutes.')
  })

  it('leaves a plain numbered list of questions to the usual reader', () => {
    expect(readGuideBlocks('1. Why did you cancel?\n2. What would bring you back?')).toBeNull()
  })
})

describe('a length in the welcome message', () => {
  it('is what respondents are told, not a length the researcher asked for', async () => {
    const { statedMinutes } = await import('../intake/length')
    expect(statedMinutes(GUIDE)).toBeUndefined()
    expect(statedMinutes('I want a 30-minute interview.')).toBe(30)
  })
})
