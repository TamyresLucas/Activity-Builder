import type { IntakeFile, IntakeMode, Proposal } from '../ai/intake'
import { standardOptions } from './templates'
import { applyAnswer, draftOf, nameFromGoal, nextAsk, parseQuestions, detectSettings, languagesIn, applyOfflineChange, placeholderOptions, questionsWithoutOptions, readDocumentBrief, readMessage, replyFor, withDefaultScales, type Ask, type Draft } from './system'

/** The AI calls the flow may make, handed in so the rules can be tested without them. Each is made only in the case named. */
export interface IntakeAi {
  /** A document the system can read as text, when the researcher's own words left the goal or the audience open: one read for everything still missing of goal, audience and name. */
  fromDocument: (file: IntakeFile, note: string, known: { name?: string; goal?: string; audience?: string }) => Promise<{ name: string; goal: string; audience: string }>
  /** Auto mode, once everything else is known: answer options for the choice questions that came without any. */
  options: (items: { text: string; kind: Draft['questions'][number]['kind'] }[], goal: string, audience: string) => Promise<string[][]>
  /** A document the system cannot read (a PDF), or a free-form request for changes: the full AI understanding of the message. */
  full: (text: string, file: IntakeFile | null, previous: Proposal | null) => Promise<Proposal>
}

export interface FlowResult {
  proposal: Proposal
  /** What the system asked, if it asked something: the next answer is read as the answer to it. */
  pending: Ask | null
  /** Which AI calls were made (none when the rules were enough). */
  usedAi: ('document' | 'options' | 'full')[]
}

interface Input {
  text: string
  file: IntakeFile | null
  previous: Proposal | null
  pending: Ask | null
  mode: IntakeMode
}

/**
 * One turn of the New activity chat. The rules read the message first; the AI is called only to read a document that doesn't say what the researcher is
 * trying to learn or who it is for (one read, for goal, audience and name together), to propose answer options in Auto mode, to read a PDF, and for free-form requests for changes. Everything else — asking for the goal and the
 * audience, the scale of a rating, the options of a choice, naming the activity, the per-question defaults — is the system, in the AI's voice.
 */
export async function advanceIntake({ text, file, previous, pending, mode }: Input, ai: IntakeAi): Promise<FlowResult> {
  const usedAi: FlowResult['usedAi'] = []
  /** The goal or the audience was written by the AI: the researcher is asked to confirm them. */
  const marked = (r: FlowResult, flags: Pick<Proposal, 'inferredBrief' | 'languageConflict'> = {}): FlowResult => {
    const proposal = { ...r.proposal }
    if (flags.inferredBrief) proposal.inferredBrief = true
    if (flags.languageConflict) proposal.languageConflict = true
    return { ...r, proposal }
  }
  const finish = async (draft: Draft, note?: string): Promise<FlowResult> => {
    let d = mode === 'review' ? withDefaultScales(draft) : draft
    let ask = nextAsk(d, mode)
    // Auto mode, with the goal and audience known: the options that are the same in every study (age, how often, yes or no …) are filled in by rules, and one call proposes the
    // ones that depend on the study (placeholders to edit when no model can answer).
    if (!ask && mode === 'review') {
      const missing = questionsWithoutOptions(d)
      if (missing.length) {
        const lists = new Map<number, string[]>()
        for (const i of missing) {
          const standard = standardOptions(d.questions[i].text)
          if (standard) lists.set(i, standard)
        }
        const asked = missing.filter((i) => !lists.has(i))
        if (asked.length) {
          usedAi.push('options')
          try {
            const proposed = await ai.options(asked.map((i) => ({ text: d.questions[i].text, kind: d.questions[i].kind })), d.goal, d.audience)
            asked.forEach((i, n) => {
              if (proposed[n]?.length >= 2) lists.set(i, proposed[n])
            })
          } catch {
            for (const i of asked) lists.set(i, placeholderOptions(d.questions[i].text))
            note = 'I filled in generic answer options: please edit them.'
          }
        }
        d = { ...d, questions: d.questions.map((q, i) => (lists.has(i) ? { ...q, options: lists.get(i)! } : q)) }
        ask = nextAsk(d, mode)
      }
    }
    return { proposal: replyFor(d, ask, note), pending: ask, usedAi }
  }

  // The researcher answered something the system asked.
  if (previous && pending && !file) {
    const next = applyAnswer(draftOf(previous), pending, text)
    if (next) return marked(await finish(next), previous)
    return marked({ proposal: replyFor(draftOf(previous), pending, 'I couldn’t use that.'), pending, usedAi }, previous)
  }

  // Anything else once there is an understanding: a request for changes.
  if (previous) {
    usedAi.push('full')
    try {
      return marked({ proposal: await ai.full(text, file, previous), pending: null, usedAi }, { inferredBrief: true })
    } catch {
      // No model can answer: the goal, audience and name can still be changed by rules.
      const changed = applyOfflineChange(draftOf(previous), text)
      if (changed) return marked(await finish(changed, 'Done.'), previous)
      return marked({ proposal: { ...previous, intro: 'I couldn’t make that change. I can change the goal, the audience or the name, for example “change the audience to US adults”.' }, pending: null, usedAi }, previous)
    }
  }

  // The first message.
  const first = readMessage(text)
  let draft = first.draft
  let inferredBrief = false
  const messageQuestions = draft.questions
  if (file) {
    if (file.text === undefined) {
      // Only the AI can read it (a PDF, or a file the app couldn't open).
      usedAi.push('full')
      try {
        return marked({ proposal: await ai.full(text, file, null), pending: null, usedAi }, { inferredBrief: true })
      } catch {
        return finish(draft, 'I couldn’t read this file: paste its questions here, or tell me what you want to learn.')
      }
    }
    // The questions in the file are read by rules; the AI is asked only for what the file says the research is about.
    if (!draft.questions.length) draft = { ...draft, questions: parseQuestions(file.text) }
    draft = { ...draft, settings: { ...detectSettings(file.text), ...draft.settings } }
    // The goal, the audience and the name as the document states them are read by rules; the AI reads it only for what is still missing (one read), and when it can't the chat asks for it.
    if (!draft.goal || !draft.audience) {
      const read = readDocumentBrief(file.text, file.name)
      draft = { ...draft, goal: draft.goal || read.goal, audience: draft.audience || read.audience, name: draft.name || read.name }
    }
    if (!draft.goal || !draft.audience) {
      usedAi.push('document')
      try {
        const doc = await ai.fromDocument(file, first.note, { name: draft.name, goal: draft.goal, audience: draft.audience })
        inferredBrief = true
        const goal = draft.goal || doc.goal
        draft = { ...draft, goal, name: doc.name || draft.name || nameFromGoal(goal), audience: draft.audience || doc.audience }
      } catch {
        // The chat asks for whatever the document did not say.
      }
    }
  }
  // The default language: read from the document and from the questions in the message. One language sets it; more than one (or a language the app doesn't support) leaves it to the researcher.
  let languageConflict = false
  if (!draft.settings.language && (file || messageQuestions.length)) {
    const found = [...new Set([...(file?.text ? await languagesIn(file.text) : []), ...(await languagesIn(messageQuestions.length ? messageQuestions.map((q) => q.text).join('\n') : text))])]
    if (found.length === 1 && found[0] !== 'other') draft = { ...draft, settings: { ...draft.settings, language: { value: found[0], stated: true } } }
    else if (found.length > 1) languageConflict = true
  }
  return marked(await finish(draft, first.note && !draft.goal ? `Thanks for the context on “${first.note.length > 60 ? `${first.note.slice(0, 57)}…` : first.note}”.` : undefined), { inferredBrief, languageConflict })
}
