import type { IntakeFile, IntakeMode, Proposal } from '../ai/intake'
import { applyAnswer, draftOf, nameFromGoal, nextAsk, parseQuestions, detectSettings, questionsWithoutOptions, readMessage, replyFor, withDefaultScales, type Ask, type Draft } from './system'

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
  const marked = (r: FlowResult, inferred?: boolean): FlowResult => (inferred ? { ...r, proposal: { ...r.proposal, inferredBrief: true } } : r)
  const finish = async (draft: Draft, note?: string): Promise<FlowResult> => {
    let d = mode === 'review' ? withDefaultScales(draft) : draft
    let ask = nextAsk(d, mode)
    // Auto mode, with the goal and audience known: one call proposes the options that are missing.
    if (!ask && mode === 'review') {
      const missing = questionsWithoutOptions(d)
      if (missing.length) {
        usedAi.push('options')
        const lists = await ai.options(missing.map((i) => ({ text: d.questions[i].text, kind: d.questions[i].kind })), d.goal, d.audience)
        d = { ...d, questions: d.questions.map((q, i) => (missing.includes(i) && lists[missing.indexOf(i)]?.length >= 2 ? { ...q, options: lists[missing.indexOf(i)] } : q)) }
        ask = nextAsk(d, mode)
      }
    }
    return { proposal: replyFor(d, ask, note), pending: ask, usedAi }
  }

  // The researcher answered something the system asked.
  if (previous && pending && !file) {
    const next = applyAnswer(draftOf(previous), pending, text)
    if (next) return marked(await finish(next), previous.inferredBrief)
    return marked({ proposal: replyFor(draftOf(previous), pending, 'I couldn’t use that.'), pending, usedAi }, previous.inferredBrief)
  }

  // Anything else once there is an understanding: a request for changes.
  if (previous) {
    usedAi.push('full')
    return marked({ proposal: await ai.full(text, file, previous), pending: null, usedAi }, true)
  }

  // The first message.
  const first = readMessage(text)
  let draft = first.draft
  let inferredBrief = false
  if (file) {
    if (file.text === undefined) {
      // Only the AI can read it (a PDF, or a file the app couldn't open).
      usedAi.push('full')
      return marked({ proposal: await ai.full(text, file, null), pending: null, usedAi }, true)
    }
    // The questions in the file are read by rules; the AI is asked only for what the file says the research is about.
    if (!draft.questions.length) draft = { ...draft, questions: parseQuestions(file.text) }
    draft = { ...draft, settings: { ...detectSettings(file.text), ...draft.settings } }
    // The AI has to read the document for the goal or the audience: one read fills in all that is still missing of goal, audience and name.
    if (!draft.goal || !draft.audience) {
      usedAi.push('document')
      inferredBrief = true
      const doc = await ai.fromDocument(file, first.note, { name: draft.name, goal: draft.goal, audience: draft.audience })
      const goal = draft.goal || doc.goal
      draft = { ...draft, goal, name: doc.name || draft.name || nameFromGoal(goal), audience: draft.audience || doc.audience }
    }
  }
  return marked(await finish(draft, first.note && !draft.goal ? `Thanks for the context on “${first.note.length > 60 ? `${first.note.slice(0, 57)}…` : first.note}”.` : undefined), inferredBrief)
}
