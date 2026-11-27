/**
 * The researcher wants no more questions in the New activity chat: the AI fills in what is missing itself and the plan is shown (Tamy, 2026-11-16, after Amy's concern that a guided chat can feel
 * like being stuck). Read by rules on every message, so it works whether or not a model answers; the setup assistant is told too, so it asks nothing more and says what it assumed.
 */
const SKIP_PATTERNS: RegExp[] = [
  // "skip the questions", "skip these", "skip all of this", "skip ahead"
  /\bskip (the |these |those |all |any |your )?(rest|questions?|clarifying|details|this|that|them|it all|ahead|to the (end|plan|builder|study))\b/,
  /\bskip (all|everything)\b/,
  // "no more questions", "stop asking", "enough questions", "don't ask me anything"
  /\b(no more|enough( with the)?|stop( asking)?( me)?( the)?|too many) questions\b/,
  /\bstop asking\b/,
  /\b(do not|don'?t) ask (me )?(anything|any( more)? questions|more|again)\b/,
  /\bi (do not|don'?t) (want|have time|need) to answer\b/,
  // "just build it", "build it now", "go ahead and build", "build the study already"
  /\bjust (build|create|make|set (it )?up|generate|draft|do) (it|this|the study|the plan|my study|something|whatever)\b/,
  /\b(build|create|make|generate) (it|the study|the plan|my study) (now|already|anyway|straight away|right away)\b/,
  /\bgo ahead and (build|create|make|draft|generate)\b/,
  /\b(take me|go|move|send me|let'?s go|let me go) (straight )?to the (builder|plan|study)\b/,
  // "infer everything", "fill in the rest", "use your best guess", "figure it out yourself", "make assumptions"
  /\b(infer|assume|guess|fill in|fill out|work out|figure out|decide|pick|choose|complete) (it |them |the rest |everything |anything |what'?s missing |the gaps |the details )?(yourself|for me|on your own|as you see fit|everything|the rest|what'?s missing|the gaps|the details|all of it)\b/,
  /\binfer (everything|the rest|what'?s missing|it all|anything)\b/,
  /\b(use|go with|make) (your )?(best guess|best judgement|best judgment|own assumptions)\b/,
  /\b(you can|feel free to|just|please) (infer|assume|guess|decide)\b/,
  /\bwhatever you think( is best)?\b/,
  // "let's move on", "I'm done": only as the whole message, since "customers move on" is about the study.
  /^(ok(ay)?[,.!]? |fine[,.!]? )?(let'?s |can we |please )?move on( please)?[.!]*$/,
  /^(ok(ay)?[,.!]? )?i'?m done( (talking|answering|here))?[.!]*$/,
]

/** Sent as the researcher's message when they click Build study before the plan is ready (Tamy, 2026-11-27): a skip request, so the AI fills in the rest and the study is built. */
export const BUILD_NOW = 'Build the study now and fill in the rest yourself.'

const norm = (text: string) => text.toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim()

/** Whether the message asks the chat to stop asking clarifying questions and fill in the rest itself. */
export const skipsQuestions = (text: string): boolean => {
  const t = norm(text)
  return !!t && SKIP_PATTERNS.some((p) => p.test(t))
}

/** Told to the setup assistant on the turn the researcher asks to skip, and on every turn after it. */
export const SKIP_ASKED =
  'The researcher asked you to stop asking questions. Ask nothing more with ask_researcher: write the goal, the audience and the learning objectives now from what they said or attached, filling in what is missing with your best judgement, and say in one short sentence what you assumed so they can change it.'
