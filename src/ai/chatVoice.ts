/**
 * The chat voice (Tamy, 2026-11-27, decisions.md "A conversational voice for the New study chat"), as checks a reply can be read against. They are not run in the app:
 * the replies are the model's, and a reply that breaks one is still shown. `scripts/chat-voice-check.test.ts` reads the recent replies in the Braintrust logs
 * through them, so how often each rule is broken can be followed after a prompt edit (the 2026-11-30 log review started it).
 *
 * Each check is a heuristic: it finds the shapes the reviews found, not every way to break a rule.
 */
export interface VoiceRule {
  id: string
  /** The rule, in a line, as the prompt says it. */
  rule: string
  /** Which assistant it applies to: the New study chat (intake-agent), the builder chat (chat-assistant), or both. */
  applies: 'intake' | 'builder' | 'both'
  breaks: (reply: string) => boolean
}

const words = (t: string) => t.trim().split(/\s+/).filter(Boolean).length
const firstSentence = (t: string) => t.trim().split(/(?<=[.!?])\s/)[0] ?? ''

export const VOICE_RULES: VoiceRule[] = [
  // Structured replies (Tamy, 2026-12-02, after comparing Gemini, DeepSeek and Claude replies): the length fits the content, so the rule is about shape, not a word cap (it was 60 words).
  {
    id: 'wall-of-text',
    rule: 'A reply over about 60 words is split into a bulleted or numbered list (each bullet a bold label, then one idea), not one block of text.',
    applies: 'both',
    breaks: (t) => words(t) > 60 && !/^\s*([-*]|\d+\.|#{1,4})\s/m.test(t),
  },
  {
    id: 'buried-answer',
    rule: 'The answer or the outcome comes first, in a sentence: never open with a heading or a list.',
    applies: 'both',
    breaks: (t) => /^\s*([-*]|\d+\.|#{1,4})\s/.test(t),
  },
  {
    id: 'empty-opener',
    rule: 'Never open with empty praise or an acknowledgement ("Got it", "Great", "Perfect", "Thanks for sharing", "Noted").',
    applies: 'both',
    breaks: (t) => /^(got it|great|perfect|thanks|thank you|noted|ok\b|okay|sure|awesome|absolutely)/i.test(t.trim()),
  },
  {
    id: 'third-person-start',
    rule: 'Never start with "The study", "The interview", "The conversation", "The findings" or "The file": talk to them, not about the study.',
    applies: 'intake',
    breaks: (t) => /^(the (study|interview|interviews|conversation|findings|file|document|questions)|it )\b/i.test(t.trim()),
  },
  {
    // The first reply to a file says what was found first, its kind and number of questions (Tamy, 2026-11-27, commit 0c3aa6e): that opener is wanted. What breaks the
    // voice is describing the file in the third person after it ("It seeks feedback…", "It names internal personnel…").
    id: 'file-third-person',
    rule: 'After saying what a file holds, talk to them about it ("You\'re asking students and faculty…"), never about it ("It seeks feedback from…").',
    applies: 'intake',
    breaks: (t) => /\bIt (seeks|names|identifies|contains|asks|targets|aims)\b/.test(t),
  },
  {
    id: 'noun-gives',
    rule: 'Don\'t build replies as a noun phrase followed by "can", "gives" or "offers"; lead with "I" or "you" at least as often.',
    applies: 'intake',
    breaks: (t) => {
      const s = firstSentence(t)
      return !/^(I|I['’]|You|You['’]|Your)\b/.test(s) && /^[A-Z][^,:;]{3,80}?\b(can|gives?|offers?|opens? up|makes? it possible)\b/.test(s)
    },
  },
  {
    // One specific reason is allowed since 2026-11-30 ("one interview works best with a single focus", Tamy's UX writing review); a vague one is not.
    id: 'vague-why',
    rule: 'Give one specific reason the answer matters, never a vague one ("the questions span several areas, so the focus will shape what the moderator explores").',
    applies: 'intake',
    breaks: (t) =>
      !/\b(single|one) focus\b|\bone interview\b/i.test(t) &&
      /\b(several|different|distinct|many|various) (possible |useful )?(directions|areas|aspects|angles|parts)\b|\bfocus (will|would) (shape|help|keep|guide)\b|\bwhichever is most useful\b/i.test(t),
  },
  {
    id: 'form-words',
    rule: 'Plain words, not form or system words ("You name… as the target group", "an analysis of their wording").',
    applies: 'both',
    breaks: (t) => /\btarget (group|audience|demographic)\b|\bYou name\b|\bplus an analysis\b/i.test(t),
  },
  { id: 'example-reuse', rule: 'Never reuse the wording of the prompt\'s examples.', applies: 'intake', breaks: (t) => /\ba clear job\b|\ba good window\b|\bthe right people for this\b|\bdig into the moments\b/i.test(t) },
  {
    id: 'empty-closer',
    rule: 'Never end with a sentence that says nothing ("Let me know…", "Feel free…", "Please review…").',
    applies: 'both',
    breaks: (t) => /(let me know[^.]*|feel free[^.]*|please review (it|the [a-z ]+)( in the study)?|would you like to refine[^?]*|you can continue[^.]*)[.?!]?$/i.test(t.trim()),
  },
  {
    id: 'soft-offer',
    rule: 'An offer to change their content ends without a way to answer it ("I can remove it if you\'d like."): ask it as a question with choices instead.',
    applies: 'intake',
    breaks: (t) => /\bI can (remove|add|change|split|merge|drop)\b[^.]*\.?$/i.test(t.trim()),
  },
  {
    id: 'asks-the-type',
    rule: 'Builder: write a new question open-ended by default instead of asking which type to use.',
    applies: 'builder',
    breaks: (t) => /\bwhat (question )?types?\b[^?]*\?/i.test(t),
  },
]

export const rulesFor = (assistant: 'intake' | 'builder') => VOICE_RULES.filter((r) => r.applies === assistant || r.applies === 'both')

/** The ids of the rules a reply breaks. */
export const voiceBreaks = (reply: string, assistant: 'intake' | 'builder'): string[] => (reply.trim() ? rulesFor(assistant).filter((r) => r.breaks(reply)).map((r) => r.id) : [])
