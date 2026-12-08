import { describe, expect, it, vi, beforeAll, afterAll } from 'vitest'
import type { IntakeFile, Proposal } from '../ai/intake'
import { advanceIntake, type IntakeAi } from '../intake/flow'
import { SUPPORTED_COUNTRIES, replaceCountries, supportedCountryIn, supportedLanguageIn, unsupportedCountries, unsupportedFormat, unsupportedLanguage } from '../intake/guardrails'
import type { Ask } from '../intake/system'
import { FEATURES } from '../features'

// These test the choice of language, switched off while studies are English only (2026-11-17).
beforeAll(() => { FEATURES.otherLanguages = true })
afterAll(() => { FEATURES.otherLanguages = false })


const FRENCH = 'Je voudrais comprendre pourquoi les abonnés résilient leur abonnement au bout du premier mois et ce qui les ferait rester.'
const BRAZIL = 'I want to understand why subscribers in Brazil cancel our meal kit in the first month and what would keep them.'

/** An AI that fails the test if it is called: a guardrail uses rules only. */
const noAi = (): IntakeAi => ({
  fromDocument: vi.fn(async () => {
    throw new Error('the AI must not be called')
  }),
  options: vi.fn(async () => {
    throw new Error('the AI must not be called')
  }),
  full: vi.fn(async () => {
    throw new Error('the AI must not be called')
  }),
  clarify: vi.fn(async () => {
    throw new Error('the AI must not be called')
  }),
})

const doc = (name: string, text?: string): IntakeFile => ({ name, type: (name.split('.').pop() ?? '').toUpperCase(), ...(text === undefined ? {} : { text }) })

/** Plays the turns of a chat the way the hook does: each message answers what the system asked last, with everything said so far as context. */
async function chat(turns: { text: string; file?: IntakeFile }[], mode: 'as-written' | 'review', ai: IntakeAi = noAi()) {
  let previous: Proposal | null = null
  let pending: Ask | null = null
  let context = ''
  const log: { asked: string | undefined; intro: string; question?: string; choices?: string[]; used: string[] }[] = []
  for (const turn of turns) {
    context = `${context}\n${turn.text}`.trim()
    const r = await advanceIntake({ text: turn.text, file: turn.file ?? null, previous, pending, mode, context }, ai)
    previous = r.proposal
    pending = r.pending
    log.push({ asked: r.pending?.kind, intro: r.proposal.intro, question: r.pending?.clarification.question, choices: r.pending?.clarification.choices?.map((c) => c.label), used: r.usedAi })
  }
  return { proposal: previous!, log, ai }
}

describe('the rules the guardrails use', () => {
  it('finds the unsupported countries a text names, as whole capitalized words', () => {
    expect(unsupportedCountries('Subscribers in Brazil and Mexico, also the UK.')).toEqual(['Brazil', 'Mexico', 'UK'])
    expect(unsupportedCountries('US adults, USA, America and the United States.')).toEqual([])
    // Canada is not a market of the project, so it is unsupported too.
    expect(unsupportedCountries('Subscribers in Canada.')).toEqual(['Canada'])
    // Names that are also other words are left out, and so is a lowercase word.
    expect(unsupportedCountries('Georgia, Jordan, Chad and Turkey; brazil nuts and chile peppers.')).toEqual([])
    expect(unsupportedCountries('We sell in Germany, not Germanys.')).toEqual(['Germany'])
  })
  it('replaces them by the country chosen', () => {
    expect(replaceCountries('Subscribers in Brazil and Mexico.', ['Brazil', 'Mexico'], 'United States')).toBe('Subscribers in United States and United States.')
    expect(replaceCountries('The UK. Also U.K. is not matched as UK', ['UK'], 'United States')).toContain('The United States.')
  })
  it('understands which supported country an answer names', () => {
    expect(supportedCountryIn('United States')).toBe('United States')
    expect(supportedCountryIn('US')).toBe('United States')
    expect(supportedCountryIn('Yes, please')).toBe('United States')
    expect(supportedCountryIn('Canada')).toBeUndefined()
    expect(supportedCountryIn('Brazil')).toBeUndefined()
    // The supported countries are the project's markets (PROJECT_MARKET), not a list of their own.
    expect(SUPPORTED_COUNTRIES).toEqual(['United States'])
  })
  it('says which file types cannot be read', () => {
    expect(unsupportedFormat('questions.xlsx')).toBe('.xlsx')
    expect(unsupportedFormat('brief.PDF')).toBeNull()
    expect(unsupportedFormat('notes.docx')).toBeNull()
    expect(unsupportedFormat('notes.txt')).toBeNull()
    expect(unsupportedFormat('noextension')).toBe('')
  })
  it('names an unsupported language that is asked for or that the text is written in, and nothing for English or Spanish', async () => {
    expect(await unsupportedLanguage(FRENCH)).toEqual({ name: 'French', asked: false })
    expect(await unsupportedLanguage('Please write the study in German.')).toEqual({ name: 'German', asked: true })
    // Short English chat messages the detector misreads (it once read this one as French).
    for (const t of ['Can you suggest 5 interview questions first? Don’t add them yet.', 'Great, add the first three.', 'Which research method would you pick here, and why?'])
      expect(await unsupportedLanguage(t), t).toBeNull()
    expect(await unsupportedLanguage('I want to understand why subscribers cancel our meal kit in the first month.')).toBeNull()
    expect(await unsupportedLanguage('Quiero entender por qué los suscriptores cancelan nuestro kit de comidas en el primer mes.')).toBeNull()
    expect(await unsupportedLanguage('Pricing')).toBeNull()
    expect(supportedLanguageIn('Spanish')).toBe('es-ES')
    expect(supportedLanguageIn('English')).toBe('en-US')
    expect(supportedLanguageIn('French')).toBeUndefined()
  })
})

for (const mode of ['as-written', 'review'] as const) {
  describe(`the guardrails in the chat (${mode})`, () => {
    it('lets a supported case straight through, with no guardrail question', async () => {
      const { log } = await chat([{ text: 'I want to understand why subscribers in the United States cancel our meal kit in the first month and what would keep them.' }], mode)
      expect(['country', 'language', 'format']).not.toContain(log[0].asked)
    })

    it('names an unsupported country, asks one question with the supported ones as choices, and carries on with the one chosen', async () => {
      const ai = noAi()
      const { proposal, log } = await chat([{ text: BRAZIL }, { text: 'United States' }], mode, ai)
      expect(log[0].asked).toBe('country')
      expect(log[0].intro).toBe('Thanks for your message. Before I start, one thing to settle first.\n\nYour audience is in Brazil, but this project is set up for the United States.')
      expect(log[0].question).toBe('Which of these should I use?')
      expect(log[0].choices).toEqual(['United States', 'Add Brazil to the project'])
      expect(log[0].used).toEqual([])
      expect(log[1].asked).not.toBe('country')
      // The study is read as if the researcher had written Canada.
      expect(proposal.goal).toContain('United States')
      expect(proposal.goal).not.toContain('Brazil')
      expect(ai.fromDocument).not.toHaveBeenCalled()
      expect(proposal.guardrails?.country).toEqual({ to: 'United States', from: ['Brazil'] })
    })

    it('asks the same question again, plainly, when the answer is not one of the choices', async () => {
      const { log } = await chat([{ text: BRAZIL }, { text: 'Brazil' }], mode)
      expect(log[1].asked).toBe('country')
      expect(log[1].intro).toBe('This project is set up for the United States.')
      expect(log[1].choices).toEqual(['United States', 'Add Brazil to the project'])
    })

    it('keeps the named country as written when it is added to the project, and does not ask again', async () => {
      const { proposal, log } = await chat([{ text: BRAZIL }, { text: 'Add Brazil to the project' }, { text: 'Also people in Brazil' }], mode)
      expect(log.map((l) => l.asked === 'country')).toEqual([true, false, false])
      expect(proposal.goal).toContain('Brazil')
    })

    it('does not ask about the same country twice: a later mention is replaced without a question', async () => {
      const { log } = await chat([{ text: BRAZIL }, { text: 'Yes' }, { text: 'US adults and people in Brazil who subscribed this year' }], mode)
      expect(log.map((l) => l.asked === 'country')).toEqual([true, false, false])
    })

    it('names an unsupported language and asks which of English or Spanish to use; the answer is the study’s language', async () => {
      const { proposal, log } = await chat([{ text: FRENCH }, { text: 'Spanish' }], mode)
      expect(log[0].asked).toBe('language')
      expect(log[0].intro).toBe('Thanks for your message. Before I start, one thing to settle first.\n\n' + 'Your message looks like it’s in French, and I can write studies in English or Spanish.')
      expect(log[0].question).toBe('Which should I use?')
      expect(log[0].choices).toEqual(['English', 'Spanish'])
      expect(log[1].asked).not.toBe('language')
      expect(proposal.settings.language).toEqual({ value: 'es-ES', stated: true })
      expect(proposal.languageConflict).toBeUndefined()
      expect(proposal.guardrails?.language).toBe('es-ES')
    })

    it('does not ask about the language twice', async () => {
      const { log } = await chat([{ text: FRENCH }, { text: 'English' }, { text: `${FRENCH} Pour des adultes.` }], mode)
      expect(log.map((l) => l.asked === 'language')).toEqual([true, false, false])
    })

    it('says a file format cannot be read and asks for the questions in text or a supported file, with no choices', async () => {
      const { log } = await chat([{ text: '', file: doc('questions.xlsx') }], mode)
      expect(log[0].asked).toBe('format')
      expect(log[0].intro).toBe('I can’t read .xlsx files yet.')
      expect(log[0].question).toBe('Could you paste the questions here, or attach a PDF, Word or text file?')
      expect(log[0].choices).toBeUndefined()
      expect(log[0].used).toEqual([])
    })

    it('carries on from a pasted answer to the format question, as the first message', async () => {
      const { log, proposal } = await chat([{ text: '', file: doc('questions.xlsx') }, { text: '1. Why did you subscribe?\n2. What would make you stay?' }], mode)
      expect(log[1].asked).not.toBe('format')
      expect(proposal.questions.map((q) => q.text)).toEqual(['Why did you subscribe?', 'What would make you stay?'])
    })

    it('asks again when the file attached instead is not readable either', async () => {
      const { log } = await chat([{ text: '', file: doc('questions.xlsx') }, { text: '', file: doc('questions.xls') }], mode)
      expect(log.map((l) => l.asked)).toEqual(['format', 'format'])
      expect(log[1].intro).toBe('I can’t read .xls files yet.')
    })

    it('asks one problem at a time, in order: the format, then the language, then the country', async () => {
      const { log } = await chat([{ text: '', file: doc('questions.xlsx') }, { text: `${FRENCH} Pour des adultes au Brazil. Subscribers in Brazil.` }, { text: 'English' }, { text: 'United States' }], mode)
      expect(log.slice(0, 4).map((l) => l.asked)).toEqual(['format', 'language', 'country', expect.not.stringMatching(/format|language|country/)])
    })

    it('does not spend an AI call on any guardrail', async () => {
      // The question itself is rules only; what follows the answer is the usual intake.
      const { ai, log } = await chat([{ text: BRAZIL }], mode)
      expect(log[0].asked).toBe('country')
      expect(ai.clarify).not.toHaveBeenCalled()
      expect(ai.full).not.toHaveBeenCalled()
      expect(ai.fromDocument).not.toHaveBeenCalled()
    })
  })
}

describe('guardLeadIn', () => {
  it('thanks for a discussion guide, says back a request to keep its guidance, and says why it asks first', async () => {
    const { guardLeadIn } = await import('../intake/guardrails')
    const file = { name: 'Sabritas_discussion_guide_v4.docx', type: 'DOCX', text: 'Snacks and chips in Mexico' }
    expect(guardLeadIn('build my study, but ensure the study has the guidance for each open end as written in the docx', file as never)).toBe(
      'Thanks for your discussion guide. I’ll keep the guidance you wrote for each question as it is. Before I go through it, one thing to settle first.',
    )
    expect(guardLeadIn('', { name: 'brief.pdf', type: 'PDF', text: 'Goal' } as never)).toBe('Thanks for your file. Before I go through it, one thing to settle first.')
  })
})

describe('the reply after a guardrail answer acknowledges it (Tamy, 2026-12-08)', () => {
  it('passes the acknowledgement of the country picked to the assistant', async () => {
    const seen: (string | undefined)[] = []
    const agent = vi.fn(async (turn: { acknowledge?: string; previous: Proposal | null }) => {
      seen.push(turn.acknowledge)
      throw new Error('stop here')
    })
    const ai = { ...noAi(), agent } as unknown as IntakeAi
    const first = await advanceIntake({ text: BRAZIL, file: null, previous: null, pending: null, mode: 'review', context: BRAZIL }, ai)
    await expect(advanceIntake({ text: 'Add Brazil to the project', file: null, previous: first.proposal, pending: first.pending, mode: 'review', context: BRAZIL }, ai)).rejects.toThrow('stop here')
    await expect(advanceIntake({ text: 'United States', file: null, previous: first.proposal, pending: first.pending, mode: 'review', context: BRAZIL }, ai)).rejects.toThrow('stop here')
    expect(seen).toEqual(['Thanks, I’ve added Brazil to the project.', 'Thanks, I’ll set it up for the United States.'])
  })

  it('opens the first reply to a file with thanks when nothing was asked before it', async () => {
    const { firstThanks } = await import('../ai/intakeAgent')
    expect(firstThanks({ acknowledge: 'Thanks, I’ve added Mexico to the project.', attached: 'guide.docx' })).toBe('Thanks, I’ve added Mexico to the project.')
    expect(firstThanks({ attached: 'Sabritas_discussion_guide.docx', files: [] })).toBe('Thanks for your discussion guide.')
    expect(firstThanks({ attached: 'brief.pdf', files: [{ name: 'brief.pdf', text: 'Goal' } as never] })).toBe('Thanks for sharing that.')
  })
})
