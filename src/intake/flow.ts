import { MIN_OBJECTIVES, type BriefField } from '../types'
import type { IntakeFile, IntakeMode, Proposal } from '../ai/intake'
import { ruleNamed, applyAnswer, briefSource, extractMessages, missingBrief, draftOf, nameFromGoal, nextAsk, parseQuestions, detectSettings, languagesIn, applyOfflineChange, extractObjectives, placeholderOptions, questionsWithoutOptions, readDocumentBrief, readMessage, replyFor, withDefaultScales, type Ask, type Draft } from './system'

/** What the AI wrote and tags Inferred, in words: “the research goal and the learning objectives”. (The audience it reads is offered as a profile of the project instead, with no tag.) */
const BRIEF_NAMES: Record<BriefField, string> = { goal: 'the research goal', objectives: 'the learning objectives' }
export const briefNames = (fields: BriefField[]) => (fields.length > 1 ? `${fields.slice(0, -1).map((f) => BRIEF_NAMES[f]).join(', ')} and ${BRIEF_NAMES[fields[fields.length - 1]]}` : BRIEF_NAMES[fields[0]])

/** The AI calls the flow may make, handed in so the rules can be tested without them. Each is made only in the case named. */
export interface IntakeAi {
  /** A document the system can read as text, when the researcher's own words left the goal or the learning objectives open: one read for everything still missing of goal, objectives and name. */
  fromDocument: (file: IntakeFile, note: string, known: { name?: string; goal?: string; audience?: string; objectives?: string[] }) => Promise<{ name: string; goal: string; audience: string; objectives?: string[]; links?: (number | null)[] }>
  /** Auto mode, once everything else is known: answer options for the choice questions that came without any. */
  options: (items: { text: string; kind: Draft['questions'][number]['kind'] }[], goal: string, audience: string) => Promise<string[][]>
  /** A document the system cannot read (a PDF), or a free-form request for changes: the full AI understanding of the message. */
  full: (text: string, file: IntakeFile | null, previous: Proposal | null, questionsOnly?: boolean) => Promise<Proposal>
}

export interface FlowResult {
  proposal: Proposal
  /** What the system asked, if it asked something: the next answer is read as the answer to it. */
  pending: Ask | null
  /** Which AI calls were made (none when the rules were enough). */
  usedAi: ('document' | 'options' | 'full')[]
}

/** What the chat shows while a turn runs: which step the system is on, and the confirmation of the questions it read before it goes on to the goal. */
export type IntakePhase = 'reading-document' | 'reading-questions' | 'drafting-goal'
export interface Progress {
  phase: (phase: IntakePhase) => void
  /** The questions were read and nothing needs clarifying: said before the goal, audience and objectives are drafted, so the researcher can see they were understood. */
  confirm: (text: string) => void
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
/** The confirmation of the questions the system read, said before the goal is drafted. */
const readConfirmation = (n: number, fromFile: boolean) =>
  `I read ${fromFile ? 'your document' : n === 1 ? 'your question' : 'your questions'} and found ${n === 1 ? '1 question' : `${n} questions`}, and ${n === 1 ? 'it is' : 'they are'} clear.`

export async function advanceIntake({ text, file, previous, pending, mode }: Input, ai: IntakeAi, progress?: Progress): Promise<FlowResult> {
  const usedAi: FlowResult['usedAi'] = []
  /** The goal or the audience was written by the AI: the researcher is asked to confirm them. */
  const marked = (r: FlowResult, flags: Pick<Proposal, 'inferredBrief' | 'inferredFields' | 'languageConflict'> = {}): FlowResult => {
    const proposal = { ...r.proposal }
    if (flags.inferredBrief) {
      proposal.inferredBrief = true
      const fields = flags.inferredFields ?? (wrote.length ? wrote : undefined)
      if (fields && !proposal.inferredFields) proposal.inferredFields = fields
    }
    if (flags.languageConflict) proposal.languageConflict = true
    return { ...r, proposal }
  }
  let inferred = false
  let wrote: BriefField[] = []
  /** A model could not answer this turn: the others are not tried (it is the same service), the rules carry on. */
  let aiFailed = false
  const finish = async (draft: Draft, note?: string): Promise<FlowResult> => {
    let d = mode === 'review' ? withDefaultScales(draft) : draft
    // With the questions known (or a goal), the AI writes the goal and the learning objectives the researcher didn't give (one read, in Manual too: it is one of the few things Manual
    // uses it for), to be confirmed. If no model can, the chat asks for what is still missing.
    const tried = !!previous?.aiBriefTried
    // A question that can't be used as written (a rating with no scale, a choice with no options in Manual) is asked about first: the goal is drafted once the questions are understood.
    const formatAsk = nextAsk(d, mode, pending?.kind)
    const needsBrief = (!d.goal.trim() || !d.audience.trim() && !d.audienceSelection || (d.objectives?.length ?? 0) < MIN_OBJECTIVES) && (d.questions.length || d.goal.trim())
    if (needsBrief && !(formatAsk?.kind === 'scale' || formatAsk?.kind === 'options') && !usedAi.includes('document') && !aiFailed && !tried) {
      usedAi.push('document')
      if (d.questions.length) progress?.confirm(readConfirmation(d.questions.length, !!file))
      progress?.phase('drafting-goal')
      try {
        const missing = missingBrief(d)
        const read = await ai.fromDocument({ name: '', type: 'text/plain', text: briefSource(d, text) }, '', { name: d.name, goal: d.goal, audience: d.audienceSelection ? d.audience : '', objectives: d.objectives })
        const wroteObjectives = (d.objectives?.length ?? 0) < MIN_OBJECTIVES && (read.objectives?.length ?? 0) >= MIN_OBJECTIVES
        // Only what the AI really wrote is marked as written by it.
        wrote = missing.filter((k) => k !== 'objectives' || wroteObjectives)
        d = {
          ...d,
          goal: d.goal || read.goal,
          audience: d.audience || read.audience,
          // The AI's name suits the study better than the one the rules cut from the goal; a name the researcher or a document gave is kept.
          name: ruleNamed(d) ? read.name || d.name || nameFromGoal(read.goal) : d.name,
          // The objectives the AI wrote come with the objective each question serves; the researcher's own are left as they are.
          ...(wroteObjectives ? { objectives: read.objectives, questions: d.questions.map((q, i) => (q.objective || !read.links?.[i] ? q : { ...q, objective: read.links[i]! })) } : {}),
        }
        inferred = true
      } catch {
        // The chat asks for what is still missing.
        aiFailed = true
      }
    }
    let ask = nextAsk(d, mode, pending?.kind)
    // Auto mode, with the goal and audience known: one call proposes the options that are missing, suited to this study and audience. With no model to answer (or a list it
    // can't use), the standard list for the question, or placeholders to edit, stand in.
    if (!ask && mode === 'review') {
      const missing = questionsWithoutOptions(d)
      if (missing.length) {
        usedAi.push('options')
        let proposed: string[][] = []
        try {
          proposed = await ai.options(missing.map((i) => ({ text: d.questions[i].text, kind: d.questions[i].kind })), d.goal, d.audience)
        } catch {
          note = 'I filled in generic answer options: please edit them.'
        }
        const lists = new Map<number, string[]>(missing.map((i, n) => [i, proposed[n]?.length >= 2 ? proposed[n] : placeholderOptions(d.questions[i].text)]))
        d = { ...d, questions: d.questions.map((q, i) => (lists.has(i) ? { ...q, options: lists.get(i)! } : q)) }
        ask = nextAsk(d, mode, pending?.kind)
      }
    }
    const proposal = replyFor(d, ask, note)
    if (tried || usedAi.includes('document') || aiFailed) proposal.aiBriefTried = true
    if (inferred) {
      proposal.inferredBrief = true
      if (wrote.length) proposal.inferredFields = wrote
      // Auto mode doesn't stop to confirm what it inferred: it says so and goes on to the method.
      if (mode === 'review' && !ask) proposal.intro = `Thanks. I wrote ${briefNames(wrote.length ? wrote : ['goal', 'objectives'])} from your questions: you can review ${wrote.length === 1 ? 'it' : 'them'} in the activity’s Summary once it’s built.`
    }
    return { proposal, pending: ask, usedAi }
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
  progress?.phase(file ? 'reading-document' : messageQuestions.length ? 'reading-questions' : 'drafting-goal')
  if (file) {
    // Manual reads a document with the AI, which is one of the few things it uses it for: the questions in it, its welcome and goodbye messages (when it has them), and the
    // goal and audience it doesn't state itself. Auto reads a text document by rules first (the AI only for what is missing) and a PDF with the AI alone.
    let aiRead: Proposal | null = null
    if (mode !== 'review' || file.text === undefined) {
      usedAi.push('full')
      try {
        aiRead = await ai.full(text, file, null, true)
      } catch {
        aiFailed = true
      }
    }
    if (file.text === undefined) {
      // Only the AI can read it (a PDF, or a file the app couldn't open).
      if (!aiRead) return finish(draft, 'I couldn’t read this file: paste its questions here, or tell me what you want to learn.')
    } else {
      // The questions in the file are read by rules (the AI's reading, when there is one, replaces them below); the AI is asked only for what the file says the research is about.
      // A welcome or goodbye the document carries is the researcher's own: it is kept as written and left out of what is read as questions and goal.
      const fromFile = extractMessages(file.text)
      // The learning objectives a document lists under that heading are read by rules and left out of the text read as questions and goal.
      const listed = extractObjectives(fromFile.rest)
      const fileText = listed.rest
      if (listed.objectives.length && (draft.objectives?.length ?? 0) < MIN_OBJECTIVES) draft = { ...draft, objectives: listed.objectives }
      draft = { ...draft, ...(fromFile.welcome && !draft.welcome ? { welcome: fromFile.welcome } : {}), ...(fromFile.goodbye && !draft.goodbye ? { goodbye: fromFile.goodbye } : {}) }
      if (!draft.questions.length) draft = { ...draft, questions: parseQuestions(fileText) }
      draft = { ...draft, settings: { ...detectSettings(fileText), ...draft.settings } }
      // The goal, the audience and the name as the document states them are read by rules; the AI reads it only for what is still missing (one read), and when it can't the chat asks for it.
      if (!draft.goal || !draft.audience) {
        const read = readDocumentBrief(fileText, file.name)
        draft = { ...draft, goal: draft.goal || read.goal, audience: draft.audience || read.audience, name: draft.name || read.name }
      }
    }
    if (aiRead) {
      // What the AI found in the document: its questions, the welcome and goodbye the researcher wrote (a labelled one found by rules stays) and the goal, audience and objectives the document
      // itself states. What it doesn't state is drafted in the next step, so only that is marked as written by the AI.
      draft = {
        ...draft,
        questions: aiRead.questions.length ? aiRead.questions : draft.questions,
        ...(aiRead.welcome && !draft.welcome ? { welcome: aiRead.welcome } : {}),
        ...(aiRead.goodbye && !draft.goodbye ? { goodbye: aiRead.goodbye } : {}),
        goal: draft.goal || aiRead.goal,
        audience: draft.audience || aiRead.audience,
        // The AI's objectives are used only when the researcher gave none; its question links go with its questions (a list the researcher wrote is not relinked).
        ...((draft.objectives?.length ?? 0) < MIN_OBJECTIVES && (aiRead.objectives?.length ?? 0) >= MIN_OBJECTIVES ? { objectives: aiRead.objectives } : {}),
        // The AI's name suits the study better than the one the rules take from a heading or the file name.
        name: aiRead.name && aiRead.name !== 'New research activity' ? aiRead.name : draft.name,
        settings: { ...aiRead.settings, ...draft.settings },
      }
    }
    // What the document doesn't state is drafted now, in its own step: the questions were read (and are confirmed first), then the goal, the audience and the learning objectives. A question
    // that needs a detail (a scale, options) is asked about before this: `finish` drafts them once it is answered.
    const formatAsk = nextAsk(draft, mode, pending?.kind)
    if ((!draft.goal || !draft.audience || (draft.objectives?.length ?? 0) < MIN_OBJECTIVES) && (file.text !== undefined || draft.questions.length || draft.goal) && !aiFailed && !(formatAsk?.kind === 'scale' || formatAsk?.kind === 'options')) {
      usedAi.push('document')
      if (draft.questions.length) progress?.confirm(readConfirmation(draft.questions.length, true))
      progress?.phase('drafting-goal')
      try {
        const missing = missingBrief(draft)
        const doc = await ai.fromDocument(file.text !== undefined ? file : { name: file.name, type: file.type, text: briefSource(draft, text) }, first.note, { name: draft.name, goal: draft.goal, audience: draft.audience, objectives: draft.objectives })
        const wroteObjectives = (draft.objectives?.length ?? 0) < MIN_OBJECTIVES && (doc.objectives?.length ?? 0) >= MIN_OBJECTIVES
        inferredBrief = true
        wrote = missing.filter((k) => k !== 'objectives' || wroteObjectives)
        const goal = draft.goal || doc.goal
        draft = {
          ...draft,
          goal,
          name: doc.name || draft.name || nameFromGoal(goal),
          audience: draft.audience || doc.audience,
          ...(wroteObjectives ? { objectives: doc.objectives, questions: draft.questions.map((q, i) => (q.objective || !doc.links?.[i] ? q : { ...q, objective: doc.links[i]! })) } : {}),
        }
      } catch {
        // The chat asks for whatever the document did not say.
        aiFailed = true
      }
    }
  }
  // The default language: read from the document and from the questions in the message. One language sets it; more than one (or a language the app doesn't support) leaves it to the researcher.
  let languageConflict = false
  if (!draft.settings.language && (file || messageQuestions.length)) {
    const found = [...new Set([...(file?.text ? await languagesIn(file.text) : []), ...(await languagesIn(messageQuestions.length ? messageQuestions.map((q) => q.text).join('\n') : text))])]
    if (found.length === 1 && found[0] !== 'other') draft = { ...draft, settings: { ...draft.settings, language: { value: found[0], stated: true } } }
    // More than one language: Manual asks which is the default; Auto uses the project's.
    else if (found.length > 1 && mode !== 'review') languageConflict = true
  }
  return marked(await finish(draft, first.note && !draft.goal ? `Thanks for the context on “${first.note.length > 60 ? `${first.note.slice(0, 57)}…` : first.note}”.` : undefined), { inferredBrief, languageConflict })
}
