import { describe, expect, it } from 'vitest'
import { interpretRequest } from '../ai/offline'
import { seedActivity } from '../data/seed'

const activity = seedActivity() // 8 questions
const raw = (text: string) => interpretRequest(text, activity)
const run = (text: string) => raw(text).map(({ name, args }) => ({ name, args }))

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

  it('duplicates a question', () => {
    expect(run('duplicate question 2')).toEqual([{ name: 'duplicate_question', args: { number: 2 } }])
    expect(run('copy the last question')).toEqual([{ name: 'duplicate_question', args: { number: 8 } }])
    expect(run('duplicate the third question')).toEqual([{ name: 'duplicate_question', args: { number: 3 } }])
  })

  it('adds a choice with its exact words, at the end or at a position', () => {
    // Question 4 is "Which factor mattered most": its choices are the seed's.
    const options = activity.questions[3].options.filter(Boolean)
    expect(run('add the choice Other, please specify to question 4')).toEqual([{ name: 'update_question', args: { number: 4, options: [...options, 'Other, please specify'] } }])
    expect(run('add a choice “Cheap” to question 4 at position 1')).toEqual([{ name: 'update_question', args: { number: 4, options: ['Cheap', ...options] } }])
    expect(run('add the option Not applicable to question 4 as the first choice')[0].args).toMatchObject({ options: ['Not applicable', ...options] })
    expect(raw(`add the choice ${options[0].toUpperCase()} to question 4`)[0]).toMatchObject({ skip: true })
  })

  it('removes a choice by its words or its number, and says when it is not there', () => {
    const options = activity.questions[3].options.filter(Boolean)
    expect(run(`remove the choice ${options[1]} from question 4`)).toEqual([{ name: 'update_question', args: { number: 4, options: options.filter((_, i) => i !== 1) } }])
    expect(run('remove choice 1 from question 4')).toEqual([{ name: 'update_question', args: { number: 4, options: options.slice(1) } }])
    expect(raw('remove the choice Banana from question 4')[0]).toMatchObject({ skip: true })
  })

  it('reorders a choice, with the question named before or after', () => {
    const options = activity.questions[3].options.filter(Boolean)
    const toFront = [options[2], options[0], options[1], ...options.slice(3)]
    expect(run('move choice 3 to position 1 in question 4')).toEqual([{ name: 'update_question', args: { number: 4, options: toFront } }])
    expect(run('move choice 3 in question 4 to position 1')).toEqual([{ name: 'update_question', args: { number: 4, options: toFront } }])
    expect(run(`move the choice ${options[0]} to the end in question 4`)[0].args).toEqual({ number: 4, options: [...options.slice(1), options[0]] })
    expect(run('move choice 2 down in question 4')[0].args).toEqual({ number: 4, options: [options[0], options[2], options[1], ...options.slice(3)] })
  })

  it('turns question randomization on and off', () => {
    expect(run('turn on randomization')).toEqual([{ name: 'update_settings', args: { randomize_questions: true } }])
    expect(run('Turn off the question randomization')).toEqual([{ name: 'update_settings', args: { randomize_questions: false } }])
    expect(run('enable randomization')[0].args).toEqual({ randomize_questions: true })
    expect(run('randomize the questions')[0].args).toEqual({ randomize_questions: true })
    expect(run('stop randomizing the questions')[0].args).toEqual({ randomize_questions: false })
  })

  it('sets or adds to the context for AI', () => {
    expect(run('set the context for AI of question 1 to listen for the main reason')[0].args).toEqual({ number: 1, ai_context: 'Listen for the main reason.' })
    expect(run('add context for AI to question 1: probe for a concrete example')[0].args.number).toBe(1)
    const added = run('add context for AI to question 1: probe for a concrete example')[0].args.ai_context as string
    expect(added).toContain(activity.questions[0].aiContext.trim().replace(/[.]*$/, '.'))
    expect(added.endsWith('Probe for a concrete example.')).toBe(true)
  })

  it('edits the welcome and goodbye title and paragraph', () => {
    expect(run('change the welcome title to Hello there')).toEqual([{ name: 'update_summary', args: { welcome_title: 'Hello there' } }])
    expect(run('change the welcome header to Hi')[0].args).toEqual({ welcome_title: 'Hi' })
    expect(run('set the welcome message to Thanks for joining us')[0].args).toEqual({ welcome: 'Thanks for joining us' })
    expect(run('rewrite the welcome paragraph as Please answer honestly')[0].args).toEqual({ welcome: 'Please answer honestly' })
    expect(run('change the goodbye title to See you')[0].args).toEqual({ goodbye_title: 'See you' })
    expect(run('update the goodbye message to Thank you for your time')[0].args).toEqual({ goodbye: 'Thank you for your time' })
    const added = run('add Your answers stay confidential to the welcome message')[0].args.welcome as string
    expect(added.startsWith(activity.welcome!.trim())).toBe(true)
    expect(added.endsWith('Your answers stay confidential.')).toBe(true)
  })

  it('writes the welcome or goodbye message from the template', () => {
    const welcome = run('write the welcome message')
    expect(welcome).toHaveLength(1)
    expect(welcome[0].name).toBe('update_summary')
    expect(welcome[0].args.welcome_title).toBe('Welcome')
    expect(String(welcome[0].args.welcome)).toContain('an AI moderator will ask you')
    expect(run('rewrite the goodbye message from the template')[0].args.goodbye_title).toBe('Thank you')
    // With wording after it, it is a change to that wording, not a request for the template.
    expect(run('rewrite the welcome message as Thanks for joining')[0].args).toEqual({ welcome: 'Thanks for joining' })
  })

  it('says nothing for what it does not know', () => {
    expect(run('make it more engaging')).toEqual([])
    expect(run('hello')).toEqual([])
  })
})
