import { describe, expect, it } from 'vitest'
import { interpretRequest } from '../ai/offline'
import { seedActivity } from '../data/seed'

const activity = seedActivity() // 8 questions
const run = (text: string) => interpretRequest(text, activity).map(({ name, args }) => ({ name, args }))

describe('commands the assistant reads without AI', () => {
  it('adds a question: a topic, a full question, a type and options', () => {
    expect(run('add a question about delivery')).toEqual([{ name: 'add_question', args: { kind: 'open-end', text: 'What do you think about delivery?' } }])
    expect(run('Add a question: Why did you cancel')).toEqual([{ name: 'add_question', args: { kind: 'open-end', text: 'Why did you cancel?' } }])
    expect(run('please add a rating question about delivery speed')[0].args).toMatchObject({ kind: 'rating', text: 'What do you think about delivery speed?' })
    expect(run('add a single choice question about price with options cheap, fair, expensive')[0].args).toEqual({ kind: 'select-one', text: 'What do you think about price?', options: ['cheap', 'fair', 'expensive'] })
    expect(run('add a multiple choice question asking which meals you cook with options pasta, tacos')[0].args).toMatchObject({ kind: 'select-multiple', text: 'Which meals you cook?', options: ['pasta', 'tacos'] })
  })

  it('deletes and moves questions, by number or by first and last', () => {
    expect(run('delete question 3')).toEqual([{ name: 'delete_question', args: { number: 3 } }])
    expect(run('remove the last question')).toEqual([{ name: 'delete_question', args: { number: 8 } }])
    expect(run('move question 2 to position 5')).toEqual([{ name: 'move_question', args: { number: 2, to: 5 } }])
    expect(run('move question 4 up')).toEqual([{ name: 'move_question', args: { number: 4, to: 3 } }])
    expect(run('move question 1 to the end')).toEqual([{ name: 'move_question', args: { number: 1, to: 8 } }])
    expect(run('delete question 40')).toEqual([])
  })

  it('rewords a question, changes its type, its options and its follow-ups', () => {
    expect(run('change question 1 to How did you first hear about us')).toEqual([{ name: 'update_question', args: { number: 1, text: 'How did you first hear about us?' } }])
    expect(run('make question 2 an open question')).toEqual([{ name: 'change_question_type', args: { number: 2, kind: 'open-end' } }])
    expect(run('change question 3 to a ranking question')).toEqual([{ name: 'change_question_type', args: { number: 3, kind: 'ranking' } }])
    expect(run('set the options of question 4 to red, green and blue')).toEqual([{ name: 'update_question', args: { number: 4, options: ['red', 'green', 'blue'] } }])
    expect(run('set the follow-ups of question 1 to 3')).toEqual([{ name: 'update_question', args: { number: 1, follow_ups: 3 } }])
    expect(run('ask up to 2 follow-ups on question 6')).toEqual([{ name: 'update_question', args: { number: 6, follow_ups: 2 } }])
  })

  it('does not read a new wording that happens to name a type as a change of type', () => {
    expect(run('change question 2 to How would you rank these meal kits against each other')).toEqual([{ name: 'update_question', args: { number: 2, text: 'How would you rank these meal kits against each other?' } }])
  })

  it('changes the summary', () => {
    expect(run('change the audience to US adults who cancelled')).toEqual([{ name: 'update_summary', args: { audience_description: 'US adults who cancelled' } }])
    expect(run('set the research goal to learn why people cancel')[0].args).toEqual({ goal: 'learn why people cancel' })
    expect(run('rename the activity to Cancellation study')[0]).toBeUndefined()
    expect(run('change the name to Cancellation study')[0].args).toEqual({ name: 'Cancellation study' })
  })

  it('reads several commands in one request, numbering as the earlier ones leave things', () => {
    const calls = run('delete question 1\nmove question 7 to position 2; add a question about price')
    expect(calls.map((c) => c.name)).toEqual(['delete_question', 'move_question', 'add_question'])
    expect(calls[1].args).toEqual({ number: 7, to: 2 })
  })

  it('reads numbers written as words', () => {
    expect(run('move question three to position five')).toEqual([{ name: 'move_question', args: { number: 3, to: 5 } }])
    expect(run('delete the second question')).toEqual([{ name: 'delete_question', args: { number: 2 } }])
    expect(run('delete the first question')).toEqual([{ name: 'delete_question', args: { number: 1 } }])
    expect(run('set the follow-ups of question one to three')).toEqual([{ name: 'update_question', args: { number: 1, follow_ups: 3 } }])
    expect(run('change question four to How was your first order')).toEqual([{ name: 'update_question', args: { number: 4, text: 'How was your first order?' } }])
  })

  it('says nothing for what it does not know', () => {
    expect(run('make it more engaging')).toEqual([])
    expect(run('hello')).toEqual([])
  })
})
