import { describe, expect, it } from 'vitest'
import { parseQuestions, readLooksBroken } from '../intake/system'

/** The text PDF.js reads from a survey document laid out with "Question N" labels, lines wrapped mid-sentence and an analysis section with numbered headings (Tamy's live test, 2026-11-10). */
const DOCUMENT = "Ambiguous Survey Instrument\nSurvey Title: General Feedback and Performance Evaluation\nTarget Group: Internal Personnel / General Users\nPart 1: Survey Questionnaire\nQuestion 1\nHow satisfied are you with the system's processing speed and your manager's\ncommunication style?\nStrongly Agree\nAgree\nNeutral\nDisagree\nStrongly Disagree\nQuestion 2\nWhen interacting with the primary interface, how often do you utilize secondary\nprotocols?\nDaily\nAt home\nOccasionally\nNot applicable\nYes\nQuestion 3\nHave you stopped experiencing workflow interruptions during peak operational hours,\nor do you prefer the previous arrangement?\nYes\nNo \n\nQuestion 4\nWhich of the following elements most significantly impacts your output? (Select all that\napply)\nScreen contrast and ergonomics\nDepartmental morale\nPassword complexity requirements\nTuesday schedule alignment\nBrowser cache refresh rates\nQuestion 5\nRate the effectiveness of the recent policy updates:\n(Scale: 1 = Never, 5 = Extremely Satisfied)\n1\n2\n3\n4\n5\nQuestion 6\nDo you find that completing daily administrative tasks feels intuitive, or is training\ndocumentation insufficient?\nAlways\nSometimes\nNever\nQuestion 7\nPlease elaborate on why it did or did not meet your expectations during the transition\nperiod.\n[ Open Text Box ] \n\nPart 2: Structural Analysis & AI Intent Obstacles\nThis survey is constructed to prevent an AI or automated NLP parser from\nreverse-engineering the true research questions, target variables, or learning objectives. The\nbreakdown below details the specific failure points:\n1. Orthogonal Variable Conflation (Double-Barreled Prompts)\n\u25cf Observed in: Questions 1 and 6.\n\u25cf Mechanism: Questions bind two distinct and unrelated operational domains together\n(e.g., technical infrastructure performance vs. managerial interpersonal competence;\nUI usability vs. documentation quality).\n\u25cf AI Impact: Topic-modeling and latent semantic analysis fail to establish whether the\ntarget construct is human resource evaluation, software user experience, or IT\ninfrastructure stability.\n2. Unresolved Anaphoric References and Missing Context\n\u25cf Observed in: Questions 5 and 7.\n\u25cf Mechanism: The prompts employ demonstratives and pronouns (\"the recent policy\nupdates,\" \"it,\" \"the transition period\") without defining the antecedent anywhere in the\ndocument.\n"

describe('a document with "Question N" labels and wrapped lines', () => {
  const qs = parseQuestions(DOCUMENT)

  it('reads each question whole, with its options, and none of the headings', () => {
    expect(qs.map((q) => q.text)).toEqual([
      "How satisfied are you with the system's processing speed and your manager's communication style?",
      'When interacting with the primary interface, how often do you utilize secondary protocols?',
      'Have you stopped experiencing workflow interruptions during peak operational hours, or do you prefer the previous arrangement?',
      'Which of the following elements most significantly impacts your output? (Select all that apply)',
      'Rate the effectiveness of the recent policy updates:',
      'Do you find that completing daily administrative tasks feels intuitive, or is training documentation insufficient?',
      'Please elaborate on why it did or did not meet your expectations during the transition period.',
    ])
    expect(qs[1].options).toEqual(['Daily', 'At home', 'Occasionally', 'Not applicable', 'Yes'])
    expect(qs[2].options).toEqual(['Yes', 'No'])
    expect(qs[3].kind).toBe('select-multiple')
    // Answers listed with words, not numbers, make a choice question, so no label is lost (Megan's usability test, 2026-11-18; it was read as a 5-point rating that kept only its ends).
    expect(qs[0].kind).toBe('select-one')
    expect(qs[0].options).toEqual(['Strongly Agree', 'Agree', 'Neutral', 'Disagree', 'Strongly Disagree'])
    expect(qs[4].scale).toEqual({ max: 5, lowLabel: 'Never', highLabel: 'Extremely Satisfied' })
    expect(readLooksBroken(qs)).toBe(false)
  })

  it('tells a broken reading apart, so the AI reads the document instead', () => {
    expect(readLooksBroken([{ text: 'communication style?', kind: 'open-end' } as never])).toBe(true)
    expect(readLooksBroken([{ text: 'Orthogonal Variable Conflation (Double-Barreled Prompts)', kind: 'open-end' } as never])).toBe(true)
    expect(readLooksBroken([{ text: 'Do you prefer it?', kind: 'select-one', options: ['Yes', 'No', 'Question 4'] } as never])).toBe(true)
  })
})
