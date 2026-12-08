import { MIN_OBJECTIVES, type BriefField } from '../types'
import { FEATURES } from '../features'
import { UNSUPPORTED_FORMAT_MESSAGE, planText, type Clarification, type ConverseResult, type IntakeFile, type IntakeFormat, type IntakeMode, type Proposal } from '../ai/intake'
import { stepFor } from './converse'
import { writtenBy } from './written'
import { leavesItToTheAi, readReply } from './reply'
import { skipsQuestions } from './skip'
import { statesWhatToLearn } from './learningStated'
import { LANGUAGES } from '../options'
import { addedCountryIn, guardAsk, isGuardAsk, languageEither, replaceCountries, supportedCountryIn, supportedEither, supportedLanguageIn, type GuardMemory } from './guardrails'
import { lengthPushback } from './length'
import { isQuestionList } from './questionList'
import { NONE_OF_THE_ABOVE, objectivesPicked, OBJECTIVES_QUESTION, readLooksBroken, emptyDraft, ruleNamed, briefSource, extractMessages, missingBrief, draftOf, nameFromGoal, nextAsk, parseQuestions, detectSettings, languageFrom, languagesIn, applyOfflineChange, extractObjectives, placeholderOptions, questionsWithoutOptions, readDocumentBrief, readMessage, replyFor, withDefaultScales, type Ask, type Draft } from './system'

/** What the AI wrote and tags Inferred, in words: “the research goal and the learning objectives”. */
const BRIEF_NAMES: Record<BriefField, string> = { goal: 'the research goal', objectives: 'the learning objectives', audience: 'the audience profile' }
export const briefNames = (fields: BriefField[]) => (fields.length > 1 ? `${fields.slice(0, -1).map((f) => BRIEF_NAMES[f]).join(', ')} and ${BRIEF_NAMES[fields[fields.length - 1]]}` : BRIEF_NAMES[fields[0]])

/** The AI calls the flow may make, handed in so the rules can be tested without them. Each is made only in the case named. */
export interface IntakeAi {
  /** A document the system can read as text, when the researcher's own words left the goal or the learning objectives open: one read for everything still missing of goal, objectives and name. */
  fromDocument: (file: IntakeFile, note: string, known: { name?: string; goal?: string; audience?: string; objectives?: string[] }) => Promise<{ name: string; goal: string; audience: string; objectives?: string[]; links?: (number | null)[]; inferred?: BriefField[] }>
  /** Auto mode, once everything else is known: answer options for the choice questions that came without any. */
  options: (items: { text: string; kind: Draft['questions'][number]['kind'] }[], goal: string, audience: string) => Promise<string[][]>
  /**
   * A message that says too little to draft the research goal, the audience profile and the learning objectives (no goal, no questions): whether what the researcher has said so far is enough, or the one
   * question to ask next. Not given in tests that must manage alone; when no model answers the chat asks for the goal and the audience in its usual order.
   */
  clarify?: (context: string, asked: number) => Promise<{ enough: boolean; question?: string; reason?: string; choices?: Clarification['choices']; format?: IntakeFormat }>
  /**
   * A reply to a pending ask the rules could not use: whether it talks to the assistant (a question, ideas, doubt; the reply is shown and the ask stays) or answers in words that point back at the
   * conversation (the message made to stand on its own). Not given in tests that must manage alone; with no model the chat says it couldn't use the reply, as before.
   */
  converse?: (text: string, details: { step: string; plan: string }) => Promise<ConverseResult>
  /**
   * The intake agent (`src/ai/intakeAgent.ts`): every typed turn after the guardrails that the rules do not read first (see `advanceIntake`), when given. It throws when no model answers, and the rules flow
   * below takes the turn. A message with a file still goes to the document reading below.
   */
  agent?: (turn: { text: string; previous: Proposal | null; pending: Ask | null; mode: IntakeMode; source: string; seed?: boolean; objectivesTaken?: boolean; attached?: string; skip?: boolean; acknowledge?: string }) => Promise<{ proposal: Proposal; pending: Ask | null }>
  /** A document the system cannot read (a PDF), or a free-form request for changes: the full AI understanding of the message. */
  full: (text: string, file: IntakeFile | null, previous: Proposal | null, questionsOnly?: boolean) => Promise<Proposal>
}

export interface FlowResult {
  proposal: Proposal
  /** What the system asked, if it asked something: the next answer is read as the answer to it. */
  pending: Ask | null
  /** Which AI calls were made (none when the rules were enough). */
  usedAi: ('document' | 'options' | 'full' | 'clarify' | 'converse' | 'agent')[]
}

/** What the chat shows while a turn runs: which step the system is on, and the confirmation of the questions it read before it goes on to the goal. */
/** `clarifying`: the AI decides whether what was said is enough, or the one question to ask next (the status says so instead of "Drafting your research goal", Tamy 2026-11-05). */
export type IntakePhase = 'reading-document' | 'reading-questions' | 'clarifying' | 'drafting-goal' | 'checking-questions'
export interface Progress {
  phase: (phase: IntakePhase) => void
  /** The questions were read and nothing needs clarifying: shown while the goal, audience and objectives are drafted (the status line), then opens the reply, so the researcher can see they were understood. */
  confirm: (text: string) => void
}

interface Input {
  text: string
  file: IntakeFile | null
  previous: Proposal | null
  pending: Ask | null
  mode: IntakeMode
  /** Everything the researcher has said so far (the messages and the text of a file), for deciding whether it is enough to draft the brief. */
  context?: string
  /** What the brief is written from: the researcher's turns, each answer to a clarifying question preceded by the question as an "Assistant asked:" line (see `briefWithTurn`). */
  briefContext?: string
  /** `intake-conversation` already read this message as an answer (see `useIntake`): it is not asked again when the rules cannot use it. */
  conversed?: boolean
  /** The message comes with the answer to "improve it, or build it as written?": the agent reads the questions in it by rules first, word for word. */
  seed?: boolean
  /** The learning objectives ticked when the message was typed while they were offered (all of them unless the researcher unticked some). */
  ticked?: string[]
  /** How to treat what they brought is still to be chosen, so the review of their questions comes before the build: a length their questions run over is part of that review
   *  (`PlanFit.cut`), not a question of its own (Tamy, 2026-11-28). */
  reviewAhead?: boolean
  /** The researcher asked to stop the questions, in this message or earlier (`skipsQuestions`): nothing more is asked and the AI fills in the rest. Set by `advanceIntake`. */
  skip?: boolean
}

/**
 * A message typed while the learning objectives are offered, which the rules can't read as the pick: the ones ticked are taken as the researcher's pick (user, 2026-11-09: no need to click Use the
 * selected after a written answer), with the objective each question served put back. The assistant then takes the message and is told so; a message that rejects them gets different ones from it,
 * offered again to pick, like None of the above. Null when nothing is offered or nothing is ticked.
 */
export function takeTicked(previous: Proposal, ticked: string[] | undefined): Proposal | null {
  const offered = previous.suggested?.objectives ?? []
  const picked = (ticked ?? offered).filter((o) => offered.includes(o))
  if (!picked.length) return null
  const links = previous.suggested?.links ?? []
  const questions = previous.questions.map((q, i) => {
    if (q.objective) return q
    const from = links[i]
    const at = from ? picked.indexOf(offered[from - 1]) : -1
    return at < 0 ? q : { ...q, objective: at + 1 }
  })
  const { suggested: _offer, ...rest } = previous
  return { ...rest, objectives: picked, objectivesPicked: true, questions }
}

/**
 * The text the goal, the audience and the learning objectives are written from: the researcher's messages in order, and before each answer to a clarifying question that question as an
 * "Assistant asked:" line, so a short answer ("Not sure") keeps its meaning. Kept apart from what the AI's answers are checked against: the researcher's own words only.
 */
export function briefWithTurn(brief: string, asked: string | undefined, text: string, fileText?: string): string {
  const turn = [asked ? `Assistant asked: ${asked.trim()}` : '', text.trim(), fileText?.trim() ?? ''].filter(Boolean).join('\n')
  return [brief.trim(), turn].filter(Boolean).join('\n\n')
}

/**
 * One turn of the New activity chat. The rules read the message first; the AI is called only to read a document that doesn't say what the researcher is
 * trying to learn or who it is for (one read, for goal, audience and name together), to propose answer options in Auto mode, to read a PDF, and for free-form requests for changes. Everything else — asking for the goal and the
 * audience, the scale of a rating, the options of a choice, naming the activity, the per-question defaults — is the system, in the AI's voice.
 */
/** Words compared without case, punctuation or spacing. */
const norm = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

/** The question that offers drafted learning objectives as checkboxes (one or more), or the researcher's own typed; "None of the above" asks for different ones. */
const objectivesAsk = (objectives: string[], intro = 'I’ve drafted your research goal from what you brought.'): Ask => ({
  kind: 'objectives',
  intro,
  clarification: { question: OBJECTIVES_QUESTION, multiple: true, choices: objectives.map((label) => ({ label })) },
})

/** Told to the model with what the researcher brought, so a list of questions is read as the material of an AI Interview, not as a request for a survey. */
const BROUGHT_NOTE = 'The researcher brought questions or a file to run as an AI Interview. Judge whether, with them, you can write the goal, the audience and the objectives; ask about what is missing. Never name the kind of document they brought (survey, questionnaire, list, file) in what you ask or in the choices.'

/** What the model may still tack on to a question about what was brought (" about this survey"): the question must read for any document or list of questions. */
const withoutDocumentName = (text: string) => text.replace(/\s+(?:about|in|from|of|for)\s+(?:this|the|your|that)\s+(?:survey|questionnaire|document|file|list(?: of questions)?|form|study)\b(?=\s*[?.!]?$)/i, '')

/** Told to the model when what was brought leaves the research goal open, so it asks what they want to learn, with choices. */
const GOAL_NOT_STATED = 'What they brought does not say what they want to learn or why it matters: ask about that, offering likely answers as choices.'

/** The most questions the AI asks about a message that says too little before it drafts from what it has. */
const MAX_CLARIFY_ROUNDS = 3

/** The confirmation of the questions the system read, said before the goal is drafted. */
const readConfirmation = (n: number, fromFile: boolean) =>
  `I read ${n === 1 ? 'your question' : `all ${n} of your questions`}${fromFile ? ' in your document' : ''} and ${n === 1 ? 'it is' : 'they are'} clear.`

async function advanceCore(input: Input, ai: IntakeAi, progress?: Progress): Promise<FlowResult> {
  // After a message that said another format, or not research, the next message is a new request: the earlier one is left behind and all the clarifying questions are available again.
  const fresh = input.pending?.kind === 'unsupported'
  const { text, file, mode } = input
  const previous = fresh ? null : input.previous
  const pending = fresh ? null : input.pending
  const context = fresh ? undefined : input.context
  const briefContext = fresh ? undefined : input.briefContext
  const usedAi: FlowResult['usedAi'] = []
  /** The goal or the audience was written by the AI: the researcher is asked to confirm them. */
  const marked = (r: FlowResult, flags: Pick<Proposal, 'inferredBrief' | 'inferredFields' | 'inferredAudience' | 'languageConflict'> = {}): FlowResult => {
    const proposal = { ...r.proposal }
    if (flags.inferredAudience) proposal.inferredAudience = true
    if (flags.inferredBrief) {
      proposal.inferredBrief = true
      const fields = flags.inferredFields ?? (wrote.length ? wrote : undefined)
      if (fields) proposal.inferredFields = [...new Set([...(proposal.inferredFields ?? []), ...fields])]
    }
    if (flags.languageConflict) proposal.languageConflict = true
    return { ...r, proposal }
  }
  let inferred = false
  /** The AI wrote the audience profile (the researcher gave none): the chat tags it Inferred. */
  let audienceWritten = false
  let wrote: BriefField[] = []
  /** The AI wrote the learning objectives while reading the document (whatever its own inferred list says): the researcher is asked to pick them. */
  let objectivesFromAi = false
  /** A model could not answer this turn: the others are not tried (it is the same service), the rules carry on. */
  let aiFailed = false
  /** Everything said while the AI asked clarifying questions: what the goal, the audience and the objectives are written from when there are no questions to write them from. */
  let briefText: string | undefined
  const finish = async (draft: Draft, note?: string): Promise<FlowResult> => {
    let d = mode === 'review' ? withDefaultScales(draft) : draft
    // The objectives the researcher picked from the AI's draft take back the objective each question served.
    const drafted = previous?.suggested
    if (drafted?.objectives && drafted.links && d.objectives?.length && d.questions.some((q) => !q.objective)) {
      // The picked ones are read as a list (a closing full stop is dropped), so they are compared without it.
      // A link the model numbered past the drafted list points at nothing: that question keeps no objective instead of failing the whole turn.
      const same = (t: string) => t.replace(/[.;]+$/, '').trim().toLowerCase()
      const picked = d.objectives.map(same)
      d = { ...d, questions: d.questions.map((q, i) => { const from = drafted.links![i]; const target = from ? drafted.objectives![from - 1] : undefined; const at = target ? picked.indexOf(same(target)) : -1; return q.objective || at < 0 ? q : { ...q, objective: at + 1 } }) }
    }
    // Objectives picked from the AI's draft are still its wording: they are not reviewed again when the study is built (user, 2026-11-09).
    if (drafted?.objectives?.length && d.objectives?.length) {
      const offered = drafted.objectives.map((o) => o.replace(/[.;]+$/, '').trim().toLowerCase())
      d = { ...d, objectivesPicked: d.objectives.every((o) => offered.includes(o.replace(/[.;]+$/, '').trim().toLowerCase())) }
    } else if (d.objectivesPicked && (d.objectives ?? []).join('\n') !== (previous?.objectives ?? []).join('\n')) d = { ...d, objectivesPicked: false }
    // With the questions known (or a goal), the AI writes the goal and the learning objectives the researcher didn't give (one read, in Manual too: it is one of the few things Manual
    // uses it for), to be confirmed. If no model can, the chat asks for what is still missing.
    const tried = !!previous?.aiBriefTried
    // A question that can't be used as written (a rating with no scale, a choice with no options in Manual) is asked about first: the goal is drafted once the questions are understood.
    const formatAsk = nextAsk(d, mode, pending?.kind)
    let briefMissing: BriefField[] = []
    const needsBrief = (!d.goal.trim() || !d.audience.trim() && !d.audienceSelection || (d.objectives?.length ?? 0) < MIN_OBJECTIVES) && (d.questions.length || d.goal.trim() || briefText)
    if (needsBrief && !(formatAsk?.kind === 'scale' || formatAsk?.kind === 'options' || formatAsk?.kind === 'perspective') && !usedAi.includes('document') && !aiFailed && !tried) {
      usedAi.push('document')
      if (d.questions.length) progress?.confirm(readConfirmation(d.questions.length, !!file))
      progress?.phase('drafting-goal')
      try {
        const missing = missingBrief(d)
        briefMissing = missing
        const read = await ai.fromDocument({ name: '', type: 'text/plain', text: briefSource(d, briefText ?? text) }, '', { name: d.name, goal: d.goal, audience: d.audienceSelection ? d.audience : '', objectives: d.objectives })
        const wroteObjectives = (d.objectives?.length ?? 0) < MIN_OBJECTIVES && (read.objectives?.length ?? 0) >= MIN_OBJECTIVES
        // Only what the AI really wrote, and says it worked out itself, is marked as written by it.
        const by = writtenBy(read.inferred, missing, wroteObjectives, !d.audience.trim() && !d.audienceSelection, !!read.audience.trim())
        if (by.audienceWritten) audienceWritten = true
        wrote = [...new Set([...wrote, ...by.wrote])]
        d = {
          ...d,
          goal: d.goal || read.goal,
          audience: d.audience || read.audience,
          // The AI's name suits the study better than the one the rules cut from the goal; a name the researcher or a document gave is kept.
          name: ruleNamed(d) ? read.name || d.name || nameFromGoal(read.goal) : d.name,
          // The objectives the AI wrote come with the objective each question serves; the researcher's own are left as they are.
          ...(wroteObjectives ? { objectives: read.objectives, questions: d.questions.map((q, i) => (q.objective || !read.links?.[i] ? q : { ...q, objective: read.links[i]! })) } : {}),
        }
        inferred = by.any
      } catch {
        // The chat asks for what is still missing.
        aiFailed = true
      }
    }
    // The research goal is inferred first and shown in the study plan (tagged Inferred); the learning objectives the document does not clearly state are not written for the researcher: the AI's draft
    // is offered as checkboxes to pick from (or they type their own), and what they pick is theirs (user, 2026-11-04). The objective each question served is kept to put back when the objectives picked are
    // the ones drafted. For what they brought (questions or a file) and for a description the AI asked about first (clarifying questions).
    let suggested = previous?.suggested
    // Not when the researcher's own words already say what they want to learn, nor once they asked to skip the questions (Zolin and Tamy, 2026-11-16).
    const learningStated = statesWhatToLearn([context, text, file?.text, briefText].filter(Boolean).join('\n'))
    if (FEATURES.askObjectives && !input.skip && !learningStated && (!!file || d.questions.length > 0 || !!briefText) && (wrote.includes('objectives') || briefMissing.includes('objectives') || objectivesFromAi)) {
      // What the AI wrote counts as drafted, whatever its own inferred list says.
      const objectivesWrote = (d.objectives?.length ?? 0) >= MIN_OBJECTIVES
      if (objectivesWrote) {
        suggested = { objectives: d.objectives, links: d.questions.map((q) => q.objective ?? null) }
        d = { ...d, objectives: undefined, questions: d.questions.map((q) => ({ ...q, objective: undefined })) }
        wrote = wrote.filter((f) => f !== 'objectives')
        inferred = wrote.length > 0
      }
    }
    let ask = nextAsk(d, mode, pending?.kind)
    // Whichever the path (Improve it too, which otherwise asks nothing), the drafted objectives are what the researcher is asked about while there are none in the plan.
    if (suggested?.objectives?.length && (d.objectives?.length ?? 0) < MIN_OBJECTIVES && (!ask || ask.kind === 'objectives')) ask = { ...(ask ?? objectivesAsk(suggested.objectives)), ...objectivesAsk(suggested.objectives) }
    // What was brought (a document, questions) doesn't say what the study is for: the goal is asked through the AI's clarifying question, with likely answers to pick from, instead of the bare
    // "What are you trying to learn" (Tamy, 2026-11-05). The rounds are capped as for any clarifying question; with no model the plain question stays.
    if (ask?.kind === 'goal' && (!!file || d.questions.length > 0 || !!briefText)) {
      const said = [(context ?? text).trim(), GOAL_NOT_STATED].filter(Boolean).join('\n')
      const asked = await clarifyTurn(d, said, pending?.kind === 'clarify' ? (pending.rounds ?? 1) : 0)
      if (asked) return asked
    }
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
          note = 'I filled in standard answer options. You can edit them.'
        }
        const lists = new Map<number, string[]>(missing.map((i, n) => [i, proposed[n]?.length >= 2 ? proposed[n] : placeholderOptions(d.questions[i].text)]))
        d = { ...d, questions: d.questions.map((q, i) => (lists.has(i) ? { ...q, options: lists.get(i)! } : q)) }
        ask = nextAsk(d, mode, pending?.kind)
      }
    }
    const proposal = replyFor(d, ask, note)
    if (suggested && ask) proposal.suggested = suggested
    if (tried || usedAi.includes('document') || aiFailed) proposal.aiBriefTried = true
    if (audienceWritten) proposal.inferredAudience = true
    if (inferred) {
      proposal.inferredBrief = true
      if (wrote.length) proposal.inferredFields = wrote
    }
    // Auto mode doesn't stop to confirm the goal, the audience or the objectives (they are in the Summary once the study is built): it says how it read the questions, which the researcher can
    // still correct, and goes on to the method.
    if (mode === 'review' && !ask && d.questions.length) {
      const open = d.questions.filter((q) => q.kind === 'open-end').length
      proposal.intro = `I found ${d.questions.length === 1 ? '1 question' : `${d.questions.length} questions`}: ${open} open-ended and ${d.questions.length - open} closed-ended.`
      // The closing invitation to correct is the intro's; a note (generic options were filled in) stays.
      proposal.outro = note ?? ''
    }
    return { proposal, pending: ask, usedAi }
  }

  /**
   * A first message with no goal and no questions, or the answer to the AI's last clarifying question: the AI decides whether it has enough to draft the brief. Returns the next question, or null
   * once it has enough (or cannot ask: `finish` then drafts from what was said, or the chat asks in its usual order).
   */
  const clarifyTurn = async (d: Draft, said: string, rounds: number): Promise<FlowResult | null> => {
    if (!ai.clarify || aiFailed) return null
    // The researcher asked to skip the questions: what they said is taken as enough.
    if (input.skip) {
      briefText = briefContext?.trim() || said
      return null
    }
    progress?.phase('clarifying')
    usedAi.push('clarify')
    // Questions or a file were brought: they are what the AI Interview is built from, so the model is told that, and a "this is another format" verdict (a question list can read as a survey) is not
    // taken for a reason to stop; only "unrelated" is (user, 2026-11-04). What is missing is asked with choices, as for any message.
    const brought = !!file || d.questions.length > 0
    let next: Awaited<ReturnType<NonNullable<IntakeAi['clarify']>>>
    try {
      next = await ai.clarify(brought ? `${BROUGHT_NOTE}\n${said}` : said, rounds)
      // The model still read it as another format: its redirect is not a clarifying question. Asked once more with the format stated; if it persists, what was brought is taken as enough.
      if (brought && next.format === 'other_format') {
        next = await ai.clarify(`${BROUGHT_NOTE} The format is an AI Interview (set "format" to "ai_interview").\n${said}`, rounds)
        if (next.format === 'other_format') next = { enough: true }
      }
    } catch {
      aiFailed = true
      return null
    }
    // Another format, or not research: the chat says so and stops. It is not one of the clarifying questions, and the next message starts over (see `advanceCore`).
    if (next.format === 'unrelated' || (next.format === 'other_format' && !brought)) {
      const ask: Ask = { kind: 'unsupported', intro: '', clarification: { question: next.question ?? UNSUPPORTED_FORMAT_MESSAGE } }
      return { proposal: replyFor({ ...d, goal: '' }, ask), pending: ask, usedAi }
    }
    if (next.enough || !next.question || rounds >= MAX_CLARIFY_ROUNDS) {
      briefText = briefContext?.trim() || said
      return null
    }
    const ask: Ask = { kind: 'clarify', rounds: rounds + 1, intro: rounds === 0 ? (next.reason ? `${next.reason} ` : '') + 'Before I set up your study, I need a bit more context.' : '', clarification: { question: withoutDocumentName(next.question), choices: next.choices } }
    // The goal the rules read from a too-short message is dropped: it is written again from everything said once the AI has enough.
    return { proposal: replyFor({ ...d, goal: '' }, ask), pending: ask, usedAi }
  }

  // The researcher answered a clarifying question: the AI asks the next one, or drafts the brief once it has enough.
  if (previous && pending?.kind === 'clarify' && !file) {
    const said = (context ?? text).trim()
    const asked = await clarifyTurn(draftOf(previous), said, pending.rounds ?? 1)
    if (asked) return marked(asked, previous)
    // Enough: draft from everything said. If no model can, the rules read what they can and the chat asks for the rest.
    const read = readMessage(said).draft
    return marked(await finish(aiFailed ? { ...draftOf(previous), goal: read.goal, audience: read.audience, objectives: read.objectives } : draftOf(previous)), previous)
  }

  // "None of the above" on the learning objectives offered: the AI proposes different ones (the same read, told which were not right), and they are offered the same way.
  if (previous && pending?.kind === 'objectives' && previous.suggested?.objectives?.length && !file && norm(text) === norm(NONE_OF_THE_ABOVE)) {
    usedAi.push('document')
    const d = draftOf(previous)
    const rejected = previous.suggested.objectives
    try {
      const read = await ai.fromDocument({ name: '', type: 'text/plain', text: briefSource(d, briefContext?.trim() || context?.trim() || text) }, `None of these learning objectives were right for the researcher, so propose different ones, about other aspects of the research goal:\n${rejected.map((o) => `- ${o}`).join('\n')}`, { name: d.name, goal: d.goal, audience: d.audienceSelection ? d.audience : '' })
      const fresh = (read.objectives ?? []).filter((o) => !rejected.some((r) => norm(r) === norm(o)))
      if (fresh.length >= MIN_OBJECTIVES) {
        const ask = objectivesAsk(fresh, 'Here are some other topics you could cover.')
        return marked({ proposal: { ...replyFor(d, ask), suggested: { objectives: fresh, links: [] }, aiBriefTried: true }, pending: ask, usedAi }, previous)
      }
    } catch {
      // No model answers: the researcher types their own.
    }
    const again: Ask = { kind: 'objectives', intro: 'I couldn’t come up with other topics just now.', clarification: { question: 'What do you want to find out? Type one topic per line.' } }
    return marked({ proposal: replyFor(d, again), pending: again, usedAi }, previous)
  }

  // The researcher answered something the system asked.
  if (previous && pending && !file) {
    // Besides the plain answer, a reply may ask what is being asked, change an earlier answer, leave a scale or the options to the AI, or answer more than one thing (see `readReply`).
    const read = readReply(draftOf(previous), pending, text)
    if (read) return marked(await finish(read.draft, read.note), previous)
    // The rules could not use it: the AI reads whether the researcher is talking to the assistant (the reply is shown and the same question stays) or answering in words the rules don't follow.
    if (ai.converse && !input.conversed) {
      usedAi.push('converse')
      try {
        const talk = await ai.converse(text, { step: stepFor({ pending }), plan: planText(previous) })
        if (talk.intent === 'conversation') return marked({ proposal: { ...previous, intro: talk.reply, outro: '', clarifications: [pending.clarification] }, pending, usedAi }, previous)
        const again = talk.message !== text ? readReply(draftOf(previous), pending, talk.message) : null
        if (again) return marked(await finish(again.draft, again.note), previous)
      } catch {
        // No model answers: the chat says it couldn't use the reply, as before.
      }
    }
    return marked({ proposal: replyFor(draftOf(previous), pending, 'I didn’t quite follow that.'), pending, usedAi }, previous)
  }

  // Anything else once there is an understanding: a request for changes.
  if (previous) {
    usedAi.push('full')
    try {
      return marked({ proposal: await ai.full(text, file, previous), pending: null, usedAi }, { inferredBrief: true, inferredAudience: previous.inferredAudience })
    } catch {
      // No model can answer: the goal, audience and name can still be changed by rules.
      const changed = applyOfflineChange(draftOf(previous), text)
      if (changed) return marked(await finish(changed, 'Done.'), previous)
      return marked({ proposal: { ...previous, intro: 'I couldn’t make that change on my own. I can change the goal, the audience or the name, for example “change the audience to US adults”.' }, pending: null, usedAi }, previous)
    }
  }

  // The first message.
  const first = readMessage(text)
  let draft = first.draft
  let inferredBrief = false
  const messageQuestions = draft.questions
  if (file) progress?.phase('reading-document')
  else if (messageQuestions.length) progress?.phase('reading-questions')
  if (file) {
    // Manual reads a document with the AI, which is one of the few things it uses it for: the questions in it, its welcome and goodbye messages (when it has them), and the
    // goal and audience it doesn't state itself. Auto reads a text document by rules first (the AI only for what is missing) and a PDF with the AI alone.
    let aiRead: Proposal | null = null
    // Improve it reads a text document by rules, unless their reading looks broken (a document laid out in a way they can't follow): the AI reads it then (live test, 2026-11-10).
    const rulesMiss = file.text !== undefined && readLooksBroken(parseQuestions(extractObjectives(extractMessages(file.text).rest).rest))
    if (mode !== 'review' || file.text === undefined || rulesMiss) {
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
      // A brief, concepts or notes (not a discussion guide, no questions for respondents) brings no questions to build from (Tamy, 2026-11-23): `isQuestionList`.
      if (!draft.questions.length && isQuestionList(fileText)) draft = { ...draft, questions: parseQuestions(fileText) }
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
      // The goal and the objectives count as the researcher's own only when their words are really in the message or the document (copied word for word); otherwise they are inferred and
      // tagged. A PDF can't be checked, so what the AI says it states is used but tagged.
      const own = (value: string) => file.text !== undefined && norm(`${text}\n${file.text}`).includes(norm(value))
      const statedGoal = aiRead.goal && (file.text === undefined || own(aiRead.goal)) ? aiRead.goal : ''
      const statedObjectives = (aiRead.objectives?.length ?? 0) >= MIN_OBJECTIVES && (file.text === undefined || aiRead.objectives!.every(own)) ? aiRead.objectives : undefined
      // The audience profile the AI took from the file is tagged the same way: it counts as the researcher's own only when their words are really in the message or the document; a PDF can't be checked.
      if (!draft.audience.trim() && aiRead.audience.trim() && (file.text === undefined || !own(aiRead.audience))) audienceWritten = true
      // The model's own list (when it gives one with this reply) decides the objectives: a set it put together from what the researcher said counts as theirs.
      const listedObjectives = !aiRead.modelInferred || aiRead.modelInferred.includes('objectives')
      const unverified: BriefField[] = file.text === undefined ? [...(!draft.goal && statedGoal ? (['goal'] as const) : []), ...((draft.objectives?.length ?? 0) < MIN_OBJECTIVES && statedObjectives && listedObjectives ? (['objectives'] as const) : [])] : []
      draft = {
        ...draft,
        questions: aiRead.questions.length ? aiRead.questions : draft.questions,
        ...(aiRead.welcome && !draft.welcome ? { welcome: aiRead.welcome } : {}),
        ...(aiRead.goodbye && !draft.goodbye ? { goodbye: aiRead.goodbye } : {}),
        goal: draft.goal || statedGoal,
        audience: draft.audience || aiRead.audience,
        ...((draft.objectives?.length ?? 0) < MIN_OBJECTIVES && statedObjectives ? { objectives: statedObjectives } : {}),
        // The AI's name suits the study better than the one the rules take from a heading or the file name.
        name: aiRead.name && aiRead.name !== 'New research study' ? aiRead.name : draft.name,
        settings: { ...aiRead.settings, ...draft.settings },
      }
      if (unverified.length) {
        inferredBrief = true
        wrote = unverified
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
        const by = writtenBy(doc.inferred, missing, wroteObjectives, !draft.audience.trim(), !!doc.audience.trim())
        if (wroteObjectives) objectivesFromAi = true
        if (by.audienceWritten) audienceWritten = true
        if (by.any) inferredBrief = true
        wrote = [...new Set([...wrote, ...by.wrote])]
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
    const read = languageFrom(found)
    if (read.language) draft = { ...draft, settings: { ...draft.settings, language: { value: read.language, stated: true } } }
    // More than one supported language: Manual asks which is the default; Auto uses the project's.
    else if (read.conflict && mode !== 'review') languageConflict = true
  }
  // Whatever came with the message (questions, a file), the AI decides whether it says enough (a goal, why it matters, who it is for) or asks what it needs before it drafts anything: a file or
  // a list of questions can be unusable too (user, 2026-11-04). A one-line topic is not enough. A file only the AI could read (a PDF) is judged by what it found in it.
  const unreadable = file && file.text === undefined ? [draft.goal, draft.audience, ...draft.questions.map((q) => q.text)].filter(Boolean).join('\n') : ''
  const asked = await clarifyTurn(draft, [(context ?? text).trim(), unreadable].filter(Boolean).join('\n'), 0)
  if (asked) return marked(asked)
  return marked(await finish(draft, undefined), { inferredBrief, languageConflict })
}


/** The questions the rules ask themselves (the AI's own clarifying questions and the choice of objectives are answered through the AI). */
/** "the United States" reads well after "for"; a country name as it is. */
const bareMarket = (country: string) => (/^united\s/i.test(country) ? `the ${country}` : country)

const RULE_ASKS: Ask['kind'][] = ['goal', 'audience', 'objectives', 'scale', 'options', 'perspective', 'questions']

/**
 * One turn of the New activity chat, behind the guardrails: before anything is read or drafted the rules check the file format, the language and the country (in that order, one problem at a time)
 * and, when the app cannot do what the researcher asked, say so and ask one question. The answer carries on from the turn that raised it; what was answered is remembered on the proposal
 * (`guardrails`) so it is never asked twice. No AI call is made by a guardrail.
 */
export async function advanceIntake(input: Input, ai: IntakeAi, progress?: Progress): Promise<FlowResult> {
  let { text, file, previous, pending, context } = input
  let memory: GuardMemory = { ...(previous?.guardrails ?? {}) }
  /** A guardrail question stands in for the turn it interrupted: the proposal shown is the last one, with the question on it (or a blank one at the start). */
  const stopped = (ask: Ask, base: Proposal | null): FlowResult => {
    const proposal = base ? { ...base, ...replyFor(draftOf(base), ask) } : replyFor(emptyDraft(), ask)
    return { proposal: { ...proposal, ...(Object.keys(memory).length ? { guardrails: memory } : {}) }, pending: ask, usedAi: [] }
  }
  let resumeFrom: { previous: Proposal | null; pending: Input['pending'] } = { previous, pending }
  /** The first sentence of the reply after a guardrail answer, so it acknowledges what the researcher just picked (Tamy, 2026-12-08: "first sentence should be about acknowledging previous reply"). */
  let acknowledge = ''

  // The answer to a guardrail question: it is applied, and the turn that raised the question carries on.
  if (pending && isGuardAsk(pending)) {
    const r = pending.resume
    if (pending.kind === 'format') {
      // A new message (or file) in place of the one that could not be read.
      resumeFrom = { previous: r.previous, pending: r.pending }
    } else {
      // "Add Canada to the project": the country the researcher named is kept as written, and not asked about again.
      const added = pending.kind === 'country' ? addedCountryIn(text, r.names ?? []) : undefined
      const chosen = added ?? (pending.kind === 'country' ? supportedCountryIn(text) : supportedLanguageIn(text))
      if (!chosen) {
        // Not one of the choices: the same question again, once more plainly.
        const again = { ...pending, intro: pending.kind === 'country' ? `This project is set up for ${supportedEither()}.` : `I can only write studies in ${languageEither()} right now.` }
        return stopped(again, r.previous)
      }
      acknowledge = pending.kind === 'country' ? (added ? `Thanks, I’ve added ${added} to the project.` : `Thanks, I’ll set it up for ${bareMarket(chosen)}.`) : `Thanks, I’ll write it in ${LANGUAGES.find((l) => l.value === chosen)?.label ?? chosen}.`
      if (pending.kind === 'country') {
        const from = added ? [] : (r.names ?? [])
        memory = { ...memory, country: { to: added ? (memory.country?.to ?? chosen) : chosen, from: [...(memory.country?.from ?? []), ...from], ...(added || memory.country?.kept ? { kept: [...(memory.country?.kept ?? []), ...(added ? [added] : [])] } : {}) } }
        text = replaceCountries(r.text, from, chosen)
        file = r.file && r.file.text ? { ...r.file, text: replaceCountries(r.file.text, from, chosen) } : r.file
        context = r.context === undefined ? undefined : replaceCountries(r.context, from, chosen)
      } else {
        memory = { ...memory, language: chosen }
        text = r.text
        file = r.file
        context = r.context
      }
      resumeFrom = { previous: r.previous, pending: r.pending }
    }
  } else if (memory.country) {
    // A country the researcher already chose a replacement for is replaced again without asking.
    text = replaceCountries(text, memory.country.from, memory.country.to)
    if (file?.text) file = { ...file, text: replaceCountries(file.text, memory.country.from, memory.country.to) }
    if (context) context = replaceCountries(context, memory.country.from, memory.country.to)
  }

  const resume = { text, file, previous: resumeFrom.previous, pending: resumeFrom.pending, context }
  const ask = await guardAsk({ text, file, context, later: !!resumeFrom.previous }, memory, resume)
  if (ask) return stopped(ask, resumeFrom.previous)

  // Asked once, kept for the rest of the conversation (Tamy, 2026-11-16).
  const skip = !!resumeFrom.previous?.skipQuestions || skipsQuestions(text)
  const core = { ...input, text, file, previous: resumeFrom.previous, pending: resumeFrom.pending, context, skip }
  let result: FlowResult | null = null
  // A typed turn goes to the intake agent, which fills the plan in whatever order the conversation takes; with no model, or with a file, the rules flow takes it.
  // The answer to the choice of learning objectives (Keep as is) is read by the rules, which know the drafts it was offered from.
  // Only a reply the rules can read as the pick (the offered ones, objectives typed one per line, None of the above) is that answer: anything else ("Let's draft the questions") goes to the
  // assistant, which offers the objectives again once its turn asks nothing else (user, 2026-11-09: it was answered "I couldn't use that.").
  // "Skip", "you decide" or "skip the questions" while the objectives are offered: all of them are kept, so the study covers the whole goal (Zolin, 2026-11-16: a partial pick leaves parts of it out).
  if (core.pending?.kind === 'objectives' && core.previous?.suggested?.objectives?.length && !file && (leavesItToTheAi(text) || skipsQuestions(text))) {
    text = core.previous.suggested.objectives.join('\n')
    core.text = text
  }
  const confirming = !!core.previous?.suggested && core.pending?.kind === 'objectives' && (norm(text) === norm(NONE_OF_THE_ABOVE) || !!readReply(draftOf(core.previous), core.pending, text))
  // Rules first (decided 2026-11-04, to cut the model calls of a turn): a reply the rules can read as the answer to a question they asked (the goal, the audience, a rating's scale, a choice's options,
  // typed objectives) is read by them, and so is the first message of questions to build as written (the rules read the questions word for word and ask what is missing one thing at a time). The
  // assistant takes what the rules cannot read: a question, ideas, doubt, a request in the researcher's own words.
  const readable = !!core.previous && !!core.pending && RULE_ASKS.includes(core.pending.kind) && !!readReply(draftOf(core.previous), core.pending, text)
  const asWritten = !!input.seed && input.mode === 'as-written'
  // Anything else typed while the objectives are offered keeps the ones ticked (see `takeTicked`).
  const taken = core.previous && core.pending?.kind === 'objectives' && !confirming && !file ? takeTicked(core.previous, input.ticked) : null
  // A file whose text was read in the browser goes to the assistant too (Tamy, 2026-11-13: a file sent with no message should get what the AI found in it, not a question about a scale);
  // the assistant gets the file's text with every call. A file only a model can read as it is (a scanned PDF) still goes to the document reading.
  const fileReadable = !file || !!file.text?.trim()
  if (ai.agent && fileReadable && !confirming && !readable && !asWritten) {
    try {
      const turn = await ai.agent({ text, previous: taken ?? core.previous, pending: taken ? null : core.pending?.kind === 'unsupported' ? null : core.pending, mode: input.mode, source: context || text, seed: input.seed, ...(taken ? { objectivesTaken: true } : {}), ...(file ? { attached: file.name } : {}), ...(skip ? { skip: true } : {}), ...(acknowledge ? { acknowledge } : {}) })
      result = { ...turn, usedAi: ['agent'] }
    } catch (err) {
      // When no model answers, the chat says so and offers Try again, with nothing changed (Tamy, 2026-11-17): before, the rules flow carried on with its own questions ("List at least two
      // learning objectives, one per line"), which read as a different assistant.
      throw err
    }
  }
  // With no model, the ticked ones are taken as if Use the selected had been clicked (the rest of the message waits).
  result ??= await advanceCore(taken ? { ...core, text: taken.objectives!.join('\n') } : core, ai, progress)
  // The answer to "What do you want to learn with this study?" gets a short acknowledgement, not the reply that drafted the plan (Tamy, 2026-11-13: "Based on your 7 questions, I drafted…
  // Let me know if I understood correctly" read oddly right after the pick, with the next question below it).
  if (confirming && !result.pending && (result.proposal.objectives?.length ?? 0) >= MIN_OBJECTIVES) result = { ...result, proposal: { ...result.proposal, intro: objectivesPicked(result.proposal.objectives!.length, core.previous?.suggested?.objectives?.length ?? result.proposal.objectives!.length), outro: '' } }
  // A stated length the questions don't fit is said once, with the choice to keep them all or cut (2026-11-13).
  // With a review ahead and questions of their own in the plan, the review shows the cut instead (Tamy, 2026-11-28).
  const reviewTakesLength = !!input.reviewAhead && result.proposal.questions.some((q) => !q.byAssistant)
  if (!reviewTakesLength) result = lengthPushback([context, text].filter(Boolean).join('\n'), result) ?? result
  // What was chosen stays on the proposal: the language is the researcher's own (stated), and nothing is asked twice.
  const proposal = { ...result.proposal }
  if (skip) proposal.skipQuestions = true
  if (Object.keys(memory).length) proposal.guardrails = memory
  if (memory.language) {
    proposal.settings = { ...proposal.settings, language: { value: memory.language, stated: true } }
    delete proposal.languageConflict
  }
  return { ...result, proposal }
}
