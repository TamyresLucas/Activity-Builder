import { Type, type FunctionDeclaration } from '@google/genai'
import type { Clarification, IntakeMode, ProposedQuestion } from '../ai/intake'
import { METHODS } from '../methods'
import { MAX_OBJECTIVE_LENGTH, MAX_OBJECTIVES, MIN_OBJECTIVES, asked, fitName, studyDetailLines, type QuestionKind, type StudyDetails } from '../types'
import { kindOf, withoutAnswers, type Draft } from './system'
import { blankQuestion, seedActivityFor } from '../data/seed'
import { evaluate } from '../quality/evaluate'
import { CHECK_PLATFORM_TOOL } from '../ai/platformFacts'

/**
 * The intake agent's tools (phase 2 of a more conversational intake, user 2026-11-03): the New study chat is a conversation with an assistant that fills the study plan beside it in any order,
 * instead of a fixed sequence of questions. The tools change only the plan (a `Draft`); the rules check every change and say what the plan still misses, so the assistant knows what to ask
 * and the chat knows when to go on to the research method. Pure: the model call is in `src/ai/intakeAgent.ts`.
 */

/** The question types an AI interview has. */
export const AGENT_KINDS = METHODS['ai-interview'].kinds as QuestionKind[]
const CHOICE_KINDS: QuestionKind[] = ['select-one', 'select-multiple', 'ranking']
export const MAX_OPEN_QUESTIONS = 15
export const MAX_QUESTIONS = 40
/** The clarifying questions about the focus, the purpose and the audience (the product rule of 2026-11-02). */
export const MAX_BRIEF_ASKS = 3
/**
 * The most the code lets the assistant ask before the goal, the audience and the objectives are written: the three above, plus what the kind of study needs (the links and task length, or the
 * wording of the taglines) and once more when there is no link (Zolin's intake-agent of 2026-11-14, kept by Tamy on 2026-11-16). The prompt says when each is asked; most studies need fewer.
 */
export const MAX_AGENT_ASKS = MAX_BRIEF_ASKS + 2
const SCALE_POINTS = [3, 5]

const questionProps = {
  text: { type: Type.STRING, description: 'The question as respondents read it.' },
  kind: { type: Type.STRING, enum: AGENT_KINDS, description: 'Question type.' },
  options: { type: Type.ARRAY, items: { type: Type.STRING }, description: 'Answer options (choice types only), at least two.' },
  scale_points: { type: Type.INTEGER, description: `Rating only: points on the scale (${SCALE_POINTS.join(', ')}).` },
  scale_low: { type: Type.STRING, description: 'Rating only: what the lowest point means.' },
  scale_high: { type: Type.STRING, description: 'Rating only: what the highest point means.' },
  url: { type: Type.STRING, description: 'Screen recording only: the link respondents open, in full (not in the question text).' },
}

/**
 * The reply to the researcher, written as an argument of the call (Tamy, 2026-11-20, after comparing models: none wrote a reply beside a plan tool call, so every such turn took a second call
 * only for the reply; with this field, terra answered in one call every time).
 */
const REPLY = { type: Type.STRING, description: 'Your reply to the researcher for this turn, following HOW TO REPLY. Give it on one of the calls you make in this answer.' }
const APPROVED = { type: Type.BOOLEAN, description: 'True only when the researcher asked for this change in their latest message. Never set it on your own.' }

/** What a question to the researcher is about (`ask_researcher`'s `about`). */
export const ASK_TOPICS = ['focus', 'purpose', 'audience', 'objectives', 'details', 'other'] as const
/** The topics whose pick question settles the research goal (`Clarification.about`). */
export const GOAL_PICK_TOPICS = ['focus', 'purpose'] as const

export const AGENT_TOOLS: FunctionDeclaration[] = [
  {
    name: 'update_plan',
    description: 'Write or change the study name, research goal, audience profile, learning objectives or study details (links, material wording, stimuli, task length, device, and context such as the brand). Give only the fields that change.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        name: { type: Type.STRING, description: 'Short study name, 3 to 5 words.' },
        goal: { type: Type.STRING, description: 'What the researcher wants to learn and why it matters or what decision it informs, in one or two sentences.' },
        audience: { type: Type.STRING, description: 'Who should take part: a segment, role, country or behaviour. Everyone in it takes part, so groups are joined with "and", never offered as alternatives ("staff or customers"): when it is not clear which group, leave the audience out and ask the researcher, with the groups as choices (Tamy, 2026-12-08).' },
        purpose_stated: {
          type: Type.BOOLEAN,
          description:
            'Give it with the goal. true when the researcher\'s own words say why they want to learn it: the decision, action or use the findings serve ("so we can decide which onboarding changes to make", "to set its price before launch"), or they answered your question about it. false when you would have to guess it.',
        },
        objectives: { type: Type.ARRAY, items: { type: Type.STRING }, description: `The learning objectives, all of them (${MIN_OBJECTIVES} to ${MAX_OBJECTIVES}), each a sentence that starts with a verb.` },
        learning_stated: {
          type: Type.BOOLEAN,
          description:
            'Give it with the objectives. true when the researcher\'s own words (their messages, their answers to your questions, or their document) already say what they want to learn, so the objectives come straight from them. false when you worked out what to learn yourself: a document or questions with no stated aim, a vague topic, or they asked you to brainstorm or draft questions. When false, the app asks them which objectives to keep.',
        },
        brought_content: {
          type: Type.BOOLEAN,
          description:
            'Give it on the turn that reads the researcher\'s message. true when the message gives interview questions, a discussion guide or messages to put in the study (content to build from). false when they describe what they want to learn (a line like "Which brands do my customers prefer?" in an idea is their research question, not an interview question), answer you, or ask you something. When false, any questions read into the plan from that message are taken out.',
        },
        question_list: {
          type: Type.BOOLEAN,
          description:
            'Give it on the turn that reads an attached file or pasted text. true when it is a discussion guide or clearly lists interview questions to ask respondents. false when it is a brief, concepts, stimulus, notes or research questions (what the researcher wants to learn, not what respondents are asked). When false, the questions read into the plan from it are taken out and the study is planned as if they brought no questions: never offer to build it as written.',
        },
        // The study details the questions depend on (Zolin's item 3, 2026-11-16): their own fields, never the goal's last sentence.
        links: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              url: { type: Type.STRING, description: 'The link, in full.' },
              goes_to: {
                type: Type.STRING,
                enum: ['question', 'goodbye'],
                description: 'Where it goes in the study: question when respondents open it during the interview (the site, app or prototype they use while their screen is recorded); goodbye when they are given it at the end (an incentive, a follow-up survey, more information). The app puts each link in its place itself (a goodbye link in the goodbye message, after its label): never ask the researcher to add a link anywhere or to set a redirect.',
              },
              label: { type: Type.STRING, description: 'For a goodbye link: what it is for, as a few words the goodbye message puts before it ("Claim your gift card"). Not for a question link.' },
            },
            required: ['url', 'goes_to'],
          },
          description: 'Every link the researcher gave, each with where it goes. Give all of them each time.',
        },
        material: { type: Type.ARRAY, items: { type: Type.STRING }, description: 'The exact wording of each tagline, name or message to test, word for word. Give all of them each time.' },
        stimuli: { type: Type.INTEGER, description: 'How many images or videos respondents are shown.' },
        task_minutes: { type: Type.INTEGER, description: 'About how long the task on the site or prototype takes, in minutes. Not the interview length.' },
        device: { type: Type.STRING, enum: ['any', 'desktop', 'mobile'], description: 'The device the study needs: desktop for screen recording, mobile to flip the camera, any otherwise.' },
        context: { type: Type.ARRAY, items: { type: Type.STRING }, description: 'Anything else the researcher said matters for the study, one short line each: the brand, the product or market context, a launch or constraint, what respondents should know. Not the goal, audience or objectives. Give all of them each time.' },
        reply: REPLY,
      },
    },
  },
  {
    name: 'add_questions',
    description: 'Add questions to the plan, in order: the researcher\'s own (exactly as they wrote them), or ones you wrote that they asked for or agreed to.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        questions: { type: Type.ARRAY, items: { type: Type.OBJECT, properties: questionProps, required: ['text', 'kind'] } },
        position: { type: Type.INTEGER, description: 'Insert before this question number (1-based). Omit to add at the end.' },
        written_by: { type: Type.STRING, enum: ['researcher', 'assistant'], description: 'Who wrote the wording.' },
        reply: REPLY,
      },
      required: ['questions', 'written_by'],
    },
  },
  {
    name: 'update_question',
    description: 'Change a question in the plan. Give only the fields that change. A question the researcher wrote and asked to build as written only takes details (scale, answer options, single or multiple choice); to change its wording or type, show the change in your reply and call again with approved true once they ask for it.',
    parameters: { type: Type.OBJECT, properties: { number: { type: Type.INTEGER, description: '1-based question number.' }, ...questionProps, approved: APPROVED, reply: REPLY }, required: ['number'] },
  },
  {
    name: 'remove_questions',
    description: 'Remove questions from the plan. Questions the researcher wrote and asked to build as written are removed only when they ask for it (approved true).',
    parameters: { type: Type.OBJECT, properties: { numbers: { type: Type.ARRAY, items: { type: Type.INTEGER }, description: '1-based question numbers.' }, approved: APPROVED, reply: REPLY }, required: ['numbers'] },
  },
  {
    name: 'ask_researcher',
    description: 'Ask the researcher one short question about one missing thing, shown under your reply, with likely answers as buttons when they help. Ends your turn.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        question: { type: Type.STRING },
        reply: { type: Type.STRING, description: 'Shown before your question, two sentences (see HOW TO REPLY): first acknowledge their last message (what you now understand), then say why you ask, naming the research practice it serves, in this shape: "I see that <what you noticed>, but <the practice in plain words, for example an interview works best with one focus, or a research goal should say what decision the findings serve>, so I need you to <what they should tell you or choose>." (Tamy, 2026-12-08: "it gives a hint to why is asking this clarifying question"). Never repeat the question.' },
        choices: { type: Type.ARRAY, items: { type: Type.OBJECT, properties: { label: { type: Type.STRING }, description: { type: Type.STRING } }, required: ['label'] }, description: '2 to 4 likely answers, when choosing is the natural answer: the focus, the decision the findings serve, a short set of likely answers, right after the researcher confirmed your reading of what they shared, or when they ask for ideas. Always for the decision the findings serve (the likely decisions for their study). Not on your first reply to a file or pasted text.' },
        about: { type: Type.STRING, enum: [...ASK_TOPICS], description: 'What the question is about. Never ask about something the plan already has: a question about the audience is refused once the plan has an audience profile.' },
      },
      required: ['question'],
    },
  },
  // A platform question is looked up, never answered from memory (2026-11-05): run in `runIntakeAgent`, which awaits the lookup.
  CHECK_PLATFORM_TOOL,
]

/** A question about who should take part, read by rules when the assistant does not say what it asks about. */
export const asksAboutAudience = (question: string): boolean =>
  /\baudience\b|\b(take part|participants?|respondents?|recruit|to interview|talk to|speak (to|with))\b|^\s*(who|which [a-z]+) (should|do you want|would you like|are you|will)\b/i.test(question)

/** What the plan still misses before the chat can go on to the research method, in words the assistant reads. Empty when it is ready. */
export function planGaps(draft: Draft): string[] {
  const gaps: string[] = []
  if (!draft.goal.trim()) gaps.push('the research goal')
  if (!draft.audience.trim() && !draft.audienceSelection) gaps.push('the audience profile')
  if ((draft.objectives?.length ?? 0) < MIN_OBJECTIVES) gaps.push(`at least ${MIN_OBJECTIVES} learning objectives`)
  draft.questions.forEach((q, i) => {
    if (q.kind === 'rating' && !q.scale) gaps.push(`question ${i + 1} needs a rating scale`)
    if (CHOICE_KINDS.includes(q.kind) && (q.options?.filter((o) => o.trim()).length ?? 0) < 2) gaps.push(`question ${i + 1} needs at least two answer options`)
  })
  return gaps
}

/** Whether the goal, the audience or the objectives are still missing (the questions' own gaps aside). */
export const briefGaps = (draft: Draft) => !draft.goal.trim() || (!draft.audience.trim() && !draft.audienceSelection) || (draft.objectives?.length ?? 0) < MIN_OBJECTIVES

/** The plan as the assistant reads it at the start of a turn. */
export function planForAgent(draft: Draft): string {
  const questions = draft.questions.map((q, i) => `${i + 1}. [${q.kind}] ${q.text}${q.options?.length ? ` (options: ${q.options.join(' | ')})` : ''}${q.scale ? ` (scale: ${q.scale.max} points, ${q.scale.lowLabel ?? ''} to ${q.scale.highLabel ?? ''})` : ''}${q.url ? ` (url: ${q.url})` : ''}`)
  const details = studyDetailLines(draft.details)
  const gaps = planGaps(draft)
  return [
    `Name: ${draft.name || '(none)'}`,
    `Research goal: ${draft.goal || '(none)'}`,
    `Audience profile: ${draft.audience || '(none)'}`,
    `Learning objectives: ${draft.objectives?.length ? draft.objectives.map((o, i) => `${i + 1}. ${o}`).join(' ') : '(none)'}`,
    `Study details: ${details.length ? details.join('; ') : '(none)'}`,
    `Questions: ${questions.length ? `\n${questions.join('\n')}` : '(none yet: they are drafted from the research method when the study is built, unless the researcher wants them now)'}`,
    `Still missing: ${gaps.length ? gaps.join('; ') : 'nothing, the plan is ready for the research method'}`,
  ].join('\n')
}

/** The state a turn works on: the plan, the question asked (if any) and how many were asked before the plan was ready. */
export interface AgentState {
  draft: Draft
  ask: Clarification | null
  asked: number
  /** The researcher chose to build their questions as written (decided 2026-11-04): the text, order and presence of the questions they wrote are theirs, and only their details (scale, options, choice type) change without their say-so. */
  locked?: boolean
  /** The assistant said, with update_plan, whether the researcher's own words state what they want to learn (then the objectives are not offered to pick from). */
  learningStated?: boolean
  /** The assistant said, with update_plan, whether the researcher's message brought content to build from (questions, a guide) or only talked about what to learn (Tamy, 2026-11-18). */
  broughtContent?: boolean
  /** The assistant said, with update_plan, whether the attached file or pasted text is a question list to build from (Tamy, 2026-11-23). */
  questionList?: boolean
  /** The assistant already asked what decision the findings serve (`about` "purpose"), in this chat: it is never made to ask again. */
  purposeAsked?: boolean
  /** The researcher asked to build now (Build study before the plan was ready): nothing more is asked. */
  skip?: boolean
  /** This turn answers a file or pasted text: the researcher first checks what was read, so its question comes with no picks, unless it is the focus (`offersPicks`). */
  firstRead?: boolean
  /** The researcher asked for ideas or said they are not sure, in this message: picks help them choose (`offersPicks`). */
  wantsIdeas?: boolean
}

/**
 * When the chat offers picks (Tamy, 2026-12-08: "it asks me to pick stuff even though I wanted to chat first … identifying the right time to offer picks can be tricky. We need to be very
 * intentional about this"). Picks are offered when choosing is the natural answer, never to hurry the researcher:
 * - the focus, when what they shared pulls in several directions: choosing where to start is the question;
 * - when they ask for ideas or say they are not sure;
 * - a question with a short set of likely answers (the audience's concrete groups, the kind of material, keep or remove), once the plan's first read was confirmed.
 * - the decision the findings serve: 2 to 4 likely decisions for their study (Tamy, 2026-12-08: "have the picks here for user to choose when AI asks this"); they can still type their own.
 * Never on the first reply to a file or pasted text (it says back what was read, for them to check). Questions the rules ask (market, mode, keep as written) are not this rule's: their
 * answers are a fixed set.
 */
export const offersPicks = (about: unknown, state: Pick<AgentState, 'firstRead' | 'wantsIdeas'>): boolean =>
  about === 'focus' || !!state.wantsIdeas || !state.firstRead

/** The question the first reply to a file or pasted text ends with: the researcher checks what was read before anything else is asked (Tamy, 2026-12-08: "AI should ask first for
 * confirmation and then if user confirm but does not reply anything else, AI asks for picks"). */
export const READ_CONFIRM = 'Did I get that right?'

/** Asked with `READ_CONFIRM`, so the researcher can add what the read missed before anything else is asked (Tamy, 2026-12-09: "After it asks if it got it right, the following sentence
 * should be a question about if user want to share anything else"). */
export const READ_MORE = "Is there anything else you'd like to share?"

/** The whole question the first reply to a file or pasted text ends with. */
export const READ_ASK = `${READ_CONFIRM} ${READ_MORE}`

/** The chat's question is the read check (chats saved before 2026-12-09 asked `READ_CONFIRM` alone). */
export const isReadCheck = (question: string | undefined): boolean => !!question?.startsWith(READ_CONFIRM)

/** The researcher asks for ideas or says they don't know ("not sure", "any ideas?", "what would you suggest?"). */
export const asksForIdeas = (text: string): boolean =>
  /\b(?:not sure|unsure|no idea|(?:don'?t|do not) know|any ideas|ideas\?|suggest(?:ions?)?\b|options|help me (?:choose|decide|pick)|what would you (?:pick|choose|recommend|suggest)|you (?:pick|choose|decide))/i.test(text)

/**
 * A research goal states why it matters or what decision it informs (the research goal checklist). When the researcher's words give everything the goal needs, the assistant writes it
 * without asking; when the purpose is missing, it asks for that alone instead of guessing it (Tamy, 2026-11-30: "If first input does not contain all the info, AI will ask specifically for
 * the missing info, not for the things user has already informed"). The logs showed briefs with a clear focus and no purpose written straight into a plan about half the time.
 */
export const PURPOSE_MISSING = 'the researcher has not said what decision or action the findings serve, and the research goal needs it: write nothing yet and ask only that, with ask_researcher (about "purpose"), as a plain question in their terms ("What will you use the findings to decide?"), with a reply that acknowledges their last message and then says why you ask (for example "I see that you want to look at <their focus>, but a research goal should say what decision the findings serve, so I need you to tell me what you will decide with them."), and 2 to 4 choices: the likely decisions for their study, each a few words (for example "Whether to launch it", "How to talk about it"). Do not ask about anything they already said. Write the goal, audience and objectives once they answer.'

const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '')
const DEVICES = ['any', 'desktop', 'mobile'] as const

/** The links update_plan gives, split by where each goes (a plain link is a question's); nothing when it gives none. */
function linksFrom(v: unknown): Pick<StudyDetails, 'links' | 'goodbyeLinks'> {
  if (!Array.isArray(v)) return {}
  const items = v.flatMap((l): { url: string; to: string; label: string }[] => {
    const url = typeof l === 'string' ? str(l) : l && typeof l === 'object' ? str((l as Record<string, unknown>).url) : ''
    if (!url) return []
    const o = typeof l === 'object' && l ? (l as Record<string, unknown>) : {}
    return [{ url, to: str(o.goes_to) === 'goodbye' ? 'goodbye' : 'question', label: str(o.label) }]
  })
  if (!items.length) return {}
  const links = [...new Set(items.filter((l) => l.to === 'question').map((l) => l.url))]
  const goodbyeLinks = items.filter((l, i) => l.to === 'goodbye' && items.findIndex((m) => m.to === 'goodbye' && m.url === l.url) === i).map((l) => ({ url: l.url, ...(l.label ? { label: l.label } : {}) }))
  // Each given replaces what the plan had, as every link is given each time.
  return { links: links.length ? links : undefined, goodbyeLinks: goodbyeLinks.length ? goodbyeLinks : undefined }
}

/** The study details update_plan gives, over the ones the plan has (each field given replaces that field); undefined when it gives none. */
function detailsFrom(args: Record<string, unknown>, base: StudyDetails | undefined): StudyDetails | undefined {
  const list = (v: unknown) => (Array.isArray(v) ? [...new Set(v.map(str).filter(Boolean))] : undefined)
  const count = (v: unknown) => (typeof v === 'number' && v > 0 ? Math.round(v) : undefined)
  const given: StudyDetails = {
    ...linksFrom(args.links),
    ...(list(args.material) ? { material: list(args.material) } : {}),
    ...(count(args.stimuli) ? { stimuli: count(args.stimuli) } : {}),
    ...(count(args.task_minutes) ? { taskMinutes: Math.min(120, count(args.task_minutes)!) } : {}),
    ...(DEVICES.includes(args.device as (typeof DEVICES)[number]) ? { device: args.device as StudyDetails['device'] } : {}),
    ...(list(args.context) ? { context: list(args.context) } : {}),
  }
  return Object.keys(given).length ? { ...base, ...given } : undefined
}
/** The question is the researcher's own (not one the assistant wrote) and the plan is locked: it takes details only. */
const lockedQuestion = (state: AgentState, q: Draft['questions'][number]) => !!state.locked && !q.byAssistant
const SAME_CHOICE = (a: QuestionKind, b: QuestionKind) => a === b || (a !== 'ranking' && b !== 'ranking' && CHOICE_KINDS.includes(a) && CHOICE_KINDS.includes(b))
const isKind = (v: unknown): v is QuestionKind => typeof v === 'string' && AGENT_KINDS.includes(v as QuestionKind)

function questionFrom(raw: Record<string, unknown>, base?: Draft['questions'][number]): Draft['questions'][number] | string {
  const text = str(raw.text) || base?.text || ''
  if (!text) return 'a question needs its text'
  const kind = raw.kind === undefined ? (base?.kind ?? 'open-end') : raw.kind
  if (!isKind(kind)) return `"${String(raw.kind)}" is not a question type of an AI interview (${AGENT_KINDS.join(', ')})`
  const options = Array.isArray(raw.options) ? raw.options.map(str).filter(Boolean) : base?.options
  // Scale points are read only on a rating, and 0 is no scale (Zolin's log review, 2026-11-19: a single choice and open ends sent with scale_points 0 were refused).
  const points = kind === 'rating' && typeof raw.scale_points === 'number' && raw.scale_points !== 0 ? raw.scale_points : undefined
  if (points !== undefined && !SCALE_POINTS.includes(points)) return `a scale has ${SCALE_POINTS.join(', ')} points`
  const scale = kind === 'rating' && (points || str(raw.scale_low) || str(raw.scale_high)) ? { max: points ?? base?.scale?.max ?? 5, lowLabel: str(raw.scale_low) || base?.scale?.lowLabel, highLabel: str(raw.scale_high) || base?.scale?.highLabel } : base?.scale
  const hasAnswers = (CHOICE_KINDS.includes(kind) && !!options?.length) || (kind === 'rating' && !!scale)
  return {
    ...(base ?? {}),
    // Options or a scale written into the text as well as given are dropped from the text (user, 2026-11-03).
    text: hasAnswers ? withoutAnswers(text, kind) : text,
    kind,
    ...(CHOICE_KINDS.includes(kind) && options?.length ? { options } : { options: undefined }),
    ...(kind === 'rating' && scale ? { scale } : { scale: undefined }),
    // A link goes only on a screen recording question, in its own field (Zolin's item 4, 2026-11-16).
    ...(kind === 'screen-recording' && (str(raw.url) || base?.url) ? { url: str(raw.url) || base?.url } : { url: undefined }),
  }
}

/** Open-ended questions whose wording asks for a rating or a pick from a list ("How satisfied are you…"): the tool result asks the assistant to check their type. */
export function closedWording(draft: Draft): string[] {
  return draft.questions.flatMap((q, i) => {
    if (q.kind !== 'open-end') return []
    const read = kindOf(q.text, [])
    return read === 'rating' || read === 'select-one' || read === 'select-multiple' ? [`question ${i + 1} reads as ${read === 'rating' ? 'a rating' : 'a choice question'}: if it is, change its kind and give its ${read === 'rating' ? 'scale' : 'options'}`] : []
  })
}

/**
 * The questions the assistant wrote that the wording checks would mark (two questions in one, leading words, skip logic, too long or hard to read …), with what each note says: the tool result asks
 * the assistant to reword them in the same turn, so its draft follows the writing rules when it is shown and nothing is reviewed again when the study is built (user, 2026-11-09). The rules only
 * find; the assistant rewrites. The researcher's own questions are not marked here (they are reviewed when the study is built, unless they said to build them as written).
 */
export function wordingNotes(draft: Draft): string[] {
  const own = draft.questions.map((q, i) => ({ q, i })).filter(({ q }) => q.byAssistant)
  if (!own.length) return []
  const questions = own.map(({ q }) => ({ ...blankQuestion(q.kind), text: q.text, options: q.options ?? [], ...(q.scale ? { rating: { max: q.scale.max, lowLabel: q.scale.lowLabel ?? '', highLabel: q.scale.highLabel ?? '' } } : {}) }))
  const findings = evaluate({ ...seedActivityFor('ai-interview'), goal: draft.goal, questions, dismissed: [] }).findings.filter((f) => f.fix === 'text')
  return own.flatMap(({ i }, n) => {
    const notes = findings.filter((f) => f.target === questions[n].id).map((f) => `${f.headline}${f.detail ? ` ${f.detail}` : ''}`)
    return notes.length ? [`question ${i + 1}: ${[...new Set(notes)].join(' ')} Reword it with update_question.`] : []
  })
}

/**
 * A change that takes the plan past the limits of an AI interview: more than 40 questions in all (the platform's limit), or more than 15 open-ended (recommended, not a platform limit).
 * Only a change that adds to a count already over it is refused: a plan that is over already (the researcher's own questions) can still be edited, and a question can still be turned
 * closed-ended (Lev, 2026-11-17: with 17 open-ended questions from his file, every edit was refused and the assistant called it a platform limit).
 */
function overLimit(before: Draft['questions'], after: Draft['questions']): string | null {
  const was = asked(before)
  const now = asked(after)
  if (now.length > MAX_QUESTIONS && now.length > was.length) return `an AI interview has at most ${MAX_QUESTIONS} questions in all; this is a platform limit`
  return null
}

/**
 * More than 15 open-ended questions is a recommendation, as platform-facts says, not a limit: the change is made, counted after it, and the result tells the assistant to mention it (Zolin's log
 * review, 2026-11-19: refusing it was redone 3 times, once for a change that lowered the count).
 */
function openNote(after: Draft['questions']): string | null {
  const open = asked(after).filter((q) => q.kind === 'open-end').length
  return open > MAX_OPEN_QUESTIONS ? `the plan now has ${open} open-ended questions: more than ${MAX_OPEN_QUESTIONS} is not recommended (it tires respondents and answers get shorter), though it is not a platform limit. Say so to the researcher once, and offer to convert or merge some.` : null
}

/**
 * Runs one tool call on the state. Every result says what the plan still misses; a call the rules refuse changes nothing and says why. `ask_researcher` is refused once the assistant asked
 * three questions while the plan was not ready: it then writes the plan from what it has.
 */
export function runAgentTool(state: AgentState, name: string, args: Record<string, unknown>): { state: AgentState; result: Record<string, unknown> } {
  const refuse = (error: string) => ({ state, result: { ok: false, error, missing: planGaps(state.draft) } })
  const done = (next: AgentState) => {
    const retype = closedWording(next.draft)
    const reword = wordingNotes(next.draft)
    const open = next.draft.questions !== state.draft.questions ? openNote(next.draft.questions) : null
    return { state: next, result: { ok: true, missing: planGaps(next.draft), ...(retype.length ? { check_type: retype } : {}), ...(reword.length ? { reword } : {}), ...(open ? { note: open } : {}) } }
  }
  const d = state.draft
  switch (name) {
    case 'update_plan': {
      // On the first read of their material, what the plan already has was read word for word from it: it is kept, and only what is missing is written (Tamy, 2026-12-08: a run rewrote the file's
      // three topics as five). What doesn't follow best practice is asked about with picks after they confirm.
      if (state.firstRead) args = { ...args, ...(d.goal.trim() ? { goal: undefined } : {}), ...(d.audience.trim() || d.audienceSelection ? { audience: undefined } : {}), ...((d.objectives?.length ?? 0) >= MIN_OBJECTIVES ? { objectives: undefined } : {}) }
      if (str(args.goal) && !d.goal.trim() && args.purpose_stated === false && !state.purposeAsked && !state.skip && state.asked < MAX_AGENT_ASKS) return refuse(PURPOSE_MISSING)
      const next = { ...d }
      if (str(args.name)) next.name = fitName(str(args.name))
      if (str(args.goal)) next.goal = str(args.goal)
      if (str(args.audience)) {
        next.audience = str(args.audience)
        delete next.audienceSelection
      }
      // An empty list is no change (Zolin's log review, 2026-11-19: update_plan with brought_content and "objectives": [] was refused and redone).
      if (Array.isArray(args.objectives) && args.objectives.map(str).some(Boolean)) {
        const objectives = args.objectives.map(str).filter(Boolean)
        if (objectives.length < MIN_OBJECTIVES || objectives.length > MAX_OBJECTIVES) return refuse(`give ${MIN_OBJECTIVES} to ${MAX_OBJECTIVES} learning objectives`)
        if (objectives.some((o) => o.length > MAX_OBJECTIVE_LENGTH)) return refuse(`a learning objective is at most ${MAX_OBJECTIVE_LENGTH} characters`)
        if (objectives.join('\n') !== (d.objectives ?? []).join('\n')) delete next.objectivesPicked
        next.objectives = objectives
      }
      const details = detailsFrom(args, d.details)
      if (details) next.details = details
      return done({ ...state, draft: next, ...(typeof args.learning_stated === 'boolean' ? { learningStated: args.learning_stated } : {}), ...(typeof args.brought_content === 'boolean' ? { broughtContent: args.brought_content } : {}), ...(typeof args.question_list === 'boolean' ? { questionList: args.question_list } : {}) })
    }
    case 'add_questions': {
      const list = Array.isArray(args.questions) ? args.questions : []
      const made = list.map((q) => questionFrom((q ?? {}) as Record<string, unknown>))
      const bad = made.find((q): q is string => typeof q === 'string')
      if (bad) return refuse(bad)
      if (!made.length) return refuse('no questions given')
      const at = typeof args.position === 'number' ? Math.min(Math.max(args.position - 1, 0), d.questions.length) : d.questions.length
      const questions = [...d.questions.slice(0, at), ...(made as Draft['questions']), ...d.questions.slice(at)]
      const over = overLimit(d.questions, questions)
      if (over) return refuse(over)
      return done({ ...state, draft: { ...d, questions: args.written_by === 'assistant' ? questions.map((q) => ((made as Draft['questions']).includes(q) ? { ...q, byAssistant: true } : q)) : questions } })
    }
    case 'update_question': {
      const i = typeof args.number === 'number' ? args.number - 1 : -1
      if (!d.questions[i]) return refuse(`there is no question ${String(args.number)}`)
      // A question the researcher wrote, built as written: only its details change. A new wording or another type is shown to them first, and made when they ask (approved).
      if (lockedQuestion(state, d.questions[i]) && args.approved !== true) {
        const base = d.questions[i]
        const rewords = !!str(args.text) && str(args.text) !== base.text
        const retypes = isKind(args.kind) && !SAME_CHOICE(args.kind, base.kind)
        if (rewords || retypes) return refuse(`question ${i + 1} is the researcher's own and is being built as written: only its scale, answer options or single or multiple choice can change. Show the change you would make in your reply as a suggestion, and make it only when the researcher asks for it, by calling again with approved true.`)
      }
      const changed = questionFrom(args, d.questions[i])
      if (typeof changed === 'string') return refuse(changed)
      // New wording the assistant wrote is tagged as its own when the study is built.
      const reworded = !!str(args.text) && str(args.text) !== d.questions[i].text
      const questions = d.questions.map((q, n) => (n === i ? (reworded ? { ...changed, byAssistant: true } : changed) : q))
      const over = overLimit(d.questions, questions)
      if (over) return refuse(over)
      return done({ ...state, draft: { ...d, questions } })
    }
    case 'remove_questions': {
      const drop = new Set((Array.isArray(args.numbers) ? args.numbers : []).filter((n): n is number => typeof n === 'number').map((n) => n - 1))
      if (![...drop].some((i) => d.questions[i])) return refuse('none of those questions exist')
      const theirs = [...drop].filter((i) => d.questions[i] && lockedQuestion(state, d.questions[i]))
      if (theirs.length && args.approved !== true) return refuse(`question${theirs.length > 1 ? 's' : ''} ${theirs.map((i) => i + 1).join(', ')} ${theirs.length > 1 ? 'are' : 'is'} the researcher's own and being built as written: say in your reply that you would remove ${theirs.length > 1 ? 'them' : 'it'}, and do it only when the researcher asks for it, by calling again with approved true.`)
      return done({ ...state, draft: { ...d, questions: d.questions.filter((_, i) => !drop.has(i)) } })
    }
    case 'ask_researcher': {
      // The first reply to what they shared asks only whether it was read right and whether they have more to share, with no picks and not counted as a question about the plan.
      if (state.firstRead) return done({ ...state, ask: { question: READ_ASK } })
      const question = str(args.question)
      if (!question) return refuse('the question is empty')
      // Never asked who to interview once the plan has an audience (Tamy, 2026-11-27: it wrote the audience, then asked "Which employees should take part?"). The assistant says what it
      // asks about; when it does not, the question's words decide.
      if ((d.audience.trim() || d.audienceSelection) && (args.about === 'audience' || (args.about === undefined && asksAboutAudience(question))))
        return refuse('the plan already has an audience profile: do not ask about it. Reply without a question, or ask about something still missing. Change the audience only when the researcher asks, with update_plan.')
      // The limit is for questions asked before the goal, audience and objectives are written (Zolin's log review, 2026-11-19: it was applied after the plan was written).
      if (briefGaps(d) && state.asked >= MAX_AGENT_ASKS) return refuse(`you already asked ${MAX_AGENT_ASKS} questions: write the plan now from what you have, and say in your reply what you assumed`)
      const choices = (Array.isArray(args.choices) ? args.choices : [])
        .map((c) => ({ label: str((c as Record<string, unknown>)?.label), description: str((c as Record<string, unknown>)?.description) || undefined }))
        .filter((c) => c.label)
        .slice(0, 4)
      const picks = choices.length >= 2 && offersPicks(args.about, state)
      const part = GOAL_PICK_TOPICS.find((t) => t === args.about)
      return done({ ...state, ask: { question, ...(picks ? { choices, ...(part ? { about: part } : {}) } : {}) }, asked: briefGaps(d) ? state.asked + 1 : state.asked, ...(args.about === 'purpose' ? { purposeAsked: true } : {}) })
    }
    default:
      return refuse(`unknown tool ${name}`)
  }
}

/**
 * Whether a turn writes plan content (the goal, the learning objectives or questions), so it is asked on the prompt's writing model rather than its cheaper default (decided 2026-11-04; the models
 * are saved in Braintrust, in the prompt's metadata as `writing_model` and `writing_effort`, never in code). It does when the plan still lacks the goal or the objectives, when the researcher is
 * improving what they brought, or when they ask for questions to be drafted; answering a question, setting a scale or an option, or a small edit does not.
 */
export function turnWrites(text: string, draft: Draft, mode: IntakeMode): boolean {
  if (mode === 'review') return true
  if (planGaps(draft).some((g) => g.includes('goal') || g.includes('objectives'))) return true
  return /\b(draft|write|suggest|propose|come up with|generate|brainstorm|give me|add)\b[^.?!]{0,40}\bquestions?\b/i.test(text)
}

/** The instruction for whether the assistant may change the researcher's wording. */
export const improveFor = (mode: IntakeMode) => mode === 'review'

/** What a question's answers are, as the plan lists them: a choice question's options, or each point of a rating's scale (labelled at its ends). */
export function answersOf(q: ProposedQuestion): string[] {
  if (q.options?.length) return q.options
  if (q.kind !== 'rating' || !q.scale) return []
  const { max, lowLabel, highLabel } = q.scale
  return Array.from({ length: max }, (_, i) => {
    const label = i === 0 ? lowLabel : i === max - 1 ? highLabel : undefined
    return label ? `${i + 1} = ${label}` : String(i + 1)
  })
}
