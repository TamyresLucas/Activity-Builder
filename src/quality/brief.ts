import { PROJECT_MARKET } from '../options'
import { RESEARCH_METHOD_LABELS, type Activity } from '../types'

/**
 * Best practices for the research goal and the target audience of a study: what an effective brief says. The list is ours and fixed, so nothing has to be looked up:
 * it is what the AI is told to check against (and only against), what the deterministic checks below are written from, and the one place to edit when a practice
 * is added or changed. Each entry has a short id so a note can say which practice it is about.
 */
export interface Practice {
  id: string
  /** The practice as an instruction to the AI: what a good goal or audience does. */
  rule: string
}

export const GOAL_PRACTICES: Practice[] = [
  { id: 'G1', rule: 'Says what to learn, with a verb such as understand, identify, measure or compare, not what to sell, announce or prove.' },
  { id: 'G2', rule: 'Says why it matters: the decision or action the findings will inform.' },
  { id: 'G3', rule: 'Is one goal for the whole study. It may have one or several learning objectives, but they belong together under that one aim; it is not a list of unrelated topics, and it is small enough to answer in a single study.' },
  { id: 'G4', rule: 'Is neutral. It does not assume the answer or set out to confirm a belief (no "prove that", "show that", "confirm that").' },
  { id: 'G5', rule: 'Is specific: it names the subject (product, behaviour or segment) and the angle (why, how, how much), and avoids vague words such as "insights", "feedback" or "things".' },
  { id: 'G6', rule: 'Describes what the study should teach, not the method or the questions to ask.' },
  { id: 'G7', rule: 'Fits the research method: open "why" and "how" learning for interviews, answers that can be counted for a self-paced survey.' },
  { id: 'G8', rule: 'Says what the study is trying to learn (its learning objective, or its several learning objectives) and, when there are several, the order the interview covers them in (what is explored first and what is asked about more narrowly after), so the moderator has the overall picture of the study.' },
]

export const AUDIENCE_PRACTICES: Practice[] = [
  { id: 'A1', rule: 'Defines who by behaviour or role (what they do, use or have bought), not by demographics alone.' },
  { id: 'A2', rule: 'Gives screening criteria that can be checked: recency, frequency, tenure or a clear qualifying experience.' },
  { id: 'A3', rule: `Says where and in which language when it matters (country, region, language). The project's market is ${PROJECT_MARKET}, so an audience that names no country is understood to be there: that is not a problem.` },
  { id: 'A4', rule: 'Is neither too broad ("everyone", "all adults") nor so narrow that recruiting would be hard.' },
  { id: 'A5', rule: 'Matches the goal: these are people who can actually answer what the goal asks.' },
  { id: 'A6', rule: 'Keeps out people with a conflict of interest when it applies (employees, competitors, agencies).' },
  { id: 'A7', rule: 'Asks for sensitive attributes (health, religion, income, ethnicity) only when the study needs them.' },
]

/** The header of a note's card for each practice: what to change, so the card reads without its support text (the AI's own header is used when it gave one). */
export const PRACTICE_TITLES: Record<string, string> = {
  G1: 'Start the goal with what you want to learn.',
  G2: 'Say why the findings matter.',
  G3: 'Tie the objectives to one goal.',
  G4: 'Make the goal neutral, not confirming.',
  G5: 'Name the subject and the angle.',
  G6: 'Say what to learn, not how.',
  G7: 'Fit the goal to the research method.',
  G8: 'Say the learning objectives and their order.',
  A1: 'Define the audience by behaviour or role.',
  A2: 'Add criteria you can screen on.',
  A3: 'Say where and in which language.',
  A4: 'Make the audience less broad or narrow.',
  A5: 'Match the audience to the goal.',
  A6: 'Keep out people with a conflict of interest.',
  A7: 'Ask for sensitive details only if needed.',
}

/** The length the editor accepts for each text, so a suggested rewrite can always be applied. */
export const GOAL_LENGTH = { min: 150, max: 500 }
export const AUDIENCE_LENGTH = { min: 150, max: 1000 }

/** The checklist as the AI is given it. */
export const checklistText = () =>
  [`RESEARCH GOAL CHECKLIST:`, ...GOAL_PRACTICES.map((p) => `${p.id}. ${p.rule}`), '', `TARGET AUDIENCE CHECKLIST:`, ...AUDIENCE_PRACTICES.map((p) => `${p.id}. ${p.rule}`)].join('\n')

/** What a review of the brief was made for: it stands only while the goal, the audience and the method are what the AI read. */
export const briefKey = (a: Pick<Activity, 'method' | 'goal' | 'audienceDescription'>) => JSON.stringify([a.method, a.goal.trim(), a.audienceDescription.trim()])

const BROAD = /\b(?:everyone|everybody|anyone|anybody|all (?:people|adults|consumers|customers|users|respondents)|the general (?:public|population)|any adult)\b/i
const CONFIRMING = /\b(?:prove|show|demonstrate|confirm|validate|verify)\s+(?:that|how|why)\b|\b(?:to prove|to confirm|to demonstrate|to validate)\b/i

export interface BriefNote {
  /** The practice the note is about ("G4"). */
  practice: string
  note: string
  /** A rewritten text the researcher can apply with one click, when one can be written without inventing facts. */
  suggestion?: string
}

const LEARN = /\b(?:understand|learn|know|find out|figure out|explore|identify|measure|discover|determine|evaluate|assess|investigate|uncover|gauge|compare|map|examine|study|see how|see why)\b/i
const SELLING = /\b(?:sell|promote|advertis\w*|launch|announce|market|persuade|convince|increase sales)\b/i
const ANGLE = /\b(?:why|how|what|which|whether|when|where|who|how much|how many|how often)\b/i
const VAGUE = /\b(?:insights?|feedback|things|stuff|opinions?|thoughts|perceptions|experiences?)\b/i
const METHOD_TALK = /\b(?:ask(?:ing)?\s+(?:them|respondents|participants|customers|people|users)|survey(?:ing)?|questionnaire|interview(?:s|ing)?\s+(?:them|customers|people|respondents|users)|focus group|collect(?:ing)?\s+(?:answers|responses|data))\b/i
const CRITERION = /\b(?:(?:last|past|previous)\s+(?:\w+\s+)?(?:days?|weeks?|months?|years?|quarters?)\b|(?:within|since)\s+(?:\d+|a|an|the|one|two|three|six|twelve)\b|(?:at least|more than|over|under|fewer than|for)\s+\d+|\d+\s*(?:day|week|month|year)s?|weekly|daily|monthly|yearly|annually|every\s+\w+|once a|twice a|per\s+(?:day|week|month|year)|recent(?:ly)?|currently|ever|never|have\s+(?:bought|subscribed|used|ordered|visited|tried|owned|purchased|cancelled|canceled|switched))\b/i
const BEHAVIOUR = /\b(?:who|that|which|have|has|had|use[sd]?|using|buy|bought|buying|purchas\w+|subscrib\w+|order\w*|own\w*|work\w*|live[sd]?|visit\w*|cancel\w*|shop\w*|cook\w*|manage[sd]?|decid\w+|responsible|customers?|users?|subscribers?|members?|owners?|patients?|parents?|drivers?|managers?|employees?|buyers?|shoppers?|travell?ers?|players?|homeowners?|caregivers?|commuters?)\b/i

/**
 * Practices that a pattern can check, so they need no AI. The first the text fails is the one noted (the order is the order of importance): for the goal G4 (set up to
 * confirm a belief), G1 (no verb for what to learn), G6 (describes the method), G5 (vague), G3 (a list of topics) (G2, whether it says why it matters, takes judgment: the AI's); for the audience A4 (everybody),
 * A1 (no behaviour or role), A2 (no criterion that can be checked), (A3, no place, is not checked: the project's market applies). Conservative on purpose: a miss is fine, a false alarm is not.
 */
export function localBriefNotes(a: Pick<Activity, 'goal' | 'audienceDescription'>): { goal?: BriefNote; audience?: BriefNote } {
  const out: { goal?: BriefNote; audience?: BriefNote } = {}
  const goal = a.goal.trim()
  const audience = a.audienceDescription.trim()
  const words = (t: string) => t.split(/\s+/).filter(Boolean).length
  const confirming = goal.match(CONFIRMING)?.[0]
  if (confirming) out.goal = { practice: 'G4', note: `Reword ‘${confirming}’ so the goal asks what you want to find out, not what you hope to confirm: a neutral goal keeps the study from leading respondents.` }
  else if (words(goal) >= 5 && (SELLING.test(goal) || !LEARN.test(goal))) out.goal = { practice: 'G1', note: `Start with a verb that says what you want to learn (understand, identify, measure, compare)${SELLING.test(goal) ? ', not what you want to sell or announce' : ''}: the goal should name the question the study answers.` }
  else if (METHOD_TALK.test(goal)) out.goal = { practice: 'G6', note: `Describe what the study should teach, not how it is run: take out ‘${goal.match(METHOD_TALK)![0]}’ and say what you want to find out.` }
  else if (words(goal) >= 5 && VAGUE.test(goal) && !ANGLE.test(goal)) out.goal = { practice: 'G5', note: `Name the angle you want (why, how, how much) in place of ‘${goal.match(VAGUE)![0]}’: a specific goal makes better questions.` }
  else if ((goal.match(/;/g) ?? []).length >= 2 || (goal.match(/\band\b/gi) ?? []).length >= 5) out.goal = { practice: 'G3', note: 'Tie the objectives to one goal: this lists many separate objectives. Say the one aim they serve, or keep the most important and leave the rest for another study.' }
  const broad = audience.match(BROAD)?.[0]
  if (broad) out.audience = { practice: 'A4', note: `Narrow ‘${broad}’ to the people who can answer: say what they do or have bought, and where, so recruiting and the results stay meaningful.` }
  else if (words(audience) >= 3 && !BEHAVIOUR.test(audience)) out.audience = { practice: 'A1', note: 'Say who they are by what they do or have bought (for example “people who have subscribed to a meal kit”), not by age or gender alone.' }
  else if (words(audience) >= 3 && !CRITERION.test(audience)) out.audience = { practice: 'A2', note: 'Add a criterion that can be checked when recruiting: how recently, how often or how long (for example “in the last 3 months”).' }
  return out
}

export const reviewMethodLine = (a: Pick<Activity, 'method'>) => `Research method: ${RESEARCH_METHOD_LABELS[a.method]}.`
