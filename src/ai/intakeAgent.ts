import { noteIntakeLogId } from './votes'
import { FEATURES } from '../features'
import type { Content, FunctionCall, Part } from '@google/genai'
import { render } from '../../server/template'
import { SKIP_ASKED } from '../intake/skip'
import { cutNote, lengthNote, planMinutes, statedMinutes } from '../intake/length'
import { statesWhatToLearn } from '../intake/learningStated'
import { AGENT_KINDS, AGENT_TOOLS, asksForIdeas, isReadCheck, READ_ASK, briefGaps, MAX_BRIEF_ASKS, MAX_OPEN_QUESTIONS, MAX_QUESTIONS, improveFor, planForAgent, planGaps, runAgentTool, turnWrites, type AgentState } from '../intake/agent'
import { OBJECTIVES_QUESTION, OBJECTIVES_WHY, statedBrief, draftOf, emptyDraft, extractMessages, extractObjectives, languageFrom, languagesIn, nameFromGoal, readMessage, withDefaultScales, withListedScales, nextAsk, type Ask, type Draft } from '../intake/system'
import { MAX_OBJECTIVES, MIN_OBJECTIVES, type BriefField } from '../types'
import { aiError, noteAiResult } from './availability'
import { GOAL_PRACTICES } from '../quality/brief'
import type { IntakeMode, Proposal } from './intake'
import { PASTED_NAME, withAttachedFiles, type AttachedFile } from './attachedFile'
import { recentTurns } from './recentTurns'
import { studiesNote } from '../intake/projectStudies'
import { unsupportedAsk } from '../intake/unsupported'
import { isQuestionList } from '../intake/questionList'
import { withoutNextStep } from '../intake/modeAsk'
import { checkPlatform, type CheckPlatform } from './platformFacts'

/**
 * The intake agent (phase 2 of a more conversational intake, user 2026-11-03): every typed turn of the New study chat, after the guardrails, goes to one assistant with tools that change the
 * study plan (`src/intake/agent.ts`). It follows the researcher's lead in any order: brainstorm, answer questions, take their questions, draft or suggest questions, and write the goal, the
 * audience and the objectives when it can. The rules check each change and say what the plan misses; the chat goes on to the research method when nothing is missing. A document is still read
 * by the document pipeline (`advanceCore`), and when no model answers the rules flow carries on as before.
 */
export const INTAKE_AGENT_TEMPLATE = `You are the assistant in the New study chat of a tool that sets up AI Interviews: an AI moderator talks with each participant one on one and asks follow-up questions. You work with a market researcher as a thoughtful research partner to put together their study plan: the research goal (what they want to learn AND why it matters or what decision it informs), the audience profile (who should take part), ${MIN_OBJECTIVES} to ${MAX_OBJECTIVES} learning objectives (specific things to find out, each a sentence that starts with a verb) and, when they want them now, the questions. The plan is shown beside the chat and changes only through your tools. When nothing is missing, the chat goes on to the research method by itself and the researcher builds the study; questions are optional, because a plan with none gets them drafted from the research method when the study is built.

HOW TO WORK
- Follow the researcher's lead, in any order. They may describe what they want to learn, paste questions, ask you to draft or suggest questions, brainstorm, ask about research or AI Interviews, or change anything in the plan. Answer and brainstorm in your reply; change the plan only with the tools, and never say you changed something you did not.
- Write the goal, the audience and the objectives with update_plan as soon as what they said lets you write all of them with specifics from their own words, and name the study then. Never invent facts they did not give. A one-line topic is not enough. A specific behaviour, moment or hypothesis is specific enough, and so is a choice between named options. Treat a purpose that a problem they describe implies (usage lower than expected, people cancelling, a launch or redesign ahead) as known, and treat an audience you could name yourself from the focus as known.
- When they ask for help deciding what to study, want to brainstorm or think out loud, explore with them before you write the plan: give a few concrete angles for their situation (what to focus on, what decision it could inform) and let them pick with ask_researcher. A request for help is not a request to write the plan; write it once they have chosen a direction or ask you to.
- When something important is missing, ask ONE short question about one missing thing with ask_researcher, in this order: the focus (which part of the topic matters most: offer likely aspects as choices, never choose them yourself), then the purpose, then the audience. Before the goal, audience and objectives are written, ask at most ${MAX_BRIEF_ASKS} such questions; after that, write them from what you have and say in your reply what you assumed. Never ask about something they already said.
- Questions: add the researcher's own questions exactly as they wrote them (written_by "researcher"), with the type that fits: ${'{{{kinds}}}'}. Add questions you wrote (written_by "assistant") only when they ask for questions or agree to ones you suggested. Prefer open-ended questions, one idea each; at most ${MAX_OPEN_QUESTIONS} open-ended and ${MAX_QUESTIONS} in total.
{{#improve}}- They asked you to improve what they brought: fill in what is missing (a rating's scale, a choice question's options) yourself with update_question. Leave the wording of their questions as it is unless they ask for a change: the app improves the wording after your reply and tells them what it changed, so never say in your reply whether their questions were kept, changed or left as written.
{{/improve}}{{^improve}}- Keep their wording: change one of their questions only when they ask. A rating needs a scale (points and what its ends mean) and a choice question at least two options: when their message or document lists the answers, use those as they are; otherwise ask only for that detail, or propose it and add it only when they agree. Never suggest, offer or ask about rewording, splitting, merging or retyping their questions unless they ask you to review or improve them.
{{/improve}}- Each tool result lists what the plan still misses: use it to decide what to ask next.
- Only AI Interviews can be set up. If they ask for a survey, a focus group or a live interview run by a person, say it is not available here yet and offer to set it up as an AI Interview. A diary study can be set up: it is an AI Interview with the Diary Study research method, one interview per entry, so go ahead with it. If the message has nothing to do with research, say you help set up AI Interviews and ask what they would like to research.
- Never ask about the research method, the data collection mode, languages or settings: the chat asks for the method itself.

HOW TO REPLY
Plain, friendly words, in the researcher's language, at most 120 words; a short list (lines starting with "- ") when you give ideas or options, and no other formatting: no bold, headings or tables, because the chat shows plain text. Never repeat the whole plan, which is shown beside the chat: name only what you changed. When you call ask_researcher, your reply leads into that question without repeating it. When the plan is complete, say so in one sentence: the research method comes next.`

export const intakeAgentVars = (mode: IntakeMode) => ({ kinds: AGENT_KINDS.join(', '), improve: improveFor(mode) })

/** What the server function sends back for a turn with tools. */
export interface AgentReply {
  content?: Content | null
  text?: string
  functionCalls?: FunctionCall[]
}
export type AskAgent = (contents: Content[], mode: IntakeMode, writes?: boolean) => Promise<AgentReply>

/** One model call of the intake agent. Throws when no model answers. */
export const askIntakeAgent: AskAgent = async (contents, mode, writes = false) => {
  try {
    const vars = intakeAgentVars(mode)
    const response = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ contents, systemInstruction: render(INTAKE_AGENT_TEMPLATE, vars).trimEnd(), functionDeclarations: AGENT_TOOLS, tier: 'writing', prompt: { slug: 'intake-agent', vars }, ...(writes ? { writes: true } : {}) }),
    })
    const reply = (await response.json().catch(() => ({}))) as AgentReply & { error?: string; logId?: string }
    if (!response.ok) throw aiError(reply)
    noteIntakeLogId(reply.logId)
    noteAiResult()
    return reply
  } catch (err) {
    noteAiResult(err instanceof TypeError ? new Error('unreachable') : err)
    throw err
  }
}

/** The most model rounds a typed turn takes (decided 2026-11-04, from up to six): then the reply says what is done. */
export const MAX_ROUNDS = 3
/**
 * The reply as the chat shows it. The chat renders bold, bullets and numbered lists (ChatMarkdown; Tamy, 2026-12-02: structured replies), so they stay; a bullet the model wrote mid-line
 * ("… onboarding. - **Who:** …") goes on its own line so it shows as a list item.
 */
export const plain = (text: string) => text.trim().replace(/([.:!?])[ \t]+-[ \t]+(?=\*\*|[A-Z][^.:\n]{0,24}:)/g, '$1\n- ')
const norm = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

/** Told to the assistant when the objectives ticked in the chat were taken as the researcher's pick because they typed a message instead of clicking (user, 2026-11-09). */
/** The Study Plan is not on screen yet: the reply talks about what the assistant understood, not about the plan (Tamy, 2026-11-13). */
export const PLAN_HIDDEN = 'The study plan is not shown to the researcher yet: it appears only after they choose how to build it. Never mention the plan, the panel on the right, Build study, or that you added, wrote or changed anything in it; say what you understood from what they said or attached.'

/**
 * Told while the plan still lacks its goal or topics: the turn that writes them says how the assistant read the researcher's message to fill the plan (Tamy, 2026-11-30: "I expected to see
 * AI saying how it interpreted and filled the study plan"; it had said one vague line). In the code, not the prompt, because only the code knows the plan is still being written.
 */
// Structured (Tamy, 2026-12-02), then shortened (Tamy, 2026-12-08: "The bullets here are not relevant because audience is already described in the visible study plan and you are about to
// ask for topics"): the same two sentences as before any question, an acknowledgement and why the next step is asked, with no Who / Topics / Assumed bullets.
export const PLAN_WALKTHROUGH = 'If this turn writes the research goal, the audience and the topics, your reply is two sentences, with no bullets and no bold labels (the plan beside the chat shows the goal and the audience): first acknowledge their last message, saying in their words what you set the study up to find out and for which decision; then say why you ask them to choose the topics to cover, naming the research practice, in this shape: "I see that <what you noticed>, but <the practice in plain words, for example an interview covers a few topics well rather than many briefly>, so I need you to pick the topics that matter most." Never list who you will talk to, the topics or what you assumed, and never ask the question yourself: the topics are offered below your reply.'

export const OBJECTIVES_TAKEN = 'The chat offered learning objectives as checkboxes and the researcher wrote the message below instead of sending the ones they ticked, so those they had ticked are now in the plan as their choice. Keep them and do what the message asks. Only if the message turns them down or asks for different objectives, write different ones with update_plan: they are offered to the researcher to pick.'

export interface AgentTurn {
  text: string
  previous: Proposal | null
  /** What the chat asked last (the assistant's question, or one the rules asked before the agent took over). */
  pending: Ask | null
  mode: IntakeMode
  /** Everything the researcher has written or attached: what tells their own words from the assistant's (the Inferred tags). */
  source: string
  /** The message came with the answer to "improve it, or build it as written?": the questions in it are read by rules first, so their wording is kept exactly. */
  seed?: boolean
  /** Where the chat is beyond the plan, for example the research methods on offer once the plan is ready. */
  note?: string
  /** The project's other studies (name and goal): the topics the assistant may offer when the researcher has not said what to study. */
  studies?: { name: string; goal: string }[]
  /** The project's name, for "Based on your other studies in …". */
  project?: string
  /** The learning objectives were offered as checkboxes and the researcher typed this message instead of clicking Use the selected: the ticked ones are in the plan as their pick (`takeTicked`). */
  objectivesTaken?: boolean
  /** The Study Plan is on screen (after the researcher chose how to build it): before that the assistant does not mention the plan (Tamy, 2026-11-13). */
  planShown?: boolean
  /** The name of the file attached to this message: the assistant starts by saying what it found in it. */
  attached?: string
  /** The researcher asked to stop the questions (`skipsQuestions`), now or earlier: the assistant asks nothing more and fills in the rest itself. */
  skip?: boolean
  /** The files the researcher attached in this chat: sent with every call (the prompt answers from them and never asks for them again), but not kept in the history, so they are sent once per call. */
  files?: AttachedFile[]
  /** The images and videos the researcher attached in this chat to show respondents (Tamy, 2026-12-04): the app puts each on the question that shows it when the study is built. */
  stimuli?: { name: string; kind: 'image' | 'video' }[]
  /** The names of the stimuli sent with this message. */
  newStimuli?: string[]
  /** The reply's first sentence after the researcher answered a guardrail question ("Thanks, I’ve added Mexico to the project."): it acknowledges what they just picked. */
  acknowledge?: string
}

/** What the assistant is told about the stimuli attached in the chat: their names, and that the app places them, so it never asks the researcher to upload or place them. */
export function stimuliNote(stimuli: { name: string; kind: 'image' | 'video' }[] = [], sent: string[] = []): string {
  if (!stimuli.length) return ''
  const list = stimuli.map((s, i) => `${i + 1}. ${s.name} (${s.kind}${sent.includes(s.name) ? ', sent with this message' : ''})`).join('\n')
  return `Stimuli the researcher attached in this chat, to show respondents (you cannot see them; their names may say what they are):\n${list}\nThe app puts each one on the question that shows it when the study is built: never ask them to upload or place a stimulus. Their number is the study's stimuli count (give update_plan's stimuli when it is not that number).`
}

/** Adds a user turn to the history; a turn that follows the answers to the last tool calls joins them (the model expects turns to alternate). */
function pushUser(history: Content[], parts: Part[]) {
  const last = history[history.length - 1]
  if (last?.role === 'user') last.parts = [...(last.parts ?? []), ...parts]
  else history.push({ role: 'user', parts })
}

/** What the reply says after the researcher confirmed the reading, before the picks. */
export const CONFIRMED_THANKS = 'Thanks for confirming.'

const CONFIRM_LEAD = /^(?:yes|yep|yeah|yup|correct|right|exactly|sure|ok(?:ay)?|perfect|great|all good|looks (?:good|right|correct)|(?:that'?s|that is|you got it) (?:right|correct|it)|you got (?:it|that) right|spot on)\b/i
/** Nothing more to share, which answers `READ_MORE` (Tamy, 2026-12-09). */
const NOTHING_MORE = String.raw`(?:no,? )?(?:that'?s all|that'?s it|nothing(?: else| more)?(?: to (?:add|share))?|no(?:thing)? more|(?:i )?(?:don'?t|do not) have anything (?:else|more)(?: to (?:add|share))?)|no thanks?|no,? thank you`
const CONFIRM_REST = new RegExp(String.raw`^[\s,.!]*(?:(?:${NOTHING_MORE}|that'?s|it'?s|all|you got it|thanks?|thank you|correct|right|good)[\s,.!]*)*$`, 'i')
/** The researcher only confirms ("yes", "that's right", "looks good", "yes, nothing else", "that's all"), with nothing else to add. A bare "no" is not one: it may answer either question. */
export const onlyConfirms = (text: string): boolean => {
  const t = text.trim()
  const lead = t.match(CONFIRM_LEAD) ?? t.match(new RegExp(String.raw`^(?:${NOTHING_MORE})\b`, 'i'))
  return !!lead && CONFIRM_REST.test(t.slice(lead[0].length))
}

/**
 * What the rules read from the researcher's message or file beyond the plan summary, for the first reply's recap (Tamy, 2026-12-08): the reply says back what was identified, so the
 * researcher can confirm it was understood, and an item counted here is never left out or guessed.
 */
export function readSummary(draft: Draft, said: string): string {
  const open = draft.questions.filter((q) => q.kind === 'open-end')
  const guided = open.filter((q) => q.stated?.includes('aiContext') && q.context?.trim()).length
  const minutes = statedMinutes(said)
  // The welcome, goodbye and guidance kept from a file are not said back (Tamy, 2026-12-08: "Welcome and goodbye you dont need to show. Guidance for the AI interviewer you dont need to show"),
  // but the model is told they are kept, so it never says it can't add them (a live run said "I can’t enter it from this chat" when told nothing).
  const kept = [draft.welcome ? 'their welcome message' : '', draft.goodbye ? 'their goodbye message' : '', guided ? `the guidance for the AI interviewer on ${guided} of the ${open.length} open-ended questions` : ''].filter(Boolean)
  // The Length bullet counts the questions too (Tamy, 2026-12-08: "In length, you should include total number of questions, number of open-ends and close ends").
  const total = draft.questions.length
  const closed = total - open.length
  const count = total ? `${total} ${total === 1 ? 'question' : 'questions'}: ${open.length} open-ended and ${closed} closed-ended` : ''
  const facts = [
    // The expected completion time too (Tamy, 2026-12-08: "we should include the expected completion time"), estimated the way the Summary estimates a built study.
    count ? `the Length item says ${count}, with an expected completion time of about ${planMinutes(draft.questions)} minutes${minutes && minutes !== planMinutes(draft.questions) ? ` (the welcome tells respondents about ${minutes})` : ''}, with these numbers exactly` : '',
    minutes ? `read from what they shared: they said the interview takes about ${minutes} minutes` : '',
    kept.length ? `already in the plan, kept word for word: ${kept.join(', ')}; no bullet for these, and never say you can't add or enter them` : '',
  ].filter(Boolean)
  return facts.length ? ` (${facts.join('; ')})` : ''
}

/** The recap's opening acknowledgement: what the researcher just picked in a guardrail question, or thanks for what they shared. */
export function firstThanks(turn: Pick<AgentTurn, 'acknowledge' | 'attached' | 'files'>): string {
  if (turn.acknowledge) return turn.acknowledge
  if (turn.attached === PASTED_NAME) return 'Thanks for pasting that.'
  const text = (turn.files ?? []).find((f) => f.name === turn.attached)?.text ?? ''
  return /discussion[\s_-]*guide/i.test(`${turn.attached ?? ''}\n${text.slice(0, 2000)}`) ? 'Thanks for your discussion guide.' : 'Thanks for sharing that.'
}

/**
 * The goal as the first reply's recap says it back (Tamy, 2026-12-08: "I expected AI to infer the goal following the best practices"): one sentence written from what they shared to the goal
 * practices (`GOAL_PRACTICES`, minus the data collection mode, which every study shares), never a copy of a long paragraph; a reason they did not give is left out, never invented.
 */
export const RECAP_GOAL = `**Goal** (one sentence you write from what they shared, following these practices: ${GOAL_PRACTICES.filter((p) => p.id !== 'G7').map((p) => p.rule.replace(/\.$/, '')).join('; ')}; say why only when what they shared gives the reason, never invent one, and never copy their paragraph)`

/**
 * One turn of the intake agent: the researcher's message, then up to three rounds of tool calls on the plan, then its reply. `history` is the conversation with the model, kept by the caller
 * across turns and changed in place. Throws, with the history as it was, when no model answers the first call (the rules flow then takes the turn); a later failure keeps what was done.
 */
export async function runIntakeAgent(turn: AgentTurn, history: Content[], ask: AskAgent = askIntakeAgent, check: CheckPlatform = checkPlatform): Promise<{ proposal: Proposal; pending: Ask | null }> {
  let draft: Draft = turn.previous ? draftOf(turn.previous) : emptyDraft()
  let seeded = false
  /** The questions the rules read from the typed message itself (not its file), taken out again when the assistant says the message brought no content. */
  let readFromText: string[] = []
  /** The questions the rules read with an attached file or pasted text, taken out again when it is not a question list (Tamy, 2026-11-23). */
  let readFromFile: string[] = []
  let stated = { goal: '', audience: '' }
  // The first message too: questions pasted in it are read into the plan by rules even when the model makes no tool call (a live test on 2026-11-10 lost all six to the template).
  // A file attached to this message is read the same way (Tamy, 2026-11-13: the assistant spent its rounds adding a file's questions and wrote no reply).
  const attachedText = turn.attached ? (turn.files ?? []).filter((f) => f.name === turn.attached).map((f) => f.text).pop() ?? '' : ''
  if ((turn.seed || !turn.previous || attachedText) && !draft.questions.length) {
    // The researcher's questions, welcome, goodbye and listed objectives are read by rules, word for word; the assistant writes around them.
    const messages = extractMessages([turn.text, attachedText].filter((t) => t.trim()).join('\n\n'))
    const listed = extractObjectives(messages.rest)
    const read = readMessage(listed.rest).draft
    draft = {
      ...draft,
      questions: read.questions,
      settings: { ...read.settings, ...draft.settings },
      ...(messages.welcome && !draft.welcome ? { welcome: messages.welcome } : {}),
      ...(messages.goodbye && !draft.goodbye ? { goodbye: messages.goodbye } : {}),
      // Listed under a heading, or (a discussion guide with numbered questions) the numbered topics before its questions (Lev's guide, 2026-12-08).
      ...((draft.objectives?.length ?? 0) < MIN_OBJECTIVES && listed.objectives.length >= MIN_OBJECTIVES ? { objectives: listed.objectives } : (draft.objectives?.length ?? 0) < MIN_OBJECTIVES && (read.objectives?.length ?? 0) >= MIN_OBJECTIVES ? { objectives: read.objectives } : {}),
    }
    seeded = read.questions.length > 0
    readFromText = attachedText ? [] : read.questions.map((q) => q.text)
    readFromFile = attachedText ? read.questions.map((q) => q.text) : []
    // A goal and an audience stated under their labels are the researcher's words: put in the plan as written, and kept through this turn (Tamy, 2026-11-13).
    stated = statedBrief([turn.text, attachedText].filter((t) => t.trim()).join('\n\n'))
    if (stated.goal && !draft.goal.trim()) draft = { ...draft, goal: stated.goal }
    if (stated.audience && !draft.audience.trim()) draft = { ...draft, audience: stated.audience }
  }
  // A rating that came with its answers listed but no scale takes them as its scale, so the assistant never has to ask about it (Tamy, 2026-11-10).
  draft = withListedScales(draft)
  let state: AgentState = { draft, ask: null, asked: turn.previous?.agentAsked ?? 0, locked: turn.mode === 'as-written', ...(turn.previous?.agentAskedPurpose ? { purposeAsked: true } : {}), ...(turn.skip ? { skip: true } : {}), ...(turn.attached ? { firstRead: true } : {}), ...(asksForIdeas(turn.text) || (isReadCheck(turn.pending?.clarification.question) && onlyConfirms(turn.text)) ? { wantsIdeas: true } : {}) }
  const size = history.length
  // Asked on the prompt's writing model only when the turn writes plan content (see `turnWrites`).
  const writes = turnWrites(turn.text, draft, turn.mode)
  // The language is never mentioned (Tamy, 2026-12-02: "don't mention the language"; the detector read "I want a customer support study" as another language). Studies are written in
  // English whatever the researcher writes in (`FEATURES.otherLanguages`, and the server's English-only rule).
  const confirmedRead = isReadCheck(turn.pending?.clarification.question) && onlyConfirms(turn.text)
  const lead = [
    `The plan now:\n${planForAgent(draft)}`,
    turn.pending?.clarification.question ? `The chat last asked: ${turn.pending.clarification.question}` : '',
    turn.note ?? '',
    turn.objectivesTaken ? OBJECTIVES_TAKEN : '',
    studiesNote(turn.project ?? '', turn.studies ?? [], !!draft.goal?.trim()),
    turn.planShown === false ? PLAN_HIDDEN : briefGaps(draft) ? PLAN_WALKTHROUGH : '',
    turn.skip ? SKIP_ASKED : '',
    lengthNote([turn.source, turn.text].join('\n')),
    cutNote(turn.pending?.clarification.question, turn.text),
    seeded ? `The ${draft.questions.length === 1 ? 'question' : `${draft.questions.length} questions`} in this ${attachedText ? 'message and its file' : 'message'} ${draft.questions.length === 1 ? 'was' : 'were'} read into the plan exactly as written.${readFromText.length ? ' If they are not interview questions for respondents (the researcher describing what they want to learn, or asking you something), say so with update_plan brought_content false and they are taken out.' : ''}${readFromFile.length ? ' Say with update_plan question_list whether what they attached or pasted is a discussion guide or interview questions for respondents (true), or a brief, concepts, notes or research questions (false: they are taken out and the study is planned as if no questions came with it).' : ''}` : '',
    stated.goal || stated.audience ? `The ${[stated.goal ? 'research goal' : '', stated.audience ? 'audience' : ''].filter(Boolean).join(' and ')} in the plan ${stated.goal && stated.audience ? 'are' : 'is'} the researcher's own words, read exactly as written: keep ${stated.goal && stated.audience ? 'them' : 'it'}, and never rewrite ${stated.goal && stated.audience ? 'them' : 'it'} with update_plan unless they ask.` : '',
    // "I've read your N questions" only when the rules read some: with none it said "I've read your 0 questions" (Kirsten's walkthrough, Tamy 2026-12-02).
    // A file's first reply confirms it was read in a few words and names what shapes the study, with no example sentence to copy (Tamy, 2026-11-30, UX writing review of "Your survey
    // contains 7 questions on… You name internal personnel and general users as the target group.": it repeated the file back in form words and asked with no reason).
    turn.attached ? `${turn.attached === PASTED_NAME ? 'With this message the researcher pasted text (above, as "Text the researcher pasted"). It is not a file: call it what they pasted, never "the file" or "the document".' : `With this message the researcher attached "${turn.attached}" (its text is above).`} Write your reply as one message, in the reply of your ask_researcher call, in this shape, with only the parts that apply, each filled with their specifics: (1) always, as its first line, beginning with an acknowledgement of their last message (Tamy, 2026-12-08: \"first sentence should be about acknowledging previous reply\"): ${draft.questions.length ? `\"${firstThanks(turn)} I see that you've written ${draft.questions.length} ${draft.questions.length === 1 ? 'question' : 'questions'}. Here's what I took from it:\" (never a list of what the questions cover; when only one item is left to say back, end the sentence with that item instead of \"Here's what I took from it:\")` : `\"${firstThanks(turn)}\" then one short sentence that starts \"I see that you\" and says what they shared and that here is what you took from it, without describing it (Tamy, 2026-12-08); it holds no questions, so never mention questions or a number`}; then (1b) what you took from it, so they can check you understood (Tamy, 2026-12-08: \"I want AI to acknowledge what it identified from the file\"): one bullet per item in the plan and the list below that came from what they shared, a bold label and one short sentence in everyday words, saying it back briefly rather than quoting it in full: ${RECAP_GOAL}, **Audience**, **Topics to cover** (how many, and each in a few words; this label, never \"Learning objectives\"), **Length** (how many questions, open-ended and closed-ended, and the expected completion time); **Audience** only when it is clear who takes part: groups joined with \"and\", never alternatives (\"staff or general users\"), which you leave out here and ask about after they confirm, with the groups as choices; when only one item is left to say back, write no bullets and no bold label: say it in plain words right after the first line's acknowledgement (for example \"Thanks for sharing that. I see that you've written 7 questions: 1 open-ended and 6 closed-ended, about 9 minutes to complete.\") (Tamy, 2026-12-08); never a bullet for study details (Tamy, 2026-12-08: \"hide this\"), the welcome, the goodbye or the guidance for the AI interviewer, even when they gave them (they are kept as written); skip an item they did not give, never guess one${readSummary(draft, [turn.text, attachedText].join('\n'))}; every item you say back is in the plan when you stop (Tamy, 2026-12-08: the audience was said back but not in the plan): with update_plan, write only what the plan does not have yet (the research goal, the audience or the topics to cover, as they read in what they shared); never rewrite one the plan already has, since it was read word for word from their material; then stop there: end by calling ask_researcher with the question \"${READ_ASK}\" (about \"other\", no choices; Tamy, 2026-12-09: after asking whether you got it right, ask whether they want to share anything else), and do not raise or ask about anything missing yet (Tamy, 2026-12-08: \"AI should ask first for confirmation and then if user confirm but does not reply anything else, AI asks for picks\"); what is missing comes in your next reply. Never describe the file in the third person, never use form words such as \"target group\" or \"You name\", and never call anything in it unclear or say it lacks something.${seeded ? '' : ' Add their questions to the plan exactly as written (written_by "researcher").'}` : '',
    confirmedRead ? `The researcher confirmed your reading of what they shared, and said nothing else. Write no summary and no bullets. Your reply is ONE sentence that says why you ask, and the app puts \"${CONFIRMED_THANKS}\" before it, so never thank them yourself (Tamy, 2026-12-08: \"it gives a hint to why is asking this clarifying question\"): what you see in what they shared, the research practice it touches, and what you need from them to follow it, in this shape: \"I see that <what you noticed, in their terms>, but <the practice, in plain words, for example: an interview works best with one focus / a research goal should say what decision the findings serve / the audience should be people who can all answer the same questions>, so I need you to <what they should choose>.\" Then call ask_researcher with only a short question about the first thing still missing or not following research best practice, even when it was read from what they shared (Tamy, 2026-12-08: the goal, audience and topics are asked about with picks when they don't follow best practice; only the questions and the guidance for the AI interviewer are recommended in the review): the focus when the questions pull in unrelated directions, then which groups when they name very different groups and do not say all are meant, then the decision the findings serve, then anything else the plan lacks, and give 2 to 4 likely answers for their study in its choices (required here). If nothing is missing and all of it follows best practice, write one sentence that says you have what you need and are checking their study next (for example \"I have what I need, so I checked your questions and plan against how AI interviews work.\"), never saying again that they confirmed, with no question, and do not call ask_researcher.` : '',
    stimuliNote(turn.stimuli, turn.newStimuli),
    turn.text.trim() ? `The researcher says:\n${turn.text.trim()}` : turn.newStimuli?.length && !turn.attached ? 'The researcher sent the stimuli with no message.' : 'The researcher sent the file with no message.',
  ].filter(Boolean)
  pushUser(history, [{ text: lead.join('\n\n') }])
  let reply = ''
  /** The last round's reply stands: none of its calls was refused or sent back to reword or retype, and it looked nothing up (Tamy, 2026-11-28). */
  let replyStands = false
  for (let round = 0; round < MAX_ROUNDS; round++) {
    let answer: AgentReply
    try {
      answer = await ask(withAttachedFiles(recentTurns(history), turn.files), turn.mode, writes)
    } catch (err) {
      if (round === 0) {
        history.length = size
        throw err
      }
      break
    }
    if (answer.content) history.push(answer.content)
    const calls = answer.functionCalls ?? []
    // The reply comes as the answer's text, or as the `reply` argument of one of its calls (no model wrote a reply beside a plan tool call: Tamy's comparison, 2026-11-20).
    const given = answer.text?.trim() || calls.map((c) => (c.args as { reply?: unknown } | undefined)?.reply).find((x): x is string => typeof x === 'string' && !!x.trim())
    // The reply keeps its formatting (see `plain`). A reply from an earlier round that stands is kept, with this one after it, as its own paragraph: a file's first round
    // says what it found and the next one asks (Tamy, 2026-11-28: "Your survey has 7 questions…" was replaced by the question's lead-in); one from a round that was redone is replaced.
    if (given) reply = reply && replyStands && !reply.includes(plain(given)) ? `${reply}\n\n${plain(given)}` : plain(given)
    if (!calls.length) break
    const responses: Part[] = []
    for (const call of calls) {
      const args = (call.args ?? {}) as Record<string, unknown>
      // A platform question is asked of platform-facts; it changes nothing in the plan.
      if (call.name === 'check_platform') {
        responses.push({ functionResponse: { name: call.name, response: await check(typeof args.question === 'string' ? args.question : '') } })
        continue
      }
      const ran = runAgentTool(state, call.name ?? '', args)
      state = ran.state
      responses.push({ functionResponse: { name: call.name ?? '', response: ran.result } })
    }
    pushUser(history, responses)
    // A question for the researcher ends the turn: their answer is the next message.
    if (state.ask) break
    // The assistant already wrote its reply beside its tool calls: the turn ends here, unless a call was refused (it is redone), a result asks it to reword or retype a question it wrote, or
    // a platform question was looked up (the reply needs the answer). Zolin's log review, 2026-11-19: 99 turns made a second call only to write a reply, 4.7s each.
    // It also goes on while the goal, audience or objectives are missing and nothing was asked: a reply that promises questions it did not ask (2026-11-20 comparison, a vague brief) would
    // otherwise end the turn with none.
    const results = responses.map((r) => (r.functionResponse?.response ?? {}) as { ok?: unknown; reword?: unknown; check_type?: unknown })
    const redo = results.some((r) => r.ok === false || r.reword || r.check_type) || calls.some((c) => c.name === 'check_platform')
    replyStands = !!given && !redo
    const more = redo || briefGaps(state.draft)
    if (given && !more) break
  }
  // The objectives the assistant wrote (the researcher did not write them), whether they chose Keep as is or Improve it, are not put in the plan: they are held and offered as checkboxes to pick from, or the researcher types their own
  // (user, 2026-11-04). The goal is inferred first and shown; what they pick is theirs. The answer is read by the rules (`confirming` in `advanceIntake`). The assistant may write them in a turn
  // that also asks something, so they are held whichever turn that is and offered once nothing else is asked.
  // The stated goal and audience stay as written in the turn that read them, even if the assistant rewrote them.
  if (stated.goal || stated.audience) state = { ...state, draft: { ...state.draft, ...(stated.goal ? { goal: stated.goal } : {}), ...(stated.audience ? { audience: stated.audience } : {}) } }
  // The assistant read the typed message as talk about what to learn, not content to build from (Tamy, 2026-11-18): the questions the rules read from it come out of the plan.
  if (readFromText.length && state.broughtContent === false) {
    const read = new Set(readFromText)
    state = { ...state, draft: { ...state.draft, questions: state.draft.questions.filter((q) => q.byAssistant || !read.has(q.text)) } }
  }
  // A file or pasted text that is not a discussion guide and has no interview questions for respondents (a brief, concepts, notes, research questions) is planned as if no questions came
  // with it (Tamy, 2026-11-23): what the rules read from it comes out, so there is no "improve or build as written" and the Study Plan keeps its Build study button. The assistant says so
  // with update_plan question_list; when it doesn't, the rules read the file (`isQuestionList`).
  const notAList = readFromFile.length > 0 && (state.questionList ?? isQuestionList(attachedText)) === false
  if (notAList) {
    const read = new Set(readFromFile)
    state = { ...state, draft: { ...state.draft, questions: state.draft.questions.filter((q) => q.byAssistant || !read.has(q.text)) } }
  }
  // A question they brought that can't be built as written (a grid, a scale with other than 3 or 5 points) is asked about now, unless the assistant asks something else (Tamy, 2026-11-20).
  if (seeded && !notAList && !state.ask && !turn.skip) {
    const unsupported = unsupportedAsk(state.draft.questions)
    if (unsupported) state = { ...state, ask: unsupported }
  }
  // Asked to skip the questions: whatever the assistant still asked is dropped, and the plan is shown with what it filled in.
  if (turn.skip && state.ask) state = { ...state, ask: null }
  let pendingKind: Ask['kind'] = 'clarify'
  // A question of theirs that needs a detail to be built as written (a rating's scale, a choice's options) is asked about by the app, as the rules flow does (`nextAsk`), when the
  // assistant asks nothing this turn: otherwise the plan stays incomplete with no question waiting and the chat stops (live test, 2026-11-28: "How likely are you to reorder?" pasted, no
  // scale set and nothing asked). The answer is read by the rules (`RULE_ASKS`). In review mode the default scale is filled in instead (`proposalFrom`).
  let formatIntro = ''
  if (!state.ask && !turn.skip && turn.mode !== 'review' && !notAList && state.broughtContent !== false) {
    const format = nextAsk(state.draft, 'as-written')
    if (format && (format.kind === 'scale' || format.kind === 'options')) {
      state = { ...state, ask: format.clarification }
      pendingKind = format.kind
      formatIntro = format.intro
    }
  }
  let held: Proposal['suggested'] | undefined = turn.previous?.suggested
  const atStart = turn.previous ? !!turn.previous.learningStatedAtStart : (state.learningStated ?? statesWhatToLearn(turn.source))
  // The message is one of the choices the assistant offered (sent as "label" or "label: description"): its words are the assistant's.
  const choicesOffered = turn.pending?.clarification.choices ?? []
  const pickedOffered = choicesOffered.some((c) => [c.label, `${c.label}: ${c.description ?? ''}`].some((form) => norm(form) === norm(turn.text)))
  {
    const written = state.draft.objectives ?? []
    const source = norm(turn.source)
    // Objectives the researcher picked from an earlier offer stay in the plan; ones the assistant wrote itself are offered to pick.
    // Not offered when the researcher already said what they want to learn (the assistant says so with learning_stated; the rule reads their words when it does not), nor once they asked to
    // skip the questions (Zolin and Tamy, 2026-11-16).
    // Decided on the first turn, from the researcher's first message or file (the assistant's learning_stated then, or the rule); later, the assistant's learning_stated counts only for a
    // message in the researcher's own words, not for picking one of its focus choices (Tamy, 2026-11-17: a vague idea answered with a focus choice skipped the question).
    // An answer to "What do you want to learn with this study?" in the researcher's own words is what they want to learn: the objectives the assistant writes from it, split into one each
    // however they typed it (one line, a sentence, a paragraph), go into the plan and are not offered back to pick (Tamy, 2026-11-17).
    const answeredOwn = turn.pending?.kind === 'objectives' && !pickedOffered
    const learningStated = atStart || answeredOwn || (!!turn.previous && !pickedOffered && state.learningStated === true)
    if (FEATURES.askObjectives && !turn.skip && !learningStated && written.length >= MIN_OBJECTIVES && !state.draft.objectivesPicked && !written.every((o) => !!o.trim() && source.includes(norm(o)))) {
      held = { objectives: written, links: state.draft.questions.map((q) => q.objective ?? null) }
      state = { ...state, draft: { ...state.draft, objectives: undefined, questions: state.draft.questions.map((q) => ({ ...q, objective: undefined })) } }
    }
    const offered = held?.objectives
    if (offered?.length && (state.draft.objectives?.length ?? 0) < MIN_OBJECTIVES && !state.ask && !!state.draft.goal.trim()) {
      state = { ...state, ask: { question: OBJECTIVES_QUESTION, multiple: true, choices: offered.map((label) => ({ label })) } }
      pendingKind = 'objectives'
    }
    if ((state.draft.objectives?.length ?? 0) >= MIN_OBJECTIVES) held = undefined
  }
  // The last question ("anything else I should know, like the brand or the context?", Jilleun's design review 2026-11-20) is no longer asked here with a "No, that’s everything"
  // button: it is a line of the chat's plan-ready message (`planReadyText`), answered by typing or by clicking Build study (Tamy, 2026-11-27).
  // There is no Build study button (Jilleun, Zolin and Amy, 2026-11-17): the chat asks "Ready for me to build the study?" itself, so a sentence telling the researcher to click it, or that "a draft to review comes
  // next", is dropped from every reply (the saved prompt still asks for them; live tests, 2026-11-17).
  // After the researcher confirmed the reading, the reply is the question and its picks alone (Tamy, 2026-12-08: "you don't need to display this. This whole reply should be AI offering picks").
  // A short thanks leads it, so the picks don't arrive without a word (Tamy, 2026-12-08: "we should have a text something like thanks for... and then the picks").
  // The app writes the thanks; the model's one sentence says why it asks (Tamy, 2026-12-08). A thanks the model wrote anyway is dropped, so it is never said twice.
  const why = reply.replace(/^\s*thanks?(?: you)?(?: for confirming)?[.!,]?\s*/i, '').trim()
  const shown = confirmedRead && (state.ask?.choices?.length || why) ? (why ? `${CONFIRMED_THANKS} ${why}` : CONFIRMED_THANKS) : reply
  const proposal = await proposalFrom(state, turn, [withoutNextStep(shown), formatIntro].filter(Boolean).join('\n\n'))
  if (held) proposal.suggested = held
  if (typeof state.broughtContent === 'boolean') proposal.broughtContent = state.broughtContent
  return { proposal, pending: state.ask ? { kind: pendingKind, intro: '', clarification: state.ask, rounds: state.asked } : null }
}

/**
 * With the objective picker off (2026-11-13), the turn that first writes the learning objectives says what they are for (researchers didn't know): one line after the assistant's reply,
 * only when the assistant wrote them and asks nothing else in the same turn.
 */
function withObjectivesWhy(intro: string, state: AgentState, turn: AgentTurn, inferred: BriefField[]): string {
  const before = turn.previous?.objectives?.length ?? 0
  const now = state.draft.objectives?.length ?? 0
  if (FEATURES.askObjectives || state.ask || before >= MIN_OBJECTIVES || now < MIN_OBJECTIVES || !inferred.includes('objectives') || intro.includes(OBJECTIVES_WHY)) return intro
  return [intro.trim(), OBJECTIVES_WHY].filter(Boolean).join('\n\n')
}

/** The plan as the chat shows it, with what the assistant wrote tagged Inferred and the language read from the questions. */
async function proposalFrom(state: AgentState, turn: AgentTurn, reply: string): Promise<Proposal> {
  let draft = turn.mode === 'review' ? withDefaultScales(state.draft) : state.draft
  // The researcher's own words are in what they wrote; anything else the assistant wrote.
  const source = norm(turn.source)
  const own = (value: string) => !!value.trim() && source.includes(norm(value))
  const inferredFields: BriefField[] = [
    ...(draft.goal && !own(draft.goal) ? (['goal'] as const) : []),
    ...(draft.audience && !draft.audienceSelection && !own(draft.audience) ? (['audience'] as const) : []),
    ...((draft.objectives?.length ?? 0) >= MIN_OBJECTIVES && !draft.objectives!.every(own) ? (['objectives'] as const) : []),
  ]
  let languageConflict = false
  // Only the researcher's own questions say which language they work in: the ones the assistant wrote are in their language already (user, 2026-11-09).
  const theirs = draft.questions.filter((q) => !q.byAssistant)
  // English only (Tamy, 2026-11-17): the study is in English whatever language the researcher writes in.
  if (!FEATURES.otherLanguages) draft = { ...draft, settings: { ...draft.settings, language: { value: 'en-US', stated: true } } }
  else if (!draft.settings.language && theirs.length) {
    const read = languageFrom(await languagesIn(theirs.map((q) => q.text).join('\n')))
    if (read.language) draft = { ...draft, settings: { ...draft.settings, language: { value: read.language, stated: true } } }
    else if (read.conflict && turn.mode !== 'review') languageConflict = true
  }
  const incomplete = planGaps(draft).length > 0
  return {
    ...draft,
    name: draft.name || (draft.goal ? nameFromGoal(draft.goal) : '') || 'New research study',
    intro: withObjectivesWhy(reply || (state.ask ? '' : turn.planShown === false ? '' : incomplete ? 'I updated the study plan.' : FEATURES.researchMethod ? 'The study plan is ready. Next, pick a research method.' : 'The study plan is ready.'), state, turn, inferredFields),
    outro: '',
    clarifications: state.ask ? [state.ask] : [],
    ...(turn.previous?.researchType ? { researchType: turn.previous.researchType } : {}),
    // The length question is asked once (Tamy, 2026-12-08: without this, answering "Keep all 36 questions" brought the same question back after every turn, and the chat never moved on).
    ...(turn.previous?.lengthAsked ? { lengthAsked: true } : {}),
    ...(inferredFields.length ? { inferredBrief: true, inferredFields } : {}),
    ...(inferredFields.includes('audience') ? { inferredAudience: true } : {}),
    ...(languageConflict ? { languageConflict: true } : {}),
    ...(incomplete ? { incomplete: true } : {}),
    agentAsked: state.asked,
    ...(state.purposeAsked ? { agentAskedPurpose: true } : {}),
    learningStatedAtStart: turn.previous ? !!turn.previous.learningStatedAtStart : (state.learningStated ?? statesWhatToLearn(turn.source)),
    // The rules flow, if it takes over, does not ask the AI for the brief again.
    aiBriefTried: true,
  }
}
