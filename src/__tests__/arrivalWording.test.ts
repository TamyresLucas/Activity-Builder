import { describe, expect, it, vi } from 'vitest'

vi.mock('../ai/askJson', () => ({ askJson: vi.fn() }))
import { askJson } from '../ai/askJson'
import { buildActivity, withMessagesFor } from '../ai/intake'
import { populateFromType } from '../ai/populate'
import { evaluate } from '../quality/evaluate'
import { localBriefNotes } from '../quality/brief'
import { goodbyeMessage } from '../messages'

// What I would answer as the model to the populate prompt, written naturally.
const ANSWER = { questions: [
  { text: 'Tell me about the last time you used one of the new campus facilities.', kind: 'open-end', label: 'Last visit', context: 'Listen for which facility, why they went and how it went; probe when the account stays general.', followUps: 2, objective: 1 },
  { text: 'Overall, how satisfied are you with the new library?', kind: 'rating', scale: { max: 5, lowLabel: 'Very dissatisfied', highLabel: 'Very satisfied' }, label: 'Library satisfaction', context: 'Listen for the reasons behind the rating; probe for a concrete example of what shaped it.', followUps: 0, objective: 1 },
  { text: 'Which of the new facilities have you used this semester?', kind: 'select-multiple', options: ['Library', 'Sports center', 'Study spaces', 'Student lounge'], label: 'Facilities used', context: 'Note which facilities are used so later questions can follow up on them.', followUps: 0, objective: 1 },
  { text: 'What do you like most about the facility you use most?', kind: 'open-end', label: 'Most liked', context: 'Listen for the specific features students value; probe for why they matter to them.', followUps: 2, objective: 2 },
  { text: 'What frustrates you when you use these facilities?', kind: 'open-end', label: 'Frustrations', context: 'Listen for concrete problems such as crowding, hours or equipment; probe for how often they happen.', followUps: 2, objective: 2 },
  { text: 'Which improvement would matter most to you?', kind: 'select-one', options: ['Longer opening hours', 'More seating', 'Better equipment', 'Quieter areas', 'Better technology'], label: 'Top improvement', context: 'Note the choice and probe for why it matters more than the others.', followUps: 0, objective: 3 },
  { text: 'What else should the university do to improve these facilities?', kind: 'open-end', label: 'Other ideas', context: 'Listen for new ideas not yet mentioned; probe for what problem each idea would solve.', followUps: 2, objective: 3 },
] }


const proposal: any = {
  name: 'Campus facilities satisfaction',
  goal: 'I want to understand how satisfied university students are with the new campus facilities, so the university can decide what to improve next.',
  audience: 'US undergraduate students who have used at least one of the new campus facilities this semester.',
  objectives: ['Understand how satisfied students are with each of the new facilities.', 'Identify what students like and dislike about the facilities.', 'Learn which improvements students would prioritize next.'],
  questions: [],
  settings: {},
  intro: '',
  outro: '',
  clarifications: [],
}

/** The pipeline as a model answering the prompts would run it: nothing on the builder page should need rewording when the researcher arrives. */
describe('what the researcher finds on arriving in the builder', () => {
  it('a blank study written by the AI has no note on the questions, options, scale, context, messages, goal or objectives', async () => {
    vi.mocked(askJson).mockResolvedValue(ANSWER as never)
    let a = buildActivity(proposal, 'ai-interview', 'P', { language: 'English', recordVideo: false } as any, 'as-written')
    a = { ...a, researchType: 'empathy' as any }
    a = withMessagesFor({ ...a, questions: await populateFromType(a) }, {})
    expect(evaluate(a).findings.map((f) => `${f.rule} ${f.target} ${f.summary}`)).toEqual([])
    expect(localBriefNotes(a)).toEqual({})
    // The satisfaction question's scale ends name satisfaction, not the default "Not likely / Very likely".
    expect(a.questions[1].rating).toMatchObject({ lowLabel: 'Very dissatisfied', highLabel: 'Very satisfied' })
    // The welcome says how the interview goes and the topic is whole; the goodbye reads as a sentence.
    expect(a.welcome).toContain('We start with open questions')
    expect(a.welcome).toContain('new campus facilities')
    expect(a.goodbye).toContain('Your answers will help us decide what to improve next.')
  })

  it('a rating the AI wrote without a scale gets the ends its wording suggests', async () => {
    vi.mocked(askJson).mockResolvedValue({ questions: [{ text: 'How satisfied are you with the new library?', kind: 'rating', label: 'Library', context: 'Listen for the reasons behind the rating and probe for an example.', followUps: 0, objective: 1 }] } as never)
    const a = buildActivity(proposal, 'ai-interview', 'P', { language: 'English', recordVideo: false } as any, 'as-written')
    const made = await populateFromType({ ...a, researchType: 'empathy' as any })
    expect(made[0].rating).toMatchObject({ lowLabel: 'Very dissatisfied', highLabel: 'Very satisfied' })
  })

  it('the goodbye takes its purpose from after the main clause, not from "to improve" inside it', () => {
    const base = buildActivity(proposal, 'ai-interview', 'P', undefined, 'as-written')
    expect(goodbyeMessage({ ...base, goal: 'Understand what students want to improve about the library.' }).body).toContain('Your answers will help us understand what students want to improve about the library.')
    expect(goodbyeMessage({ ...base, goal: 'Understand why subscribers cancel, to improve the box.' }).body).toContain('Your answers will help us improve the box.')
  })

  it('Auto mode gives a multiple-choice question a way out; Manual keeps the researcher’s list', () => {
    const q = { text: 'Which facilities have you used?', kind: 'select-multiple', options: ['Library', 'Sports center'] }
    const options = (mode: 'review' | 'as-written') => buildActivity({ ...proposal, questions: [q] }, 'ai-interview', 'P', undefined, mode).questions[0].options
    expect(options('review')).toEqual(['Library', 'Sports center', 'None of these'])
    expect(options('as-written')).toEqual(['Library', 'Sports center'])
  })
})

describe('a new study does not inherit the sample\'s changes (Tamy, 2026-12-08)', () => {
  it('has no recorded or waiting changes from the sample study', () => {
    const a = buildActivity(proposal, 'ai-interview', 'P', { language: 'English', recordVideo: false } as any, 'as-written')
    expect(a.improvements).toBeUndefined()
    expect(a.suggestedChanges).toBeUndefined()
  })
})
