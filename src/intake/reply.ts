import { applyAnswer, applyOfflineChange, defaultScale, extractAudience, extractObjectives, placeholderOptions, type Ask, type Draft } from './system'
import { MIN_OBJECTIVES } from '../types'

/** What the chat explains when the researcher asks what it is asking for (by the kind of ask), in the words of the product. */
const EXPLANATIONS: Partial<Record<Ask['kind'], string>> = {
  goal: 'The research goal says what you want to learn and why it matters, for example “Understand why subscribers cancel, so we can decide what to change in onboarding.”',
  audience: 'The audience profile says who should answer: a segment, a role, a country or a behavior, for example “US adults who cancelled a meal kit in the last 3 months.”',
  objectives: 'Learning objectives are the specific things the study should find out, one per line, each starting with a verb, for example “Understand what triggers cancellation.” I need at least two.',
  scale: 'A rating question needs a scale so respondents know what the numbers mean: 3 or 5 points, for example “5 points: 1 = Poor, 5 = Excellent.”',
  options: 'A choice question needs at least two answer options, so respondents have something to pick. List them separated by commas or on separate lines.',
  questions: 'I need the questions you want to ask: paste them, attach a file, or tell me what you want to learn.',
}

/** The researcher asks what is being asked of them ("what is a scale?", "why do you need this?", "I don't understand"), not answering it. */
export const asksWhy = (text: string): boolean =>
  /\b(what (do you mean|does (that|this|it) mean|is (a|an|the) (learning objectives?|audience( profile)?|scale|research goal|goal|options?|answer options?))|what are (learning objectives|answer options|options)|why (do|are) you (need|ask)|can you explain|could you explain|explain (this|that|it)|i do(n['’]?t| not) (understand|get (it|this))|help me)\b/i.test(text)

/** The researcher leaves it to the AI ("skip", "you decide", "your choice"). */
export const leavesItToTheAi = (text: string): boolean =>
  /^(?:(?:ok(?:ay)?|hmm+|um+|well|no|nope|sorry|honestly)[,.! ]+)?(?:skip(?: it| this| that| this one| for now)?|next|pass|you decide|you pick|you choose|your (?:choice|call|pick)|up to you|(?:i'?ll )?leave it (?:to|with) you|i don'?t mind|doesn'?t matter|no preference|either(?: one| is fine| works)?|whatever(?: works| you think| is best)?|any(?: of them| is fine)?|surprise me|i(?:'?m| am) not sure|not sure|(?:i )?(?:don'?t|do not) know|no idea|idk|dunno|you know best)\b[.!]*$/i.test(
    text.trim().replace(/[’‘]/g, "'"),
  )

/**
 * Reads the researcher's reply to the question the chat is waiting on, by rules. Beyond the plain answer (`applyAnswer`) it understands, in this order: a question about what is being asked (it is
 * explained and the question stays), a change to an earlier answer ("change the audience to ...": it is made, and the question stays unless it was that one), leaving it to the AI for a scale or the options (a standard
 * one is used), and an answer that also says other things still missing (an audience, a list of learning objectives). Null when it is none of those.
 */
export function readReply(draft: Draft, pending: Ask, text: string): { draft: Draft; note?: string } | null {
  const said = text.trim()
  if (!said) return null
  const explanation = EXPLANATIONS[pending.kind]
  // A plain answer is checked after the questions about the question: "what is a goal?" must not become the goal.
  if (explanation && asksWhy(said)) return { draft, note: explanation }
  // A change to an earlier answer is read before the plain answer: "change the goal to ..." is not the audience that is being asked for.
  const changed = applyOfflineChange(draft, said)
  if (changed) return { draft: changed, note: 'Done.' }
  const direct = applyAnswer(draft, pending, said)
  if (direct) return { draft: alsoRead(direct, said) }
  if (leavesItToTheAi(said)) {
    if (pending.kind === 'scale') return { draft: { ...draft, questions: draft.questions.map((q) => (q.kind === 'rating' && !q.scale ? { ...q, scale: defaultScale(q.text, 5) } : q)) }, note: 'I used a 5-point scale.' }
    const at = pending.questions?.[0]
    if (pending.kind === 'options' && at !== undefined) return { draft: { ...draft, questions: draft.questions.map((q, i) => (i === at ? { ...q, options: placeholderOptions(q.text) } : q)) }, note: 'I used standard answer options: you can edit them.' }
  }
  return null
}

/** What else the answer says that is still empty: the audience, and learning objectives listed under their heading. */
function alsoRead(draft: Draft, said: string): Draft {
  let next = draft
  if (!next.audience.trim() && !next.audienceSelection) {
    const audience = extractAudience(said)
    if (audience) next = { ...next, audience }
  }
  if ((next.objectives?.length ?? 0) < MIN_OBJECTIVES) {
    const listed = extractObjectives(said).objectives
    if (listed.length >= MIN_OBJECTIVES) next = { ...next, objectives: listed }
  }
  return next
}
